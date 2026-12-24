import { useEffect, useRef, useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export type MenuItem = { label: string; icon: LucideIcon; run: () => void };

export function Menu({ label, icon, items }: { label: string; icon: ReactNode; items: MenuItem[] }) {
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    const onBlur = () => setIsOpen(false);
    window.addEventListener("blur", onBlur);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("blur", onBlur);
    };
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
      <button
        ref={toggle}
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-label={label}
        title={label}
        className="icon-btn aria-expanded:bg-hover"
      >
        {icon}
      </button>
      {isOpen && (
        <ul className="absolute top-full right-0 z-30 mt-1 w-max min-w-48 rounded-xl border border-line bg-surface p-1.5 shadow-lg">
          {items.map(({ label: name, icon: Icon, run }) => (
            <li key={name}>
              <button
                onClick={() => {
                  setIsOpen(false);
                  run();
                }}
                className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm hover:bg-hover"
              >
                <Icon size={17} className="shrink-0 text-muted" />
                {name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
