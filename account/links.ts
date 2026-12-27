// Shared by the website, the Console hash router and both store builds.
const pages = /^\/(?:(?:zh|ar)\/)?(?:(?:company|contact|nuclear-fusion-energy|phyntom-x8|fann-gaming-ai|shorts|novels)\/)?$/;
const store = /^\/store-test\/(?:(?:zh|ar)\/)?fann-gaming-ai\/$/;

export function safeReturn(raw: string | null): string {
  if (!raw || raw.length > 3000 || !raw.startsWith("/") || /[\\\u0000-\u001f]/.test(raw)) return "";
  try {
    const url = new URL(raw, location.origin);
    if (url.origin !== location.origin || raw.startsWith("//")) return "";
    if (url.pathname === "/console/") {
      if (url.hash && !/^#\/(?:$|(?:business|dev|solo|admin)(?:[/?]|$))/.test(url.hash)) return "";
    } else if (!pages.test(url.pathname) && !store.test(url.pathname)) return "";
    return url.pathname + url.search + url.hash;
  } catch {
    return "";
  }
}

export function accountHref(
  locale: string, view: "login" | "register" | "wallet" | "account" = "account",
  next = location.pathname + location.search + location.hash,
) {
  const path = locale.startsWith("zh") ? "/zh/account/" : locale.startsWith("ar") ? "/ar/account/" : "/account/";
  const params = new URLSearchParams({ view });
  const safe = safeReturn(next);
  if (safe) params.set("next", safe);
  return path + "?" + params;
}

export const SESSION_KEY = "megax.session-change";
export function signalSession() {
  // Only a notification. Cookies stay HttpOnly and user data stays in memory.
  try { localStorage.setItem(SESSION_KEY, String(Date.now())); } catch { /* storage blocked */ }
}

export function watchSession(refresh: () => void) {
  const change = (event: StorageEvent) => {
    if (event.key === SESSION_KEY) refresh();
  };
  const page = (event: PageTransitionEvent) => { if (event.persisted) refresh(); };
  window.addEventListener("storage", change);
  window.addEventListener("pageshow", page);
  return () => {
    window.removeEventListener("storage", change);
    window.removeEventListener("pageshow", page);
  };
}
