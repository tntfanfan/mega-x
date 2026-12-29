# Mega X 账号与钱包

官网账号中心的中文地址为 `/zh/account/`，英文地址为 `/account/`。英文和中文页由同一份 Vite 入口构建。官网各页、Phyntom X8 Console、游戏商店和测试商店使用同一份 HttpOnly 会话，不在页面间传递网站密码。localStorage 的 megax.session-change 仅通知同源窗口重新查询会话。

- `view=login` 和 `view=register` 会在认证完成后返回 next 指向的站内页面。通过 accountHref 生成链接，保留 Console 和游戏页的 hash。next 只接受指定站内页面。旧的 `/console/#/login` 会转到统一登录页。
- `view=account` 和 `view=wallet` 访问账号与钱包。未登录时显示登录或注册，完成后留在钱包。退出登录调用平台的注销接口。
- 复用 `/v1/auth/register`、`/v1/auth/login`、`/v1/auth/logout` 和 `/v1/me`。新用户的开通时机、赠送额度和幂等规则由平台处理。登录和注册不创建 AI 工作区或游戏角色。
- `/v1/me/wallet` 是正式人民币余额来源。点击充值可按现有人工流程联系管理员，网页没有自助入账权限。邮件仅在用户操作后打开，不会自动发送或产生已付订单。支付渠道与游戏正式扣费均未开放。
- 游戏商店使用 `/games/store-api/` 正式目录。公开测试商店、模拟充值和测试兑换已下线；管理员可在游戏板块「游戏币管理」直充，真实入账带审计和幂等回执。账号钱包的正常充值与消费不受影响。
- 在 frontend/mega-x 执行 `node --test account/links.test.mjs` 校验站内返回和会话通知。官网全量构建的入口包含账号、Console 和正式游戏商店。国内部署按 rel-deploy-k8s-cn 的同源 API 参数构建。
