# Foreal 官网接入

源代码由 `frontend/godot/foreal` 和 `frontend/godot/foreal-server` 两个子模块维护。游戏入口 `/foreal/`，目录条目由 `games.py` 提供，中英文官网与测试商店都会读取。Godot 使用无多线程的 Web 导出，保留原生 iOS 导出。

Foreal 在独立窗口打开，避免现有商店 iframe 的沙箱阻止登录跳转。未登录时先跳到官网账号中心，登录后回到游戏详情，再点开始游戏即可进入；存档始终归属官网账号。

## 构建与部署

从 Godot 客户端根目录执行 `python tools/build_web.py --godot <Godot 4.8 程序>`。需要对应版本的 `web_nothreads_release.zip` 导出模板；产物在 `build/web`，包含中文字体和原项目美术。

按 `rel-deploy-k8s-cn` 技能在本机构建。将服务端已提交源码放在 `/srv/foreal/app/server`，Web 产物放在 `/srv/foreal/app/web`；本目录 `compose.yaml` 放在 `/srv/foreal/compose.yaml`。数据单独保留在 `/srv/foreal/data`，属主 65534，不能被发布覆盖。服务复用已有只读 Python 环境和镜像，只监听 Docker 网桥的 7334 端口。

备份现有游戏目录、商店 `games.py` / `preview.py` 和官网 Nginx 配置，在 HTTPS 虚拟主机加入本目录 `nginx.conf` 的 location。启动独立容器，确认健康检查成功和匿名读档返回 401，再 `nginx -t` 并平滑重载。最后更新商店目录和 `preview.py` 的 Foreal 接线，只重启商店容器。无需替换官网前端或其他游戏脚本。

## 身份与存档

设置 `FOREAL_MEGAX_URL` 后，游戏的每次 API 请求都向官网 `/v1/me` 验证 HttpOnly Cookie。岛屿归属由官网返回的账号编号确定；客户端发送的账号编号不作为身份凭据。换号、登出、跨来源写请求均被拒绝。WebSocket 每次消息也复核身份。该模式关闭匿名建档，独立原生部署不设置此变量则保持设备会话方式。

图片与对白使用真实生成服务；声音按用户确认沿用原 HTML 的角色音节音效，不接 Crystal TTS。密钥仅放在 `/srv/foreal/providers.env`（0600），由 Compose 的 `env_file` 注入，不能包含在 Web 导出或提交中。配置名称见 `foreal-server/.env.example`。首次启用配置时使用 `docker compose -f /srv/foreal/compose.yaml up -d --force-recreate game`，单纯 restart 不会重新加载环境变量。当前没有 iOS App Store 下载链接。

原生端使用 `/foreal/v1/native/start`、`poll`、`revoke` 和 `/foreal/native/approve`，在系统浏览器核对授权码并由官网账号确认。Nginx 只透传官网身份 Cookie 与 `foreal_device_csrf`，后者是授权表单的 CSRF 防护，不能省略。设备 Bearer 会话单独存储哈希、到期时间和撤销状态，不依赖把浏览器 Cookie 复制到 Godot。

## 验收与回退

检查 `/foreal/health`、`/foreal/index.wasm`、官网游戏目录中的 `foreal` 条目；匿名 `/foreal/v1/islands` 应为 401。通过官网账号进入游戏后验证建岛、刷新续档及账号隔离。

回退先恢复商店目录，再恢复本次备份的 Nginx 配置并验证/重载，最后停止 Foreal 容器。保留 `data` 和备份，不回滚用户在发布后产生的存档。
