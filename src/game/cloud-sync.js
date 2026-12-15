/**
 * 云端账号注册 / 登录与自动存档同步控制器（基于开源 PocketBase 官方 SDK）
 * - 支持任意昵称/用户名（含中文、英文、数字）或邮箱自主注册，免短信、免邮箱验证
 * - 本地优先写入（0ms 延迟）+ 防抖静默上云 + 跨设备智能并集合并（绝不丢卡）
 * - 若本地未启动后端或处于断网环境，自动降级为纯本地模式，无任何报错打断游玩
 */

import PocketBase from 'pocketbase';
import {
  isProfileEmpty,
  loadLocalProfile,
  mergeProfiles,
  normalizeProfile,
  saveLocalProfile,
} from './profile.js';

const PB_BASE_URL = (import.meta.env.VITE_POCKETBASE_URL || window.location.origin).replace(/\/$/, '');

function utf8ToHex(str) {
  const bytes = new TextEncoder().encode(str);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

/**
 * 将玩家输入的「自定义账号名 / 昵称」映射为 PocketBase 标准唯一身份标识
 * - 若本身是标准 ASCII 邮箱，直接使用该邮箱
 * - 若是普通账号名（如 frieren01 或 阿泽），确定性编码为 u_<hex>@prism.local
 */
export function normalizeAccountIdentity(rawInput) {
  const display = String(rawInput || '').trim();
  const lower = display.toLowerCase();
  const isAsciiEmail = /^[\x21-\x7e]+@[\x21-\x7e]+\.[\x21-\x7e]+$/.test(lower);
  const email = isAsciiEmail ? lower : `u_${utf8ToHex(lower)}@prism.local`;
  return { display, email };
}

function translateAuthError(err) {
  const status = err?.status || 0;
  const data = err?.response?.data || err?.data || {};
  if (status === 0) {
    return '连接不到云存档服务，请确认服务器已启动或检查网络连接';
  }
  if (data?.email?.code === 'validation_not_unique') {
    return '这个账号名已被注册啦，可以直接点「登录」或换个名字';
  }
  if (data?.password) {
    return '密码长度至少需要 6 位哦';
  }
  if (status === 400) {
    return '账号或密码不正确，请检查后再试';
  }
  return err?.message || '操作失败，请稍后重试';
}

export function createCloudSyncController({ onStateChange } = {}) {
  const pb = new PocketBase(PB_BASE_URL);
  pb.autoCancellation(false);

  let status = pb.authStore.isValid ? 'syncing' : 'guest'; // 'guest' | 'synced' | 'syncing' | 'offline'
  let profileRecordId = null;
  let pushTimer = null;
  let pendingProfile = null;

  function getUser() {
    const rec = pb.authStore.record;
    if (!pb.authStore.isValid || !rec) return null;
    return {
      id: rec.id,
      displayName: rec.name || (rec.email || '').split('@')[0] || '藏家',
    };
  }

  function setStatus(next) {
    status = next;
    onStateChange?.({ status, user: getUser() });
  }

  async function fetchOrCreateRemoteRecord(userId, displayName, initialProfile) {
    try {
      const rec = await pb.collection('profiles').getFirstListItem(
        pb.filter('user = {:uid}', { uid: userId }),
        { requestKey: null }
      );
      profileRecordId = rec.id;
      return rec;
    } catch (err) {
      if (err?.status === 404) {
        const created = await pb.collection('profiles').create(
          {
            user: userId,
            nickname: displayName,
            data: initialProfile,
          },
          { requestKey: null }
        );
        profileRecordId = created.id;
        return created;
      }
      throw err;
    }
  }

  async function pushNow(profileToSave) {
    const user = getUser();
    if (!user) return false;
    clearTimeout(pushTimer);
    pushTimer = null;
    pendingProfile = null;

    setStatus('syncing');
    try {
      const payload = {
        user: user.id,
        nickname: user.displayName,
        data: profileToSave,
      };
      if (profileRecordId) {
        await pb.collection('profiles').update(profileRecordId, payload, { requestKey: null });
      } else {
        const existing = await fetchOrCreateRemoteRecord(user.id, user.displayName, profileToSave);
        if (existing?.id) {
          await pb.collection('profiles').update(existing.id, payload, { requestKey: null });
        }
      }
      setStatus('synced');
      return true;
    } catch {
      setStatus('offline');
      return false;
    }
  }

  function scheduleSave(profile, { immediate = false } = {}) {
    const user = getUser();
    saveLocalProfile(user?.id || null, profile);
    if (!user) return;

    pendingProfile = profile;
    clearTimeout(pushTimer);
    if (immediate) {
      pushNow(profile);
    } else {
      setStatus('syncing');
      pushTimer = setTimeout(() => {
        if (pendingProfile) pushNow(pendingProfile);
      }, 650);
    }
  }

  /** 页面启动时：若本地存有登录 Token，自动刷新并拉取合并云端存档 */
  async function restoreSession() {
    const user = getUser();
    if (!user) {
      setStatus('guest');
      return { user: null, profile: loadLocalProfile(null) };
    }

    const localProf = loadLocalProfile(user.id);
    setStatus('syncing');
    try {
      await pb.collection('users').authRefresh({ requestKey: null });
      const refreshedUser = getUser();
      const rec = await fetchOrCreateRemoteRecord(
        refreshedUser.id,
        refreshedUser.displayName,
        localProf
      );
      const merged = rec?.data ? mergeProfiles(localProf, rec.data) : localProf;
      saveLocalProfile(refreshedUser.id, merged);
      await pb.collection('profiles').update(
        rec.id,
        { user: refreshedUser.id, nickname: refreshedUser.displayName, data: merged },
        { requestKey: null }
      );
      setStatus('synced');
      return { user: refreshedUser, profile: merged };
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        pb.authStore.clear();
        profileRecordId = null;
        setStatus('guest');
        return { user: null, profile: loadLocalProfile(null) };
      }
      setStatus('offline');
      return { user, profile: localProf };
    }
  }

  /** 自主注册新账号（自动把当前游客抽到的卡与奖励带入新账号！） */
  async function register(rawAccount, password, guestProfile) {
    const { display, email } = normalizeAccountIdentity(rawAccount);
    if (display.length < 2 || display.length > 24) {
      throw new Error('账号名长度请保持在 2~24 个字符之间');
    }
    if (!password || password.length < 6) {
      throw new Error('密码长度至少需要 6 位');
    }

    try {
      await pb.collection('users').create(
        {
          email,
          password,
          passwordConfirm: password,
          name: display,
        },
        { requestKey: null }
      );
      await pb.collection('users').authWithPassword(email, password, { requestKey: null });
      const user = getUser();
      const initial = normalizeProfile(guestProfile);
      initial.updatedAt = Date.now();

      saveLocalProfile(user.id, initial);
      const rec = await pb.collection('profiles').create(
        {
          user: user.id,
          nickname: user.displayName,
          data: initial,
        },
        { requestKey: null }
      );
      profileRecordId = rec.id;
      setStatus('synced');
      return { user, profile: initial };
    } catch (err) {
      throw new Error(translateAuthError(err));
    }
  }

  /** 登录已有账号（多设备拉取云端存档，若云端为空则合并当前游客进度） */
  async function login(rawAccount, password, currentGuestProfile) {
    const { display, email } = normalizeAccountIdentity(rawAccount);
    if (!display || !password) {
      throw new Error('请输入账号名和密码');
    }

    try {
      await pb.collection('users').authWithPassword(email, password, { requestKey: null });
      const user = getUser();
      const localAccountProf = loadLocalProfile(user.id);
      const rec = await fetchOrCreateRemoteRecord(user.id, user.displayName, localAccountProf);

      let merged = rec?.data ? mergeProfiles(localAccountProf, rec.data) : localAccountProf;
      // 如果该账号云端还是全新空档，而玩家刚在游客状态拆过包，贴心一并带入
      if (isProfileEmpty(merged) && currentGuestProfile && !isProfileEmpty(currentGuestProfile)) {
        merged = mergeProfiles(merged, currentGuestProfile);
      }

      saveLocalProfile(user.id, merged);
      await pb.collection('profiles').update(
        rec.id,
        { user: user.id, nickname: user.displayName, data: merged },
        { requestKey: null }
      );
      setStatus('synced');
      return { user, profile: merged };
    } catch (err) {
      throw new Error(translateAuthError(err));
    }
  }

  async function logout() {
    if (pendingProfile) {
      await pushNow(pendingProfile).catch(() => {});
    }
    clearTimeout(pushTimer);
    pushTimer = null;
    pendingProfile = null;
    profileRecordId = null;
    pb.authStore.clear();
    setStatus('guest');
    return { user: null, profile: loadLocalProfile(null) };
  }

  // 页面切后台或关闭前尽力把未上传的防抖存档立刻同步上云
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && pendingProfile) {
      pushNow(pendingProfile);
    }
  });
  window.addEventListener('online', () => {
    if (getUser() && pendingProfile) {
      pushNow(pendingProfile);
    }
  });

  return {
    get status() {
      return status;
    },
    getUser,
    restoreSession,
    register,
    login,
    logout,
    scheduleSave,
    pushNow,
  };
}
