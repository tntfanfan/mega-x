/** Authored interface copy only. Project text, names and API identifiers stay unchanged. */
import en from './ui.en.json' with { type: 'json' };
import ar from './ui.ar.json' with { type: 'json' };
export type Locale = 'en' | 'zh' | 'ar';
export const locales: readonly Locale[] = ['en', 'zh', 'ar'];
export function resolveLocale(): Locale {
  if (typeof location === 'undefined') return 'en';
  const explicit = new URLSearchParams(location.search).get('lang') as Locale;
  if (locales.includes(explicit)) return explicit;
  const prefix = location.pathname.match(/^\/(?:store-test\/)?(zh|ar)(?:\/|$)/)?.[1] as Locale;
  if (prefix) return prefix;
  if (location.pathname.startsWith('/console/')) {
    try { const stored = (localStorage.getItem('phyntom.locale') || localStorage.getItem('mx.locale')) as Locale; if (locales.includes(stored)) return stored; } catch { /* blocked storage */ }
    for (const tag of navigator.languages || [navigator.language]) { const base = tag.split('-')[0] as Locale; if (locales.includes(base)) return base; }
  }
  return 'en';
}
export const locale = resolveLocale();
export function ui(source: string, values: Record<string, string | number | boolean | null | undefined> = {}): string {
  const dictionary = locale === 'ar' ? ar : locale === 'en' ? en : {};
  const translated = (dictionary as Record<string, string>)[source] ?? source;
  return translated.replace(/\{\{(\w+)\}\}/g, (token, name) => Object.hasOwn(values, name) ? String(values[name] ?? '') : token);
}
export function localizedHref(href: string, language: Locale = locale): string {
  if (!href.startsWith('/') || href.startsWith('//')) return href;
  const url = new URL(href, location.origin);
  if (url.pathname.startsWith('/console/')) url.searchParams.set('lang', language);
  else {
    const path = url.pathname.replace(/^\/(zh|ar)(?=\/|$)/, '') || '/';
    url.pathname = (language === 'en' ? '' : '/' + language) + path;
    url.searchParams.delete('lang');
  }
  return url.pathname + url.search + url.hash;
}
export function rememberLocale(language: Locale): void {
  try { localStorage.setItem('phyntom.locale', language); localStorage.setItem('mx.locale', language); } catch { /* blocked storage */ }
}
if (typeof document !== 'undefined') {
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  rememberLocale(locale);
}
