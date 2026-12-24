/// <reference path="../pb_data/types.d.ts" />
/**
 * 预置默认全解锁测试账号（admin / 112233）
 * email 映射严格遵循 normalizeAccountIdentity('admin') -> u_61646d696e@prism.local
 */
migrate((app) => {
  const users = app.findCollectionByNameOrId('users');
  const email = 'u_61646d696e@prism.local';
  try {
    const existing = app.findAuthRecordByEmail('users', email);
    if (existing) return;
  } catch (_) {}

  const rec = new Record(users);
  rec.set('email', email);
  rec.set('name', 'admin');
  rec.set('verified', true);
  rec.setPassword('112233');
  app.save(rec);
}, () => {});
