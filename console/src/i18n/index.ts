import { resolveLocale } from "../../../i18n/runtime.ts";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import en from "./en.json";
import zh from "./zh.json";
import ar from "./ar.json";

export const SUPPORTED_LOCALES = ["en", "zh", "ar"] as const;
export const ENABLED_LOCALES = ["en", "zh", "ar"] as const;
export const DEFAULT_LOCALE = "en" as const;
export const STORAGE_KEY = "phyntom.locale";
/** Locales that render right-to-left; drives <html dir="rtl">. */
export const RTL_LOCALES = ["ar"] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

function isRtl(locale: string): boolean {
  return (RTL_LOCALES as readonly string[]).includes(locale);
}

/** Set <html lang> + <html dir> for the given locale. */
function applyDocumentLocale(locale: string): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("lang", locale);
  document.documentElement.setAttribute("dir", isRtl(locale) ? "rtl" : "ltr");
}

function persistLocale(locale: string): void {
  try { window.localStorage.setItem(STORAGE_KEY, locale); window.localStorage.setItem("mx.locale", locale); } catch { /* storage blocked */ }
}

function resolveInitialLocale(): Locale { return resolveLocale(); }

const initial = resolveInitialLocale();

// eslint-disable-next-line @typescript-eslint/no-floating-promises
i18n.use(initReactI18next).init({
  lng: initial,
  fallbackLng: DEFAULT_LOCALE,
  resources: {
    en: { translation: en },
    zh: { translation: zh },
    ar: { translation: ar },
  },
  interpolation: {
    escapeValue: false, // React already escapes
  },
  // Keep dot-namespaced keys flat (e.g. "shell.nav.business") — don't try to
  // resolve as nested objects.
  keySeparator: false,
  nsSeparator: false,
});

/** Switch locale at runtime + persist to localStorage. */
export function setLocale(locale: Locale): void {
  if (!(ENABLED_LOCALES as readonly string[]).includes(locale)) return;
  persistLocale(locale);
  const url = new URL(window.location.href);
  url.searchParams.set("lang", locale);
  window.history.replaceState(window.history.state, "", url);
  // eslint-disable-next-line @typescript-eslint/no-floating-promises
  i18n.changeLanguage(locale);
  // Update <html lang> + <html dir> (RTL for Arabic) so CSS can target
  // [lang=...]/[dir=rtl] for fonts and bidi layout.
  applyDocumentLocale(locale);
  window.location.reload();
}

/** Current active locale (synchronous). */
export function getLocale(): Locale {
  return (i18n.language as Locale) ?? DEFAULT_LOCALE;
}

// Apply lang + dir attributes on boot.
applyDocumentLocale(initial);

export default i18n;
