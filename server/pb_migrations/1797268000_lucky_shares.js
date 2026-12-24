/// <reference path="../pb_data/types.d.ts" />
/**
 * 极轻量化好友好运口令表（lucky_shares）
 * - 每位玩家每周最多写入 1 条约 180B 的轻量索引记录，对数据库存储与 IO 影响可忽略不计
 * - 分享口令仅携带 12 位随机 short_key（零明文、零网址），好友在收件箱粘贴后按唯一索引 O(1) 拉取 Buff 与引荐八卦
 */
migrate((app) => {
  try {
    if (app.findCollectionByNameOrId('lucky_shares')) return;
  } catch (_) {}

  const users = app.findCollectionByNameOrId('users');
  const col = new Collection({
    type: 'base',
    name: 'lucky_shares',
    listRule: '',
    viewRule: '',
    createRule: "@request.auth.id != ''",
    updateRule: null,
    deleteRule: null,
    fields: [
      { name: 'short_key', type: 'text', required: true, min: 8, max: 24 },
      { name: 'token_id', type: 'text', required: true, max: 32 },
      {
        name: 'sender_user',
        type: 'relation',
        collectionId: users.id,
        maxSelect: 1,
        cascadeDelete: false,
      },
      { name: 'sender_name', type: 'text', max: 32 },
      { name: 'buff', type: 'text', required: true, max: 24 },
      { name: 'amount', type: 'number', min: 1, max: 3 },
      { name: 'source', type: 'text', max: 40 },
      { name: 'note', type: 'text', max: 60 },
      { name: 'friend_card', type: 'text', max: 32 },
      { name: 'luck_mood', type: 'text', max: 16 },
      { name: 'week', type: 'text', max: 16 },
      { name: 'date', type: 'text', max: 16 },
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
    ],
    indexes: ['CREATE UNIQUE INDEX idx_lucky_shares_short_key ON lucky_shares (short_key)'],
  });

  app.save(col);
}, (app) => {
  try {
    const col = app.findCollectionByNameOrId('lucky_shares');
    if (col) app.delete(col);
  } catch (_) {}
});
