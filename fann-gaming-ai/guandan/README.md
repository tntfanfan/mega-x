# 掼蛋测试服

## 检出和构建

从 lgh 根目录检出两个独立 Git 子模块。客户端位于 frontend/guandan，服务端位于 backend/guandan-server。两个仓库的 main 分支均来自 202.108.31.39:8086 下的 lgh 组，实际版本以父仓库固定的提交为准。

```powershell
git -C frontend submodule update --init -- guandan
git -C backend submodule update --init -- guandan-server
Set-Location frontend/mega-x
python -X utf8 fann-gaming-ai/guandan/build.py
node fann-gaming-ai/build-test.mjs
node fann-gaming-ai/build.mjs
python -X utf8 -m unittest discover -s fann-gaming-ai -p "test_*.py" -q
```

build.py 在 .cache/guandan 生成 guandan.tgz，把两个子模块按原服务预期的同级布局打包。客户端资源路径、牌桌链接、房间 WebSocket 和返回商店按钮在构建副本中处理。未复制本机登录页。游戏规则、原始美术资源和两个上游仓库保持不变。部署和本地开发均应保留 vendor 中的许可文件。公开发行前需确认原仓库说明中提到的素材和第三方运行时授权范围。

## 测试站部署

- 在 A 的 /srv/guandan-test 部署 guandan.tgz 中的 app 和 compose.yaml。先检查同名服务、端口与现有存档，升级前备份现有文件。游戏服务复用本机只读 Python 环境和已有镜像，监听 Docker 网桥 172.17.0.1 的 7332 端口。独立 MySQL 仅在宿主机回环地址的 7333 端口提供连接，数据存放在 Compose 命名卷中。
- 初次部署在该目录下建立仅管理员可访问的 secrets 目录。root_password 和 db_password 分别为 MySQL 管理员和 guandan 用户的独立随机口令。mysql.json 含 host、port、user、password、database，取值与 Compose 配置对应，数据库为 guandan_test。仅授予容器用户 65534 读取 mysql.json 的权限。保留既有配置和数据卷，服务密钥不进入仓库和构建包。
- 使用 docker compose up -d 启动。对照上级 store-test.nginx 将掼蛋的独立 location 放进官网 HTTPS 虚拟主机。备份配置，执行 nginx -t 通过后平滑重载。测试地址为 /store-test/guandan/api/health。未登录访问 /store-test/guandan/api/state 必须返回 401。游戏内账号登录接口被关闭。
- 在测试商店同步 games.py、preview.py 和 node_modules/.fann-test 的资源后重启测试商店容器，再切换中英文入口 HTML。支持此游戏的客户端通过 catalog?guandan_client=1 取目录。旧版客户端继续使用原目录。
- serve.py 只将当前会话 Cookie 发到同一台主机的官网 /v1/me 校验账号。存档由该账号的稳定标识映射生成。房间 WebSocket 连接会定期复核会话。游戏测试钱包独立于官网余额、测试点和 Metal Max 的 ISC。

## 验收和回退

把 check.py 放在服务器 Compose 目录，从该目录运行以下命令。测试脚本启动只监听回环地址的临时服务，模拟四个官网身份，使用随机测试命名空间验证读档、隔离、建房、各自手牌、断线重连、整局结算、战绩、自动匹配和 WebSocket 登出，结束时只清理自己的测试数据。

```sh
docker compose exec -T game /workspace/LGH2/.container/game-venv/bin/python - < check.py
```

手动验证可从[测试商店](https://180.184.177.162/store-test/zh/fann-gaming-ai/#game/guandan)点“开始游戏”。登录后应返回掼蛋并进入大厅。在测试钱包中点“返回商店”保留官网登录状态。四人联机请使用四台设备或四个相互独立的浏览器配置文件。一个浏览器配置文件的普通标签页共享官网会话。

回退时先恢复备份的测试商店脚本和入口并重启测试商店。移除本次掼蛋 location，验证配置后平滑重载。最后在 /srv/guandan-test 下执行 docker compose stop。保留数据库卷和密钥，避免覆盖其他服务和发布后的用户存档。
