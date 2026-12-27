# Mega X 短剧观众端

入口 `/shorts/`、`/zh/shorts/`。复用现有 AuthProvider、HttpOnly 会话、API 客户端、账号中心和 `/v1/me/wallet`。
国内站用 `npm run build:cn` 同源构建；本地 HTTP 不共享正式 HTTPS 登录态。

片单改为 GET `/v1/shorts/catalog`，包含所有账号显式上架的作品。生产空目录显示尚未上架，不回退概念片单。
集详情先查询 access；未登录引导原登录页，未解锁显示点数与明确的购买按钮，点数不足进入原充值中心。
解锁成功刷新余额；重复观看只查权益，不自动购买下一集。媒体不再从公共 MP4 地址读取。
收藏和播放进度按账号存在本地浏览器；购买权益存于服务端，可跨设备复用。

后端、上架格式和部署条件见 `platform/shorts/README.md`。
旧 `tools/export_series.py` 仅保留离线预览导出，默认 `.cache/shorts-preview`，禁止向 public 导出成片。
真实发布通过创作者中心上架，后台每 15 秒自动同步，视频进入私有目录。

已部署国内正式站，验收记录见 [INTEGRATION.md](INTEGRATION.md)。正式钱包原子幂等消费扩展尚未配置，购买会明确拒绝，不会模拟成功。

```powershell
node --experimental-strip-types --test shorts/catalog.test.mjs account/links.test.mjs
node node_modules/typescript/bin/tsc --noEmit --pretty false
npm run build:cn
```
