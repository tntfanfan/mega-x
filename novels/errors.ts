import { ApiError } from '../console/src/lib/api';
export function errorMessage(error: unknown) {
  const code = error instanceof ApiError ? JSON.stringify(error.body) : '';
  const messages: Record<string, string> = { publication_assets_not_ready: '正式封面和简介还在准备中，请稍后审核发布。', publication_assets_changed: '出版资料已更新，请重新预览并审核。', wallet_debit_not_configured: '支付通道接入中，本次未扣款，章节尚未解锁。', insufficient_balance: '余额不足，请充值后再试。', wallet_outcome_pending: '扣款结果正在确认，请重试同一订单，不会重复扣款。', price_changed: '章节价格已更新，请刷新后重新确认。', source_changed: '原稿已更新，请重新载入预览。', publication_changed: '发布版本已更新，请刷新。', published_chapter_changed: '已发布正文发生变化，请保留原版并创建新作品发布。', no_approved_chapters: '作品还没有已定稿章节。', source_unavailable: '小说创作部暂时不可用，请检查公司实例是否运行。', chapter_unavailable: '章节已下架或不存在。', book_unavailable: '作品已下架或不存在。' };
  return Object.entries(messages).find(([key]) => code.includes(key))?.[1] || (error instanceof ApiError && error.status === 401 ? '请先登录 Mega X。' : '操作未完成，请稍后重试。');
}
