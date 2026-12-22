/**
 * 手机物理晃动验包传感器驱动器（基于 Web DeviceMotionEvent）
 * - Android Chrome / Edge / Firefox（HTTPS 或 localhost）：自动监听线加速度峰值，晃动手机即触发摇包验包 + 触觉震动
 * - iOS 13+ / iPhone Safari（HTTPS）：需在用户点击手势内调用 DeviceMotionEvent.requestPermission()，授权后即可无缝摇一摇验包
 * - 桌面端或不支持/未授权环境：静默优雅降级，零报错不打扰用户
 */

const STORAGE_KEY = 'prism-motion-shake-pref';

export function createMotionShakeController({
  onShake = null,
  canTrigger = () => true,
  onStatusChange = null,
} = {}) {
  const supported = typeof window !== 'undefined' && typeof window.DeviceMotionEvent !== 'undefined';
  const needsPermission = supported && typeof window.DeviceMotionEvent.requestPermission === 'function';
  const isSecure = typeof window !== 'undefined' ? Boolean(window.isSecureContext) : false;

  let enabled = false;
  let listening = false;
  let permissionState = !supported
    ? 'unsupported'
    : !isSecure
      ? 'insecure'
      : needsPermission
        ? 'prompt'
        : 'granted';

  // 高通滤波消除重力分量（兼容仅提供 accelerationIncludingGravity 的设备）
  let gravX = 0;
  let gravY = 0;
  let gravZ = 9.81;
  let hasGravInit = false;
  let lastPeakAt = 0;
  let lastTriggerAt = 0;
  let peakCount = 0;

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'off') {
      enabled = false;
    } else if (saved === 'on' && permissionState === 'granted') {
      enabled = true;
    } else if (permissionState === 'granted' && window.matchMedia?.('(pointer: coarse)').matches) {
      enabled = true;
    }
  } catch {}

  function notify() {
    onStatusChange?.(getState());
  }

  function handleMotion(e) {
    if (!enabled || !canTrigger()) return;

    let ax = 0;
    let ay = 0;
    let az = 0;
    const lin = e.acceleration;
    if (lin && (lin.x !== null || lin.y !== null || lin.z !== null)) {
      ax = lin.x || 0;
      ay = lin.y || 0;
      az = lin.z || 0;
    } else if (e.accelerationIncludingGravity) {
      const g = e.accelerationIncludingGravity;
      const gx = g.x || 0;
      const gy = g.y || 0;
      const gz = g.z || 0;
      if (!hasGravInit) {
        gravX = gx;
        gravY = gy;
        gravZ = gz;
        hasGravInit = true;
        return;
      }
      const alpha = 0.82;
      gravX = alpha * gravX + (1 - alpha) * gx;
      gravY = alpha * gravY + (1 - alpha) * gy;
      gravZ = alpha * gravZ + (1 - alpha) * gz;
      ax = gx - gravX;
      ay = gy - gravY;
      az = gz - gravZ;
    } else {
      return;
    }

    const mag = Math.hypot(ax, ay, az);
    const nowMs = performance.now();

    // 强力晃动阈值：普通拿稳/倾斜不会误触，明显摇晃手腕 1~2 下立即响应
    if (mag >= 14.5) {
      if (nowMs - lastPeakAt < 460) {
        peakCount += 1;
      } else {
        peakCount = 1;
      }
      lastPeakAt = nowMs;

      if ((peakCount >= 2 || mag >= 22.5) && nowMs - lastTriggerAt > 560) {
        lastTriggerAt = nowMs;
        peakCount = 0;
        try {
          navigator.vibrate?.([14, 22, 16]);
        } catch {}
        onShake?.({ magnitude: mag });
      }
    }
  }

  function attach() {
    if (listening || !supported) return;
    window.addEventListener('devicemotion', handleMotion, { passive: true });
    listening = true;
  }

  function detach() {
    if (!listening) return;
    window.removeEventListener('devicemotion', handleMotion);
    listening = false;
  }

  if (enabled && permissionState === 'granted') {
    attach();
  }

  async function requestAndEnable() {
    if (!supported) {
      permissionState = 'unsupported';
      notify();
      return { ok: false, reason: '当前浏览器不支持陀螺仪/加速度传感器' };
    }
    if (!isSecure) {
      permissionState = 'insecure';
      notify();
      return { ok: false, reason: '需在 HTTPS 安全连接下才可调用手机体感传感器' };
    }
    if (needsPermission && permissionState !== 'granted') {
      try {
        const res = await window.DeviceMotionEvent.requestPermission();
        if (res === 'granted') {
          permissionState = 'granted';
        } else {
          permissionState = 'denied';
          enabled = false;
          detach();
          notify();
          return { ok: false, reason: '未授予运动与方向访问权限，仍可点按钮摇包' };
        }
      } catch {
        permissionState = 'denied';
        notify();
        return { ok: false, reason: '权限请求需由点击手势触发或在 Safari 设置中允许' };
      }
    }
    enabled = true;
    attach();
    try {
      localStorage.setItem(STORAGE_KEY, 'on');
    } catch {}
    notify();
    return { ok: true };
  }

  function disable() {
    enabled = false;
    detach();
    try {
      localStorage.setItem(STORAGE_KEY, 'off');
    } catch {}
    notify();
  }

  async function toggle() {
    if (enabled) {
      disable();
      return { ok: true, enabled: false };
    }
    const res = await requestAndEnable();
    return { ...res, enabled };
  }

  function getState() {
    return {
      supported,
      isSecure,
      needsPermission,
      permissionState,
      enabled,
      label: !supported
        ? '设备不支持体感'
        : !isSecure
          ? '需 HTTPS 开启体感'
          : enabled
            ? '摇手机验包：已开启'
            : permissionState === 'denied'
              ? '摇手机验包：未授权'
              : '摇手机验包：点击开启',
    };
  }

  return {
    requestAndEnable,
    disable,
    toggle,
    getState,
    destroy: detach,
  };
}
