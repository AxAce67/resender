import { useEffect, useRef, useState } from "react";
import { ChevronsUpDown, CircleUserRound, LogOut } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../lib/auth-context";
import { Avatar } from "./avatar";
import { SignOutDialog } from "./sign-out-dialog";
import { t } from "../../lib/i18n";

const itemClass = "flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm hover:bg-hover";

export function AccountMenu() {
  const { user } = useAuth();
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [isOpen]);

  return (
    <div
      ref={root}
      className="relative"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !isOpen) return;
        event.preventDefault();
        event.stopPropagation();
        setIsOpen(false);
        toggle.current?.focus();
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setIsOpen(false);
      }}
    >
      {isOpen && (
        <div
          id="account-menu"
          className="absolute inset-x-0 bottom-full z-30 mb-1.5 rounded-xl border border-line bg-surface p-1.5 shadow-lg"
        >
          <div className="px-3 pt-2 pb-3">
            <p className="text-xs text-muted">{t.accountMenu.signedIn}</p>
            <p className="mt-1 text-sm leading-5 font-medium wrap-anywhere">{user?.email}</p>
          </div>
          <div className="border-t border-line pt-1.5">
            <Link to="/settings/account" onClick={() => setIsOpen(false)} className={itemClass}>
              <CircleUserRound size={17} className="text-muted" />
              {t.accountMenu.account}
            </Link>
            <button
              onClick={() => {
                setIsOpen(false);
                setIsLeaving(true);
              }}
              className={itemClass}
            >
              <LogOut size={17} className="text-muted" />
              {t.common.logOut}
            </button>
          </div>
        </div>
      )}
      <button
        ref={toggle}
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-controls={isOpen ? "account-menu" : undefined}
        className="flex w-full items-center gap-2.5 rounded-lg py-1.5 pr-2.5 pl-2 text-left hover:bg-hover aria-expanded:bg-hover"
      >
        <span className="sr-only">{t.accountMenu.menu}</span>
        <Avatar name={user?.email ?? ""} />
        <span className="min-w-0 flex-1 truncate text-xs text-muted">{user?.email}</span>
        <ChevronsUpDown size={15} aria-hidden className="shrink-0 text-muted" />
      </button>
      {isLeaving && <SignOutDialog onClose={() => setIsLeaving(false)} />}
    </div>
  );
}
