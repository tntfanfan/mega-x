import { locale, localizedHref, rememberLocale, type Locale } from './runtime';
/** Public pages use localized URLs; preserve the current view, chapter and return path. */
export function LanguageMenu() {
  return <select className="mx-language-menu" aria-label={locale === 'ar' ? 'اللغة' : locale === 'zh' ? '语言' : 'Language'} value={locale}
    onChange={event => { const next = event.target.value as Locale; rememberLocale(next); location.assign(localizedHref(location.pathname + location.search + location.hash, next)); }}>
    <option value="en" lang="en">English</option><option value="zh" lang="zh">中文</option><option value="ar" lang="ar">العربية</option>
  </select>;
}
