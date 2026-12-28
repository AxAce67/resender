import { Link } from "react-router-dom";
import { t } from "../../lib/i18n";
import { Brand } from "./brand";
import { LanguageSwitch } from "./language-switch";

export function DocumentHeader() {
  return (
    <header className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5 sm:px-8">
      <Link to="/" aria-label={t.legal.toTop}>
        <Brand />
      </Link>
      <LanguageSwitch />
    </header>
  );
}
