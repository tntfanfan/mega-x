# FannX 游戏发行

官网游戏板块只使用正式入口，目录与发行接口位于 `/games/store-api/`。

- Metal Max 使用 `:8443/?embed=megax`，保留官网登录、角色和真实游戏消费。
- 掼蛋使用 `/games/guandan/`，沿用原账号、存档和游戏币账本，不复制模拟积分。
- Foreal 使用 `/foreal/`。
- [我要去修行](../../../third_party/output/wyqxx/README.md) 使用 `/games/store-api/wyqxx/play`。商店应用打包 `wyqxx_gateway.py`，游戏服务从 `third_party/output/wyqxx-service/megax/server.cjs` 启动。私有资源包取自 `third_party/output/wyqxx/h5/.cache/online/`，发布时保留 `audio`、`fairy`、`promo` 及封面。
- 官网钱包 `/v1/me/wallet` 使用真实 NewAPI 余额；充值入口 `/zh/account/?view=wallet&recharge=1`，游戏兑换入口 `#exchange`。支付渠道或原子扣款接口未配置时明确显示未开放。
- 原 `/store-test/` 和 `:8443/store-test.html` 下线。历史账本留存备份，模拟充值、测试点兑换与公开测试入口不再发布。

## 管理员游戏币直充

管理员在游戏板块顶部或页脚打开「游戏币管理」，搜索邮箱或昵称，选择账号、游戏和角色，再填写数量与原因并确认。无需手填玩家 ID。服务端重新校验 Mega X 会话的 admin 角色，各游戏在入账前再次校验角色归属。

支持 Metal Max 的 ISC、掼蛋的钻石和金蛋、Foreal 的岛币。目标必须已存在。请求编号、操作者、目标、币种、金额、前后余额与真实游戏账本一并提交。原订单重试只回读回执，参数不同则拒绝。这项管理操作不扣用户钱包余额。

订单和支付服务位于 `platform/game_commerce`，共享内部协议位于 `plugins/megax_commerce.py`。掼蛋构建器自动打包；Foreal 发布时同时复制 `megax_admin.py` 和 `megax_commerce.py` 到 server/。平台、发行服务与游戏通过独立 token 连接，配置见 `platform/game_commerce/README.md`。

## 构建与上线

```powershell
node fann-gaming-ai/build-production.mjs
python fann-gaming-ai/guandan/build.py --production
python -m unittest discover -s fann-gaming-ai -p test_production.py -v
```

发行接口使用 `compose.production.yaml`，监听 172.17.0.1:7335；掼蛋使用 `guandan/compose.production.yaml`，监听 7336。切换前备份页面、服务代码、SQLite 与掼蛋数据库，停止旧模拟商店的重试任务。掼蛋沿用原数据库配置与 namespace，先停止旧 game 进程再启动正式 game，数据库服务保持运行。按 `store-production.nginx` 更新游戏 location，保留账号 API、Foreal 代理和其他站点配置；nginx -t 通过后 reload。

前端只同步本次构建的 `_fann/` 和三个语言的 `fann-gaming-ai/index.html`，不覆盖官网其他页面。旧测试构建脚本与下面的历史说明仅供研发追溯，不用于公开发行。

---

## 历史研发记录（已下线）

# FannX 游戏商店

## 本地预览

在 frontend/mega-x 中安装项目锁定的 Node 依赖，使用 Python 3.11+ 安装本目录 requirements.txt，再执行以下命令。

```powershell
npm run fann:local
```

