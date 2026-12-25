import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { accountHref, safeReturn } from "../../../account/links";

// Keep existing /console/#/login links and protected-route bookmarks usable.
export default function Login() {
  const [params] = useSearchParams();
  const { i18n, t } = useTranslation();
  const path = params.get("next") || "/";
  const next = safeReturn("/console/#" + path) || "/console/#/";
  const target = accountHref(i18n.language, "login", next);
  useEffect(() => { window.location.replace(target); }, [target]);
  return <a href={target}>{t("auth.login.title")} · Mega X</a>;
}
