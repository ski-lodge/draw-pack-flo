/// <reference path="../pb_data/types.d.ts" />
/**
 * 允许只传 { nickname, data } 的部分字段 PATCH 更新（同时依然禁止篡改 user 归属）
 */
migrate((app) => {
  const profiles = app.findCollectionByNameOrId('profiles');
  profiles.updateRule =
    'user = @request.auth.id && (@request.body.user:isset = false || @request.body.user = @request.auth.id)';
  app.save(profiles);
}, (app) => {
  const profiles = app.findCollectionByNameOrId('profiles');
  profiles.updateRule = 'user = @request.auth.id && @request.body.user = @request.auth.id';
  app.save(profiles);
});