- [中文商店](http://127.0.0.1:5196/zh/fann-gaming-ai/) 和 [英文商店](http://127.0.0.1:5196/fann-gaming-ai/)
- [发行管理](http://127.0.0.1:5196/fann-admin/)
- 在另一个终端从同一目录执行 `python fann-gaming-ai/test_local.py -v`。测试使用独立临时数据库。
- 仅更新页面时可执行 `node fann-gaming-ai/build.mjs`，然后刷新。构建输出到 node_modules/.fann-preview，预览不包含企业 Console。

首次启动从 catalog.json 初始化六个原创街机试玩。新建游戏需要唯一 ID、版本、名称、封面和至少一个发行地址。Web 使用允许嵌入的 HTTPS 地址，无法嵌入时使用独立窗口。Android 和 PC 可以上传文件或指定 HTTPS 地址。iOS 使用 apps.apple.com 链接。保存后刷新商店查看。回退恢复上一次保存的元数据和文件引用。统计按浏览详情、进入运行页、点击下载记录，不代表完成安装。

本地数据默认保存在 .cache/fann，可用 FANN_DATA 指向单独的目录。收藏保存在当前浏览器。本地测试账号可用临时身份或本地邮箱密码，均不能登录线上游戏。在本机点击 Metal Max 会打开官网同域测试页，登录始终在官网完成。FANN_METAL_URL 为空字符串时隐藏 Metal Max。

local.py 只监听 127.0.0.1。运营接口没有正式角色鉴权，禁止将本地应用代理到公网。文件上传只做类型和大小初筛，已知文件地址可直接读取。

## 历史测试方案（已下线，仅供研发参考）

以下入口与模拟账本不属于当前官网，不得恢复到公开发行环境。

[我要去修行](https://180.184.177.162/store-test/zh/fann-gaming-ai/#game/wyqxx)提供竖屏网页试玩，登录 Mega X 后可创建宗门，进度按账号保存。每个测试点兑换 10 仙玉。构建、试玩限制和验收流程见[修行接入说明](../../../third_party/output/wyqxx/h5/README.md)。

历史版本中，掼蛋进入官网与测试商店的默认游戏目录，无需 `guandan_client` 参数。官网[详情页](https://180.184.177.162/zh/fann-gaming-ai/#game/guandan)和[开始游戏](https://180.184.177.162/zh/fann-gaming-ai/#play/guandan)连接现有独立掼蛋测试服；测试商店入口继续可用。使用官网账号进入，支持电脑和手机横屏。游戏自带的金蛋、钻石和练习存档仅存在于独立的掼蛋测试库中。子模块和服务的构建、验收、回退见[掼蛋接入说明](guandan/README.md)。

- [官网测试商店](https://180.184.177.162/store-test/zh/fann-gaming-ai/) 提供固定目录、在线试玩、离线包、模拟充值和测试兑换。没有管理、上传或注册测试身份的接口。
- 通过 Mega X 账号中心登录，浏览器沿用官网 HttpOnly Cookie。账号退出会同时结束这个浏览器的官网会话。游戏商店服务不接收官网登录密码。
- Metal Max 使用 /v1/me/game-login 生成的游戏专用凭据。仅在指定游戏窗口、固定来源和准备消息都匹配时传递。首次进入需创建角色。已有同邮箱独立游戏账号不会自动合并。
- 六款在线街机试玩只接收当前账号展示名，不需要独立游戏账号。离线包没有会话。后续接入其他有账号的游戏需单独配置凭据受众、受信来源、角色查询、兑换币种和比例。
- 在 Metal Max 点「开始游戏」，登录后选择指挥官进入游戏。右上角显示当前角色和测试 ISC。打开「测试兑换」可将 1 个测试点换成 10 测试 ISC。游戏内浮层显示到账提示，正式角色现金和交易所可用额保持原值。
- 首次进入测试游戏时先读取名册，避免旧角色与账号使用同一编号时重复登录。新建角色会在选角后补同步。需要手动更新名册时，先退出游戏，在商店「兑换 ISC」里选择「同步角色」。
- 测试容器为单进程。其他窗口兑换成功后，/store-api/watch/metal-max 使用 SSE 通知同一账号重新拉取测试钱包，不传输凭据或余额。断线重连、窗口重新获得焦点时回读。游戏入口只接收指定来源和当前角色的信息。
- 每账号独立发放 100 个测试点，按 1 元 = 1 点 = 10 ISC 预览，只接受正整数。确认兑换后写入独立的 SQLite 测试账本。每个用户、游戏、角色单独记录游戏币，订单号在同一用户下去重。服务端按登录身份校验归属，同一事务内完成扣点、角色入账和订单写入。
- 官网余额只读。测试点与官网额度分开，测试 ISC 不写入正式角色资产。正式兑换需在官网权威账本支持带订单号的原子余额校验、扣减和退款，游戏端需实时复核角色归属、持久化幂等发币并刷新在线余额。跨服务超时应先按订单号查账，再决定补发或退款。

### 自助充值与共享测试账本

1. 用官网账号打开[测试钱包](https://180.184.177.162/store-test/zh/fann-gaming-ai/#wallet)。首次访问测试钱包会得到 100 个测试点，已有账号保留原测试余额。选择微信支付或支付宝，输入 1 到 1000 的整数金额。模拟收银台不会调用商户接口、展示收款码或产生真实扣款。
2. 确认模拟付款后每元增加 1 个测试点。待付款订单会保留 15 分钟，同一账号一次只能有一笔，可刷新恢复或取消。服务端生成并校验模拟回执，同一事务内完成入账与订单状态更新。重复确认不会重复入账。
3. 在 [AI Native 测试页](https://180.184.177.162/store-test/zh/fann-gaming-ai/#ai-native) 提取一句摘要。每次成功扣 1 个测试点，原文不入库，不调用付费模型或正式工作台。
4. 在 [Metal Max 兑换页](https://180.184.177.162/store-test/zh/fann-gaming-ai/#exchange)选择已有角色。每个测试点兑换 10 测试 ISC。
5. 在[掼蛋兑换页](https://180.184.177.162/store-test/zh/fann-gaming-ai/#diamonds)输入要使用的测试点，核对当前账号并确认。每点增加 100 颗测试钻石，金蛋余额不变。也可从掼蛋大厅点击钻石旁的加号，再点「Mega X 点数兑换钻石」。回到钱包可核对充值、摘要任务和游戏兑换的最近 25 条记录。

测试服务需同步 billing.py 和 diamonds.py。billing.py 与 exchange.py 共用 credits.sqlite，禁止将模拟付款连接到任何正式账本。部署前备份测试站和 SQLite，按[掼蛋接入说明](guandan/README.md)配置发钻服务。先同步 Python 文件与带哈希的静态资源，再重启测试容器，确认未登录访问 /store-test/store-api/billing 返回 401 后更新两个语言的测试入口。回退保留现有账本，不覆盖之后产生的用户记录。

### 构建与验证

从 frontend/mega-x 运行以下命令。两份构建产物分别在 node_modules/.fann-preview 和 node_modules/.fann-test。

```powershell
node fann-gaming-ai/build.mjs
node fann-gaming-ai/build-test.mjs
python -m unittest discover -s fann-gaming-ai -p 'test_*.py' -v
```

从 frontend/phaser3/metal-max 运行登录回归测试。

```powershell
node --test js/scenes/LoginEmbed.test.js js/scenes/LoginConnectTimeout.test.js
```

### 测试环境维护

遵循 rel-deploy-k8s-cn 的本地构建、备份和校验规则。A 上 /srv/fann-test/compose.yaml 对应 compose.test.yaml，app/ 只包含 preview.py、exchange.py、games.py、catalog.json、arcade.html 和 site/ 目录下的 .fann-test 构建产物。data/ 只放独立测试账本，属主 65534。保持原游戏服务、官网 API 和游戏登录密钥不变。该容器复用宿主机已有只读 Python 环境与现有镜像，仅在 Docker 网桥 172.17.0.1 的 7331 端口监听。store-test.nginx 中的 location 限于官网 HTTPS 虚拟主机。更改后先运行 nginx -t，再平滑重载。

游戏测试入口位于 :8443/store-test.html，复用游戏静态资源和免登修正。保留当前版本的 store-test.html 副本，在 frontend/mega-x 执行 `node fann-gaming-ai/build-test-game.mjs .cache/store-test/store-test.html`。只同步 node_modules/.fann-test-game 下新生成的 assets/fann-isc-*.js 和 store-test.html，先脚本后页面，不替换游戏 index.html。脚本只在测试商店内嵌并传入 testIsc=1 时启用。仅回退到账演示时恢复备份的测试入口、测试商店页面和 preview.py，重启测试商店容器，保留当前测试账本。

回退时仅移除测试区的两条 Nginx 路由，验证语法并重载，然后在 /srv/fann-test 执行 docker compose stop store。保留测试数据和备份。不要覆盖之后其他人发布的配置或停止原有官网与游戏服务。

## 受限的真实兑换验收

ops/ 内是服务器管理员使用的验收工具，不打包进商店，不挂载到公开测试容器。该工具只允许通过身份校验的专用测试账号和已选角色 FannQA01，金额固定为 1 元，发放 10 ISC。网站的「确认测试兑换」不会触发真实结算。

- 服务器的 /srv/fann-test/ops/approved.json 由管理员单独配置，包含官网用户标识、邮箱、官网账本映射编号、游戏账号编号、角色标识和昵称。不要提交该文件或在这里保存密码。目录权限为 0700，文件权限为 0600。
- 默认运行 python3 settle.py 只查账。它在官网 API 的环境内使用现有 New API 客户端核对可用额度，在游戏环境内使用 DurableStore 检查角色归属与 ISC 流水。管理员命令通过标准输入传递数据，不将凭据放入命令行。
- 写入操作必须显式选择。已完成本次验收，无需再次执行。官网账户目录内的 metal-max-qa1.json 固定记录该账号本次订单。先持久化 submitting，再执行额度扣减。确认扣减后记为 paid，游戏交易提交及回读后记为 delivered。游戏端由现有 IscMoneyPort 和 storage_receipt 在同一事务内更新角色和现金流水。
- 如果停在 submitting，不要重置状态或再次扣款。先核对官网上游调整日志和余额。paid 状态只能补发同一订单并核对流水。出现提交结果不明确时先查询对应订单，禁止人工重复加币或删除回执。
- python3 verify_character.py 会在已完成订单的测试账号上建立一次正常游戏会话，选择已批准角色，对比登录返回值和交易系统的实际可用 ISC。会更新正常登录时间，不下单。只在测试账号离线时执行。
- 正式验收命令保留离线限制。公开测试商店的积分与正式游戏余额相互独立。公开真实兑换前仍需处理线上订单查询、异常对账和退款。

## 在线角色到账的隔离测试

测试在临时目录中创建 FannQA01 的本地测试身份和两份 SQLite 账本。商店从 100 个测试点扣 1 点，角色由 1,000,000 ISC 变为 1,000,010 ISC。测试使用一条本机 WebSocket 连接，运行游戏的消息处理、角色更新、系统提示队列与交易所面板。它模拟选角完成后的会话，不连接官网、正式游戏服或真实账本，不重放之前的线上订单。

结算进程在事务提交后才写入空的 .ready 文件。游戏线程检查订单回执、角色归属、币种与 10 ISC 流水，按当前余额更新角色缓存，沿用 change_revenue 消息。store_isc_received 只负责到账提示和已打开的交易所余额刷新。处理完成后文件改为 .seen，重复通知不会再次发币。补发通知时只重新校验已提交订单。

服务默认关闭此功能。隔离测试将 StoreIsc.DIRECTORY 指向私有临时目录，自动写入仅含 user 和 role 的 allow.json。独立测试进程需要共享同一私有目录，Linux 下属主为运行用户且权限为 0700。仅启用时每 250 毫秒检查文件，有待处理的回执才查库。普通登录、单机模式和游戏交易规则保持原状。

在仓库根目录运行测试。需要 Python 3.11 及以上、Node.js 22 及以上、商店和游戏的测试依赖。

```powershell
python -m unittest discover -s frontend/mega-x/fann-gaming-ai/ops -v
```
