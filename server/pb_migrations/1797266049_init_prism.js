/// <reference path="../pb_data/types.d.ts" />
/**
 * PRISM 云端账号与典藏存档表自动迁移脚本
 * 启动 PocketBase 时会自动执行，无需手动进后台建表！
 */
migrate((app) => {
  // 1. 放宽内置 users 表的最短密码长度至 6 位，方便朋友好记好输
  const users = app.findCollectionByNameOrId('users');
  const pwdField = users.fields.getByName('password');
  if (pwdField) {
    pwdField.min = 6;
  }
  app.save(users);

  // 2. 创建 profiles 云存档表（严格行级权限：每个账号只能读写自己的存档）
  const profiles = new Collection({
    type: 'base',
    name: 'profiles',
    listRule: 'user = @request.auth.id',
    viewRule: 'user = @request.auth.id',
    createRule: "@request.auth.id != '' && @request.body.user = @request.auth.id",
    updateRule: 'user = @request.auth.id && (@request.body.user:isset = false || @request.body.user = @request.auth.id)',
    deleteRule: null,
    fields: [
      {
        name: 'user',
        type: 'relation',
        collectionId: users.id,
        required: true,
        maxSelect: 1,
        cascadeDelete: true,
      },
      {
        name: 'nickname',
        type: 'text',
        max: 64,
      },
      {
        name: 'data',
        type: 'json',
        maxSize: 2000000,
      },
      {
        name: 'updated',
        type: 'autodate',
        onCreate: true,
        onUpdate: true,
      },
    ],
    indexes: ['CREATE UNIQUE INDEX idx_profiles_user ON profiles (user)'],
  });

  app.save(profiles);
}, (app) => {
  try {
    const col = app.findCollectionByNameOrId('profiles');
    if (col) app.delete(col);
  } catch (_) {}
});
