/**
 * 云端账号注册 / 登录与自动存档同步控制器（基于开源 PocketBase 官方 SDK）
 * - 支持任意昵称/用户名（含中文、英文、数字）或邮箱自主注册，免短信、免邮箱验证
 * - 本地优先写入（0ms 延迟）+ 防抖静默上云 + 跨设备智能并集合并（绝不丢卡）
 * - 若本地未启动后端或处于断网环境，自动降级为纯本地模式，无任何报错打断游玩
 */

import PocketBase from 'pocketbase';
import {
  createAdminFullUnlockProfile,
  isProfileEmpty,
  loadLocalProfile,
  mergeProfiles,
  normalizeProfile,
  saveLocalProfile,
} from './profile.js';

const PB_BASE_URL = (import.meta.env.VITE_POCKETBASE_URL || window.location.origin).replace(/\/$/, '');
const LOCAL_ADMIN_SESSION_KEY = 'prism-admin-local-session';
const ADMIN_TEST_ACCOUNT = {
  username: 'admin',
  password: '112233',
  id: 'admin-tester',
  displayName: 'admin',
};

function isAdminCredentials(rawAccount, password) {
  return (
    String(rawAccount || '').trim().toLowerCase() === ADMIN_TEST_ACCOUNT.username &&
    String(password || '') === ADMIN_TEST_ACCOUNT.password
  );
}

