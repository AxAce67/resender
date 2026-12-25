import { useEffect, useRef } from "react";
import { lang } from "../../lib/i18n";

type Turnstile = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
export const siteKey: string | undefined = import.meta.env.VITE_TURNSTILE_SITE_KEY || undefined;

let loading: Promise<Turnstile> | null = null;

function load() {
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("Turnstile did not start")));
    script.onerror = () => reject(new Error("Could not load Turnstile"));
    document.head.append(script);
  });
  loading.catch(() => (loading = null));
  return loading;
}

/** Cloudflare's check that a person is signing up. Calls onToken(null) when the token can no longer be used */
export function HumanCheck({ onToken, onError }: { onToken: (token: string | null) => void; onError: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const handlers = useRef({ onToken, onError });
  useEffect(() => {
    handlers.current = { onToken, onError };
  });

  useEffect(() => {
    let id: string | null = null;
    let isGone = false;
    load().then(
      (turnstile) => {
        if (isGone || !box.current) return;
        id = turnstile.render(box.current, {
          sitekey: siteKey,
          action: "signup",
          language: lang,
          size: "flexible",
          theme: document.documentElement.dataset.theme ?? "auto",
          callback: (token: string) => handlers.current.onToken(token),
          "expired-callback": () => handlers.current.onToken(null),
          "error-callback": () => handlers.current.onError()
        });
      },
      () => handlers.current.onError()
    );
    return () => {
      isGone = true;
      if (id) window.turnstile?.remove(id);
    };
  }, []);

  return <div ref={box} className="min-h-[65px]" />;
}
