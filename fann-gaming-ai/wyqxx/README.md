# 我要去修行 · Mega X 网页试玩

[测试商店](https://180.184.177.162/store-test/zh/fann-gaming-ai/#game/wyqxx) · [开始游戏](https://180.184.177.162/store-test/zh/fann-gaming-ai/#play/wyqxx) · [兑换仙玉](https://180.184.177.162/store-test/zh/fann-gaming-ai/#jade)

使用项目中的 `third_party/output/wyqxx/tools/home` 竖屏演示和同目录树下的游戏资源，沿用 0.0.1689 网页试玩规则。首登取名、创立宗门后进入修炼，支持收徒、宗门任务、锁妖塔等已有玩法。角色进度、数值和结算仅供试玩。安卓包、原服账号、原服存档、联网聊天均不在此版本中。

## 构建和验证

先按素材仓库说明取齐 Git LFS 资源。以下命令在 `frontend/mega-x` 运行，需已安装项目的 Node 依赖。Python 依赖应安装在独立虚拟环境内。

```powershell
python -m pip install -r fann-gaming-ai/wyqxx/requirements.txt
python -X utf8 fann-gaming-ai/wyqxx/build.py
node fann-gaming-ai/build-test.mjs
$env:FANN_WYQXX = (Resolve-Path .cache/wyqxx/build).Path
python -X utf8 fann-gaming-ai/wyqxx/check.py
python -X utf8 -m unittest discover -s fann-gaming-ai -p "test_*.py" -q
```

构建器在临时目录生成客户端、字库、回放规则和商店封面。源目录保持只读。客户端和服务端使用同一组修炼规则与丹方。素材、生成页面和原生扩展不进入商店源码仓库。更新来源时需核对上游界面入口和已有存档的回放兼容性。

验收脚本用临时 SQLite 和模拟的官网会话，包含登录检查、跨账号拒绝、重复下单、扫荡、存档冲突和回执丢失后的重试。手测可按以下步骤进行。

1. 用 Mega X 登录，在测试钱包模拟充值，1 元增加 1 个测试点。每点兑换 10 仙玉，可从商店详情、测试钱包、游戏顶栏或游戏里的仙玉图标进入。
2. 点「踏入仙途」，创建角色和宗门。修炼两次，第二次收徒。在「历练」进入锁妖塔，挑战首层。
3. 通关后首次扫荡免费，再扫荡一次扣 1 仙玉。从 10 仙玉起步应剩 9 仙玉。返回商店再次进入，核对宗门、弟子、仙玉和钱包最近明细。

## 登录、账本与存档

- 测试站使用 `/store-api/catalog?guandan_client=1&wyqxx_client=1` 取目录。已发布的旧商店继续使用原目录。游戏页面、存档和兑换接口都依赖当前 Mega X 会话，登录密码不发给游戏。
- 仙玉订单在 `test_wyqxx_orders` 记录。扣点和增加仙玉在同一测试 SQLite 事务里完成，按账号和订单号去重。修改订单金额、指定其他收款账号和上传余额都会被拒绝。正式余额及其他游戏币不参与结算。
- 每账号一个宗门。客户端只提交新增的操作、角色资料、计时和版本号，单批最多 40 项。服务端使用 QuickJS 在独立上下文运行预构建规则，按历史操作重算累计消费。用户输入作为 JSON 数据传递。存档写入 `test_wyqxx_save`，旧版本不能覆盖新存档。
- 进度在操作后、前台每 30 秒和离开时同步。待处理事件和未选择的装备在下次登录恢复。仅前台计时。试玩沿用原网页的 2000 次操作上限，请勿在多个窗口同时操作同一存档。

## 测试站部署

1. 备份测试商店应用和 `credits.sqlite`，以独立容器、临时数据库执行上述验收脚本。保持正式站和其他游戏服务不变。
2. 仅向测试商店提供适用于其 Python 版本、平台和架构的 `quickjs-ng` 运行包及许可证。将 `cultivation.py`、`billing.py`、`games.py`、`preview.py` 与构建出的 `wyqxx.html.gz`、`wyqxx-rules.js` 一起放在应用目录。后两项也可放在 `FANN_WYQXX` 指定的私有目录。不要把它们放在静态站点根目录。
3. 先部署 `node_modules/.fann-test/assets`，保留原静态资源。重启测试商店，确认游客访问 `/store-test/store-api/wyqxx/play`、`/store-test/store-api/wyqxx/state` 和 `/store-test/store-api/billing/wyqxx` 都返回 401。核对新旧目录后切换两个语言的入口 HTML。
4. 回退时恢复旧入口和应用脚本，重启测试商店。保留测试账本和存档，避免丢失发布后已经完成的订单。