function readLocalAdminSession() {
  try {
    return localStorage.getItem(LOCAL_ADMIN_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function writeLocalAdminSession(active) {
  try {
    if (active) localStorage.setItem(LOCAL_ADMIN_SESSION_KEY, '1');
    else localStorage.removeItem(LOCAL_ADMIN_SESSION_KEY);
  } catch {}
}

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

export function resolveRemoteFileUrl(url, baseUrl = PB_BASE_URL) {
  if (!url || typeof url !== 'string') return url || '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }
  if (trimmed.startsWith('/api/files/')) {
    return `${String(baseUrl || PB_BASE_URL).replace(/\/$/, '')}${trimmed}`;
  }
  return trimmed;
}

function translateAuthError(err) {
  const status = err?.status || 0;
  const data = err?.response?.data || err?.data || {};
  const errCode = err?.response?.error || err?.data?.error || '';
  if (status === 0) {
    return '连接不到云存档服务，请确认服务器已启动或检查网络连接';
  }
  if (status === 403 || errCode === 'ACCOUNT_BANNED') {
    return err?.response?.message || '该账号已被管理员停用，请联系馆长处理';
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
  return err?.response?.message || err?.message || '操作失败，请稍后重试';
}

const OFFLINE_DIRTY_PREFIX = 'prism-offline-dirty:';

function readOfflineDirty(uid) {
  if (!uid) return false;
  try {
    return localStorage.getItem(`${OFFLINE_DIRTY_PREFIX}${uid}`) === '1';
  } catch {
    return false;
  }
}

function writeOfflineDirty(uid, dirty) {
  if (!uid) return;
  try {
    if (dirty) localStorage.setItem(`${OFFLINE_DIRTY_PREFIX}${uid}`, '1');
    else localStorage.removeItem(`${OFFLINE_DIRTY_PREFIX}${uid}`);
  } catch {}
}

export function createCloudSyncController({ onStateChange, onServerProfileAdopted } = {}) {
  const pb = new PocketBase(PB_BASE_URL);
  pb.autoCancellation(false);

  let localAdminActive = readLocalAdminSession();
  let remoteTestAdminFlag = false;
  let status = localAdminActive ? 'synced' : pb.authStore.isValid ? 'syncing' : 'guest'; // 'guest' | 'synced' | 'syncing' | 'offline'
  let profileRecordId = null;
  let pushTimer = null;
  let pendingProfile = null;
  let pushInFlight = false;
  let serverSyncRev = 0;
  let serverAdminRev = 0;
  let serverAdminSavedAt = 0;
  let lastServerPullAt = 0;

  function syncRevsFromData(data, explicitMeta = null) {
    const sr = Number(explicitMeta?.syncRev ?? data?.syncRev);
    const ar = Number(explicitMeta?.adminRev ?? data?.adminRev);
    const at = Number(explicitMeta?.adminSavedAt ?? data?.adminSavedAt);
    if (Number.isFinite(sr) && sr >= 0) serverSyncRev = Math.max(serverSyncRev, Math.floor(sr));
    if (Number.isFinite(ar) && ar >= 0) serverAdminRev = Math.max(serverAdminRev, Math.floor(ar));
    if (Number.isFinite(at) && at >= 0) serverAdminSavedAt = Math.max(serverAdminSavedAt, Math.floor(at));
  }

  function resetServerRevs() {
    serverSyncRev = 0;
    serverAdminRev = 0;
    serverAdminSavedAt = 0;
    lastServerPullAt = 0;
  }

  function stampRevsOntoProfile(prof) {
    if (!prof || typeof prof !== 'object') return prof;
    prof.syncRev = serverSyncRev;
    prof.adminRev = serverAdminRev;
    prof.adminSavedAt = serverAdminSavedAt;
    return prof;
  }

  function getUser() {
    if (localAdminActive) {
      return {
        id: ADMIN_TEST_ACCOUNT.id,
        displayName: ADMIN_TEST_ACCOUNT.displayName,
        role: 'admin',
        isAdmin: true,
      };
    }
    const rec = pb.authStore.record;
    if (!pb.authStore.isValid || !rec) return null;
    const displayName = rec.name || (rec.email || '').split('@')[0] || '藏家';
    const isAdminRole =
      rec.role === 'admin' ||
      remoteTestAdminFlag ||
      displayName.toLowerCase() === ADMIN_TEST_ACCOUNT.username;
    return {
      id: rec.id,
      displayName,
      role: isAdminRole ? 'admin' : 'player',
      isAdmin: isAdminRole,
    };
  }

  function isAdminAccount() {
    return Boolean(getUser()?.isAdmin);
  }

  function setStatus(next) {
    status = next;
    onStateChange?.({ status, user: getUser() });
  }

  function ensureAdminLocalProfile() {
    const existing = loadLocalProfile(ADMIN_TEST_ACCOUNT.id);
    if (!existing?.unlocks?.shake || !existing?.packBoxUnlocked || isProfileEmpty(existing)) {
      const preset = createAdminFullUnlockProfile();
      preset._adminWishSeeded = true;
      saveLocalProfile(ADMIN_TEST_ACCOUNT.id, preset);
      return preset;
    }
    let changed = false;
    if (!existing._adminWishSeeded) {
      existing._adminWishSeeded = true;
      if (!existing.buffs) existing.buffs = {};
      existing.buffs.wish = Math.max(Number(existing.buffs.wish) || 0, 5);
      changed = true;
    }
    if (!existing.unlocks.grading || !existing.unlocks.socialHub) {
      existing.unlocks.grading = true;
      existing.unlocks.socialHub = true;
      changed = true;
    }
    if (changed) saveLocalProfile(ADMIN_TEST_ACCOUNT.id, existing);
    return existing;
  }

  /**
   * 权威读取服务端玩家档案（优先走 /api/prism/profile/me；旧后端自动回退至 profiles 集合查询）
   */
  async function fetchServerProfileSnapshot(userId) {
    try {
      const res = await pb.send('/api/prism/profile/me', {
        method: 'GET',
        requestKey: null,
      });
      if (res && res.ok) {
        lastServerPullAt = Date.now();
        if (res.exists && res.profileData) {
          profileRecordId = res.profileId || profileRecordId;
          syncRevsFromData(res.profileData, res);
          return {
            exists: true,
            profileId: res.profileId,
            data: res.profileData,
            syncRev: Number(res.syncRev) || Number(res.profileData.syncRev) || 0,
            adminRev: Number(res.adminRev) || Number(res.profileData.adminRev) || 0,
            adminSavedAt: Number(res.adminSavedAt) || Number(res.profileData.adminSavedAt) || 0,
          };
        }
        return { exists: false, profileId: null, data: null, syncRev: 0, adminRev: 0, adminSavedAt: 0 };
      }
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) throw err;
      // 404 说明后端尚未升级到含 /api/prism/profile/me 的版本，降级查 profiles 表
    }

    try {
      const rec = await pb.collection('profiles').getFirstListItem(
        pb.filter('user = {:uid}', { uid: userId }),
        { requestKey: null }
      );
      lastServerPullAt = Date.now();
      profileRecordId = rec.id;
      const data = rec.data || null;
      if (data) syncRevsFromData(data);
      return {
        exists: Boolean(data),
        profileId: rec.id,
        data,
        syncRev: Number(data?.syncRev) || 0,
        adminRev: Number(data?.adminRev) || 0,
        adminSavedAt: Number(data?.adminSavedAt) || 0,
      };
    } catch (err) {
      if (err?.status === 404) {
        return { exists: false, profileId: null, data: null, syncRev: 0, adminRev: 0, adminSavedAt: 0 };
      }
      throw err;
    }
  }

  /**
   * 防覆盖原子提交存档：
   * - 优先调用 POST /api/prism/profile/sync（携带 baseRev + baseAdminRev 乐观锁）
   * - 若后台修改过（admin_override），绝对不覆盖后台，直接采用服务端最新快照并通知前台刷新
   * - 若另一端同步过（version_mismatch），拉取服务端最新快照，仅在本地确有未提交进度时做无损合并后重试 1 次
   * - 若断网/超时，标记 offlineDirty=true 并安全保留本地缓存，联网后自动防冲突补传
   */
  async function pushNow(profileToSave, { _retryDepth = 0 } = {}) {
    const user = getUser();
    if (!user) return false;
    if (localAdminActive) {
      saveLocalProfile(ADMIN_TEST_ACCOUNT.id, profileToSave);
      setStatus('synced');
      return true;
    }

    clearTimeout(pushTimer);
    pushTimer = null;
    if (pushInFlight) {
      pendingProfile = profileToSave;
      return false;
    }

    pushInFlight = true;
    const snapshotToSend = JSON.parse(JSON.stringify(profileToSave));
    pendingProfile = null;
    setStatus('syncing');

    try {
      let res = null;
      try {
        res = await pb.send('/api/prism/profile/sync', {
          method: 'POST',
          body: {
            nickname: user.displayName,
            data: snapshotToSend,
            baseRev: serverSyncRev,
            baseAdminRev: serverAdminRev,
            baseAdminSavedAt: serverAdminSavedAt,
          },
          requestKey: null,
        });
      } catch (err) {
        if (err?.status === 404) {
          // 兼容旧版未部署 /api/prism/profile/sync 的后端：先预检 adminRev 防覆盖，再安全更新
          const remoteSnap = await fetchServerProfileSnapshot(user.id).catch(() => null);
          if (
            remoteSnap?.exists &&
            remoteSnap.data &&
            (remoteSnap.adminRev > serverAdminRev || remoteSnap.adminSavedAt > serverAdminSavedAt)
          ) {
            res = {
              ok: false,
              conflict: true,
              reason: 'admin_override',
              profileId: remoteSnap.profileId,
              profileData: remoteSnap.data,
              syncRev: remoteSnap.syncRev,
              adminRev: remoteSnap.adminRev,
              adminSavedAt: remoteSnap.adminSavedAt,
            };
          } else {
            const payload = { user: user.id, nickname: user.displayName, data: snapshotToSend };
            if (profileRecordId) {
              await pb.collection('profiles').update(profileRecordId, payload, { requestKey: null });
            } else {
              const created = await pb.collection('profiles').create(payload, { requestKey: null });
              profileRecordId = created.id;
            }
            res = { ok: true, conflict: false, profileId: profileRecordId, syncRev: serverSyncRev + 1, adminRev: serverAdminRev, adminSavedAt: serverAdminSavedAt };
          }
        } else {
          throw err;
        }
      }

      if (res?.ok && !res.conflict) {
        profileRecordId = res.profileId || profileRecordId;
        serverSyncRev = Math.max(serverSyncRev, Number(res.syncRev) || 0);
        serverAdminRev = Math.max(serverAdminRev, Number(res.adminRev) || 0);
        serverAdminSavedAt = Math.max(serverAdminSavedAt, Number(res.adminSavedAt) || 0);
        lastServerPullAt = Date.now();
        stampRevsOntoProfile(profileToSave);
        saveLocalProfile(user.id, profileToSave);
        writeOfflineDirty(user.id, false);
        setStatus('synced');
        return true;
      }

      if (res?.conflict && res.profileData) {
        profileRecordId = res.profileId || profileRecordId;
        serverSyncRev = Math.max(0, Number(res.syncRev) || Number(res.profileData.syncRev) || 0);
        serverAdminRev = Math.max(0, Number(res.adminRev) || Number(res.profileData.adminRev) || 0);
        serverAdminSavedAt = Math.max(0, Number(res.adminSavedAt) || Number(res.profileData.adminSavedAt) || 0);
        lastServerPullAt = Date.now();

        const serverNorm = stampRevsOntoProfile(normalizeProfile(res.profileData));
        if (res.reason === 'admin_override') {
          // 后台编辑绝对优先：直接采用服务器最新快照，绝不反向覆盖后台
          pendingProfile = null;
          saveLocalProfile(user.id, serverNorm);
          writeOfflineDirty(user.id, false);
          setStatus('synced');
          onServerProfileAdopted?.(serverNorm, 'admin_override');
          return true;
        }

        // 多端并发版本不一致：以服务器最新快照为基础无损并集未提交的本地增量后重试 1 次
        if (_retryDepth < 1) {
          const merged = stampRevsOntoProfile(mergeProfiles(serverNorm, snapshotToSend));
          saveLocalProfile(user.id, merged);
          onServerProfileAdopted?.(merged, 'merged_retry');
          pushInFlight = false;
          return await pushNow(merged, { _retryDepth: _retryDepth + 1 });
        }

        // 重试上限则采用服务器最新权威数据，保底不丢云端数据
        saveLocalProfile(user.id, serverNorm);
        writeOfflineDirty(user.id, false);
        setStatus('synced');
        onServerProfileAdopted?.(serverNorm, 'server_authoritative');
        return true;
      }

      writeOfflineDirty(user.id, true);
      setStatus('offline');
      return false;
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        setStatus('offline');
        return false;
      }
      writeOfflineDirty(user.id, true);
      setStatus('offline');
      return false;
    } finally {
      pushInFlight = false;
      if (pendingProfile && getUser() && !localAdminActive) {
        const next = pendingProfile;
        pendingProfile = null;
        clearTimeout(pushTimer);
        pushTimer = setTimeout(() => {
          pushNow(next);
        }, 350);
      }
    }
  }

  /** 页面切后台/关闭前使用 keepalive 尽力把未提交改动冲刷到服务器，防手机划掉 App 丢最后一包 */
  function flushWithKeepalive(profileToFlush) {
    const user = getUser();
    if (!user || localAdminActive || !pb.authStore.token || !profileToFlush) return;
    try {
      const payload = JSON.stringify({
        nickname: user.displayName,
        data: profileToFlush,
        baseRev: serverSyncRev,
        baseAdminRev: serverAdminRev,
        baseAdminSavedAt: serverAdminSavedAt,
      });
      fetch(`${PB_BASE_URL}/api/prism/profile/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: pb.authStore.token,
        },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    } catch {}
  }

  /** 切回前台时静默校验云端是否有更新（例如管理员在后台刚改了数据或另一台手机抽了卡） */
  async function pullLatestIfChanged({ force = false } = {}) {
    const user = getUser();
    if (!user || localAdminActive || pushInFlight) return null;
    if (!force && (pendingProfile || readOfflineDirty(user.id))) return null;
    if (!force && Date.now() - lastServerPullAt < 15000) return null;

    try {
      const snap = await fetchServerProfileSnapshot(user.id);
      if (!snap.exists || !snap.data) return null;
      const changed =
        snap.adminRev > serverAdminRev ||
        snap.adminSavedAt > serverAdminSavedAt ||
        snap.syncRev > serverSyncRev;
      if (changed) {
        serverSyncRev = Math.max(serverSyncRev, snap.syncRev);
        serverAdminRev = Math.max(serverAdminRev, snap.adminRev);
        serverAdminSavedAt = Math.max(serverAdminSavedAt, snap.adminSavedAt);
        const serverNorm = stampRevsOntoProfile(normalizeProfile(snap.data));
        saveLocalProfile(user.id, serverNorm);
        writeOfflineDirty(user.id, false);
        setStatus('synced');
        onServerProfileAdopted?.(serverNorm, snap.adminRev > 0 ? 'admin_override' : 'remote_refresh');
        return serverNorm;
      }
      return null;
    } catch {
      return null;
    }
  }

  function scheduleSave(profile, { immediate = false } = {}) {
    const user = getUser();
    saveLocalProfile(user?.id || null, profile);
    if (!user || localAdminActive) return;

    writeOfflineDirty(user.id, true);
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

  /**
   * 权威合并决策：
   * - 已登录账号完全以服务器数据库为准！
   * - 仅当本地存在上次断网未上传成功的 offlineDirty 变更，且管理员未覆盖该账号时，才将本地离线增量安全并入云端
   */
  function resolveAuthoritativeProfile(localProf, remoteSnap, userId) {
    if (!remoteSnap?.exists || !remoteSnap.data) {
      return { profile: normalizeProfile(localProf), needsPush: true };
    }
    const serverNorm = stampRevsOntoProfile(normalizeProfile(remoteSnap.data));
    const hasOfflineDirty = readOfflineDirty(userId);
    const localAdminRev = Number(localProf?.adminRev) || 0;
    const localAdminSavedAt = Number(localProf?.adminSavedAt) || 0;
    const isAdminNewer =
      remoteSnap.adminRev > localAdminRev || remoteSnap.adminSavedAt > localAdminSavedAt;

    if (hasOfflineDirty && !isAdminNewer && localProf && !isProfileEmpty(localProf)) {
      const merged = stampRevsOntoProfile(mergeProfiles(serverNorm, localProf));
      return { profile: merged, needsPush: true };
    }
    return { profile: serverNorm, needsPush: false };
  }

  /** 页面启动时：若本地存有登录 Token 或内置测试账号会话，完全以服务器数据库为准恢复档案 */
  async function restoreSession() {
    if (localAdminActive) {
      const adminProf = ensureAdminLocalProfile();
      setStatus('synced');
      return { user: getUser(), profile: adminProf };
    }

    const user = getUser();
    if (!user) {
      resetServerRevs();
      setStatus('guest');
      return { user: null, profile: loadLocalProfile(null) };
    }

    const localProf = loadLocalProfile(user.id);
    resetServerRevs();
    setStatus('syncing');
    try {
      await pb.collection('users').authRefresh({ requestKey: null });
      const refreshedUser = getUser();
      const snap = await fetchServerProfileSnapshot(refreshedUser.id);
      let { profile: resolved, needsPush } = resolveAuthoritativeProfile(localProf, snap, refreshedUser.id);

      if (refreshedUser.isAdmin && isProfileEmpty(resolved)) {
        resolved = stampRevsOntoProfile(createAdminFullUnlockProfile());
        needsPush = true;
      }

      saveLocalProfile(refreshedUser.id, resolved);
      if (needsPush) {
        await pushNow(resolved);
      } else {
        writeOfflineDirty(refreshedUser.id, false);
        setStatus('synced');
      }
      return { user: refreshedUser, profile: resolved };
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        pb.authStore.clear();
        profileRecordId = null;
        remoteTestAdminFlag = false;
        resetServerRevs();
        setStatus('guest');
        return { user: null, profile: loadLocalProfile(null) };
      }
      // 断网降级：加载本账号上次成功落盘的本地镜像，恢复联网后自动校验同步
      syncRevsFromData(localProf);
      setStatus('offline');
      return { user, profile: localProf };
    }
  }

  /** 游客自主注册新账号并将当前游客本地进度安全同步至云端 */
  async function register(rawAccount, password, guestProfile) {
    const { display, email } = normalizeAccountIdentity(rawAccount);
    if (display.length < 2 || display.length > 24) {
      throw new Error('账号名长度请保持在 2~24 个字符之间');
    }
    if (!password || password.length < 6) {
      throw new Error('密码长度至少需要 6 位');
    }
    if (display.toLowerCase() === ADMIN_TEST_ACCOUNT.username) {
      throw new Error('admin 为内置测试账号，请直接使用密码登录');
    }

    try {
      localAdminActive = false;
      remoteTestAdminFlag = false;
      writeLocalAdminSession(false);
      resetServerRevs();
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
      initial.syncRev = 1;
      initial.adminRev = 0;
      initial.adminSavedAt = 0;

      const synced = await pushNow(initial);
      if (!synced) {
        const rec = await pb.collection('profiles').create(
          { user: user.id, nickname: user.displayName, data: initial },
          { requestKey: null }
        );
        profileRecordId = rec.id;
        serverSyncRev = 1;
        saveLocalProfile(user.id, initial);
        writeOfflineDirty(user.id, false);
        setStatus('synced');
      }
      return { user, profile: initial };
    } catch (err) {
      throw new Error(translateAuthError(err));
    }
  }

  /**
   * 登录已有账号：
   * - 完全以服务器数据库中的账号数据为准，绝不拿旧本地缓存反向覆盖服务器！
   * - 仅当该账号在云端还是全新空档且当前游客有本地进度时，才将游客进度安全带入云端
   */
  async function login(rawAccount, password, currentGuestProfile) {
    const { display, email } = normalizeAccountIdentity(rawAccount);
    if (!display || !password) {
      throw new Error('请输入账号名和密码');
    }

    if (isAdminCredentials(display, password)) {
      try {
        await pb.collection('users').authWithPassword(email, password, { requestKey: null });
        localAdminActive = false;
        writeLocalAdminSession(false);
        resetServerRevs();
        const user = getUser();
        const snap = await fetchServerProfileSnapshot(user.id);
        let resolved;
        let needsPush = false;
        if (snap.exists && snap.data) {
          resolved = stampRevsOntoProfile(normalizeProfile(snap.data));
          if (!resolved.unlocks?.shake || !resolved.packBoxUnlocked) {
            resolved = stampRevsOntoProfile(mergeProfiles(createAdminFullUnlockProfile(), resolved));
            needsPush = true;
          }
        } else {
          resolved = createAdminFullUnlockProfile();
          needsPush = true;
        }
        saveLocalProfile(user.id, resolved);
        if (needsPush) await pushNow(resolved);
        else {
          writeOfflineDirty(user.id, false);
          setStatus('synced');
        }
        return { user, profile: resolved };
      } catch {
        pb.authStore.clear();
        profileRecordId = null;
        localAdminActive = true;
        writeLocalAdminSession(true);
        const adminProf = ensureAdminLocalProfile();
        setStatus('synced');
        return { user: getUser(), profile: adminProf };
      }
    }

    try {
      localAdminActive = false;
      remoteTestAdminFlag = false;
      writeLocalAdminSession(false);
      resetServerRevs();
      await pb.collection('users').authWithPassword(email, password, { requestKey: null });
      if (pb.authStore.record?.status === 'banned') {
        pb.authStore.clear();
        throw { status: 403, response: { error: 'ACCOUNT_BANNED', message: '该账号已被管理员停用，请联系馆长处理' } };
      }
      const user = getUser();
      const snap = await fetchServerProfileSnapshot(user.id);
      let resolved;
      let needsPush = false;

      if (snap.exists && snap.data && !isProfileEmpty(snap.data)) {
        // 服务器已有数据：严格以服务器数据库为准，绝不反向覆盖！
        resolved = stampRevsOntoProfile(normalizeProfile(snap.data));
      } else if (currentGuestProfile && !isProfileEmpty(currentGuestProfile)) {
        // 云端是全新空档且游客刚抽过卡：贴心将游客进度同步至云端
        resolved = stampRevsOntoProfile(
          snap.data ? mergeProfiles(normalizeProfile(snap.data), currentGuestProfile) : normalizeProfile(currentGuestProfile)
        );
        needsPush = true;
      } else if (snap.exists && snap.data) {
        resolved = stampRevsOntoProfile(normalizeProfile(snap.data));
      } else {
        resolved = normalizeProfile(currentGuestProfile);
        needsPush = true;
      }

      saveLocalProfile(user.id, resolved);
      if (needsPush) {
        await pushNow(resolved);
      } else {
        writeOfflineDirty(user.id, false);
        setStatus('synced');
      }
      return { user, profile: resolved, guestMigrated: Boolean(needsPush && !isProfileEmpty(currentGuestProfile)) };
    } catch (err) {
      throw new Error(translateAuthError(err));
    }
  }

  async function logout() {
    if (pendingProfile && !localAdminActive) {
      await pushNow(pendingProfile).catch(() => {});
    }
    clearTimeout(pushTimer);
    pushTimer = null;
    pendingProfile = null;
    profileRecordId = null;
    localAdminActive = false;
    remoteTestAdminFlag = false;
    resetServerRevs();
    writeLocalAdminSession(false);
    pb.authStore.clear();
    setStatus('guest');
    return { user: null, profile: loadLocalProfile(null) };
  }

  function isCloudAuthenticated() {
    return Boolean(!localAdminActive && pb.authStore.isValid && pb.authStore.record?.id);
  }

  /**
   * 拉取 prism-admin 后端动态配置（严格卡包白名单过滤后的 IP/卡包/卡牌、6 阶稀有度、签语库、道具与未读邮件汇总）
   * - 纯静态预览或未部署 prism-admin 后端时静默降级返回 `{ ok: false, offline: true }`
   * - 若账号被管理员停用（403 ACCOUNT_BANNED），自动清理会话并上抛 `banned: true`
   */
  async function fetchBootstrap() {
    try {
      const data = await pb.send('/api/prism/bootstrap', {
        method: 'GET',
        requestKey: null,
      });
      if (!data || typeof data !== 'object' || !Array.isArray(data.packs)) {
        return { ok: false, offline: true };
      }
      const nextAdmin = Boolean(data.isTestAdmin && pb.authStore.isValid && !localAdminActive);
      if (nextAdmin !== remoteTestAdminFlag) {
        remoteTestAdminFlag = nextAdmin;
        onStateChange?.({ status, user: getUser() });
      }
      return { ok: true, data, pbBaseUrl: PB_BASE_URL };
    } catch (err) {
      const errCode = err?.response?.error || err?.data?.error || '';
      if (err?.status === 403 && errCode === 'ACCOUNT_BANNED') {
        pb.authStore.clear();
        profileRecordId = null;
        localAdminActive = false;
        remoteTestAdminFlag = false;
        writeLocalAdminSession(false);
        setStatus('guest');
        return {
          ok: false,
          banned: true,
          message: err?.response?.message || '该账号已被管理员停用，请联系馆长处理',
        };
      }
      return { ok: false, offline: true };
    }
  }

  /** 玩家拉取个人可见邮件列表（全服 + 定向邮件） */
  async function fetchMails() {
    if (!isCloudAuthenticated()) {
      return { ok: false, requireLogin: true, items: [] };
    }
    try {
      const res = await pb.send('/api/prism/mails', {
        method: 'GET',
        requestKey: null,
      });
      return { ok: true, items: Array.isArray(res?.items) ? res.items : [] };
    } catch (err) {
      const errCode = err?.response?.error || err?.data?.error || '';
      if (err?.status === 403 && errCode === 'ACCOUNT_BANNED') {
        return { ok: false, banned: true, message: err?.response?.message || '账号已被停用', items: [] };
      }
      return { ok: false, offline: true, message: translateAuthError(err), items: [] };
    }
  }

  /** 标记指定邮件已读 */
  async function markMailRead(mailId) {
    if (!isCloudAuthenticated() || !mailId) return { ok: false };
    try {
      const res = await pb.send(`/api/prism/mails/${encodeURIComponent(mailId)}/read`, {
        method: 'POST',
        requestKey: null,
      });
      return { ok: true, readAt: res?.readAt || new Date().toISOString() };
    } catch {
      return { ok: false };
    }
  }

  /**
   * 事务级原子领取邮件附件（防并发双领）：
   * 1. 先冲刷本地尚未上云的防抖存档，确保服务端基于最新存档累加附件不丢卡
   * 2. 调用 POST /api/prism/mails/{id}/claim
   * 3. 直接同步服务端返回的最新 profileData 至本地缓存
   */
  async function claimMail(mailId, currentProfile) {
    if (!isCloudAuthenticated() || !mailId) {
      throw new Error('请先登录云端账号后再领取邮件附件');
    }
    if (pendingProfile || currentProfile) {
      await pushNow(pendingProfile || currentProfile).catch(() => {});
    }
    try {
      const res = await pb.send(`/api/prism/mails/${encodeURIComponent(mailId)}/claim`, {
        method: 'POST',
        requestKey: null,
      });
      const user = getUser();
      if (user && res?.profileData) {
        clearTimeout(pushTimer);
        pushTimer = null;
        pendingProfile = null;
        syncRevsFromData(res.profileData);
        saveLocalProfile(user.id, res.profileData);
        writeOfflineDirty(user.id, false);
      }
      return res;
    } catch (err) {
      const msg = err?.response?.message || translateAuthError(err);
      const wrapped = new Error(msg);
      wrapped.status = err?.status || 0;
      wrapped.code = err?.response?.error || '';
      throw wrapped;
    }
  }

  /**
   * 事务级原子核销实体礼盒/活动兑换码（自动冲刷本地待传存档 + 防并发双领 + 返回最新云端存档与解锁卡包）
   */
  async function redeemCode(rawCode, currentProfile) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) {
      throw new Error('请输入有效的礼盒兑换码');
    }
    if (!isCloudAuthenticated()) {
      const err = new Error('请先登录云端账号后再核销兑换码');
      err.requireLogin = true;
      throw err;
    }
    if (pendingProfile || currentProfile) {
      await pushNow(pendingProfile || currentProfile).catch(() => {});
    }
    try {
      const res = await pb.send('/api/prism/redeem', {
        method: 'POST',
        body: { code },
        requestKey: null,
      });
      const user = getUser();
      if (user && res?.profileData) {
        clearTimeout(pushTimer);
        pushTimer = null;
        pendingProfile = null;
        syncRevsFromData(res.profileData);
        saveLocalProfile(user.id, res.profileData);
        writeOfflineDirty(user.id, false);
      }
      return res;
    } catch (err) {
      const msg = err?.response?.message || translateAuthError(err);
      const wrapped = new Error(msg);
      wrapped.status = err?.status || 0;
      wrapped.code = err?.response?.error || '';
      throw wrapped;
    }
  }

  /**
   * 极轻量化数据库好运口令发布（每用户每周最多 1 条 ~180B 索引记录，零明文暴露好友八卦上下文）
   * 若后端离线或纯静态预览环境，静默返回 null，由上层无缝回退至密文短口令
   */
  async function publishLuckyShare(record) {
    if (!record?.shortKey || localAdminActive || !pb.authStore.isValid) return null;
    try {
      const created = await pb.collection('lucky_shares').create(
        {
          short_key: record.shortKey,
          token_id: record.tokenId,
          sender_user: pb.authStore.record?.id || '',
          sender_name: record.senderName || '神秘藏家',
          buff: record.buff || 'luck',
          amount: Math.max(1, Number(record.amount) || 1),
          source: record.source || '今日开运祝福',
          note: record.note || '',
          friend_card: record.friendCard || '',
          luck_mood: record.luckMood || 'steady',
          week: record.week || '',
          date: record.date || '',
        },
        { requestKey: null }
      );
      return created;
    } catch {
      return null;
    }
  }

  /** 按唯一索引 short_key 单次精确查询数据库中的好运分享与好友近期抽卡八卦（O(1) 索引查询，无全表扫描） */
  async function lookupLuckyShare(shortKey) {
    const cleanKey = String(shortKey || '').trim().toUpperCase();
    if (!cleanKey || cleanKey.length < 8) return null;
    try {
      const rec = await pb.collection('lucky_shares').getFirstListItem(
        pb.filter('short_key = {:k}', { k: cleanKey }),
        { requestKey: null }
      );
      if (!rec) return null;
      return {
        tokenId: rec.token_id || rec.id,
        buff: rec.buff || 'luck',
        amount: Math.max(1, Math.min(3, Number(rec.amount) || 1)),
        source: rec.source || '好友好运祝福',
        senderName: rec.sender_name || '神秘藏家',
        note: rec.note || '',
        friendCard: rec.friend_card || '',
        luckMood: rec.luck_mood || 'steady',
        week: rec.week || '',
        date: rec.date || '',
        createdAt: Date.parse(rec.created) || Date.now(),
        fromDatabase: true,
      };
    } catch {
      return null;
    }
  }

  /** 拉取全服藏友镇馆展柜与四项趣味榜单（支持离线静默降级） */
  async function fetchSocialShowcase() {
    try {
      const res = await pb.send('/api/prism/social/showcase', {
        method: 'GET',
        requestKey: null,
      });
      return {
        ok: true,
        showcases: Array.isArray(res?.showcases) ? res.showcases : [],
        leaderboards: res?.leaderboards || {
          cleanest: [],
          mostRelic: [],
          luckyCollectors: [],
          goldCollectors: [],
        },
        myLikesGivenToday: Array.isArray(res?.myLikesGivenToday) ? res.myLikesGivenToday : [],
      };
    } catch (err) {
      return {
        ok: false,
        offline: !err?.status,
        message: err?.response?.message || '当前处于离线模式，登录后可同步藏友展馆与全服榜单',
        showcases: [],
        leaderboards: { cleanest: [], mostRelic: [], luckyCollectors: [], goldCollectors: [] },
        myLikesGivenToday: [],
      };
    }
  }

  /** 为藏友展柜点赞「沾欧气」（同对象每日 1 次，每日首次点赞获 +5 星尘） */
  async function likeSocialShowcase(targetUserId, currentProfile) {
    if (!isCloudAuthenticated()) {
      const err = new Error('请先登录云端账号后再给藏友展柜沾欧气');
      err.requireLogin = true;
      throw err;
    }
    if (pendingProfile || currentProfile) {
      await pushNow(pendingProfile || currentProfile).catch(() => {});
    }
    try {
      const res = await pb.send('/api/prism/social/like', {
        method: 'POST',
        body: { targetUserId },
        requestKey: null,
      });
      const user = getUser();
      if (user && res?.profileData) {
        clearTimeout(pushTimer);
        pushTimer = null;
        pendingProfile = null;
        syncRevsFromData(res.profileData);
        saveLocalProfile(user.id, res.profileData);
        writeOfflineDirty(user.id, false);
      }
      return res;
    } catch (err) {
      const msg = err?.response?.message || translateAuthError(err);
      const wrapped = new Error(msg);
      wrapped.status = err?.status || 0;
      wrapped.code = err?.response?.error || '';
      throw wrapped;
    }
  }

  /** 发起「求好友帮擦卡」短口令（8 位 PRxxxxxx，每日上限 1 次） */
  async function createPolishRequest(payload, currentProfile) {
    if (!isCloudAuthenticated()) {
      const err = new Error('请先登录云端账号后再发起好友擦卡求助');
      err.requireLogin = true;
      throw err;
    }
    if (pendingProfile || currentProfile) {
      await pushNow(pendingProfile || currentProfile).catch(() => {});
    }
    try {
      return await pb.send('/api/prism/social/polish-request', {
        method: 'POST',
        body: payload,
        requestKey: null,
      });
    } catch (err) {
      const msg = err?.response?.message || translateAuthError(err);
      const wrapped = new Error(msg);
      wrapped.status = err?.status || 0;
      wrapped.code = err?.response?.error || '';
      throw wrapped;
    }
  }

  /** 输入好友短口令「帮好友擦擦卡」（降低对方磨损 -16%，自己立得 +15 星尘） */
  async function assistPolishRequest(rawCode, currentProfile) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) {
      throw new Error('请输入有效的擦卡求助口令');
    }
    if (!isCloudAuthenticated()) {
      const err = new Error('请先登录云端账号后再帮好友擦卡');
      err.requireLogin = true;
      throw err;
    }
    if (pendingProfile || currentProfile) {
      await pushNow(pendingProfile || currentProfile).catch(() => {});
    }
    try {
      const res = await pb.send('/api/prism/social/polish-assist', {
        method: 'POST',
        body: { code },
        requestKey: null,
      });
      const user = getUser();
      if (user && res?.profileData) {
        clearTimeout(pushTimer);
        pushTimer = null;
        pendingProfile = null;
        syncRevsFromData(res.profileData);
        saveLocalProfile(user.id, res.profileData);
        writeOfflineDirty(user.id, false);
      }
      return res;
    } catch (err) {
      const msg = err?.response?.message || translateAuthError(err);
      const wrapped = new Error(msg);
      wrapped.status = err?.status || 0;
      wrapped.code = err?.response?.error || '';
      throw wrapped;
    }
  }

  // 页面切后台或关闭前尽力把未上传的防抖存档立刻用 keepalive 冲刷上云；切回前台自动静默校验云端最新版
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (pendingProfile && !localAdminActive) {
        flushWithKeepalive(pendingProfile);
        pushNow(pendingProfile);
      }
    } else if (getUser() && !localAdminActive) {
      pullLatestIfChanged();
    }
  });
  window.addEventListener('pagehide', () => {
    if (pendingProfile && !localAdminActive) {
      flushWithKeepalive(pendingProfile);
    }
  });
  window.addEventListener('online', () => {
    const user = getUser();
    if (!user || localAdminActive) return;
    if (pendingProfile) {
      pushNow(pendingProfile);
    } else if (readOfflineDirty(user.id)) {
      const localCached = loadLocalProfile(user.id);
      if (localCached) pushNow(localCached);
    } else {
      pullLatestIfChanged({ force: true });
    }
  });

  return {
    get status() {
      return status;
    },
    get pbBaseUrl() {
      return PB_BASE_URL;
    },
    getUser,
    isAdminAccount,
    isCloudAuthenticated,
    restoreSession,
    register,
    login,
    logout,
    scheduleSave,
    pushNow,
    pullLatestIfChanged,
    fetchBootstrap,
    fetchMails,
    markMailRead,
    claimMail,
    redeemCode,
    publishLuckyShare,
    lookupLuckyShare,
    fetchSocialShowcase,
    likeSocialShowcase,
    createPolishRequest,
    assistPolishRequest,
  };
}
