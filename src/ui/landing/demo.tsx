import { useEffect, useRef, useState } from "react";
import { MailPlus, RotateCcw } from "lucide-react";
import { t } from "../../lib/i18n";

const text = t.landing.demo;

// On wide screens there is room to start with an email open
const startPath = () => (window.innerWidth >= 1100 ? "/demo/inbox?open=meeting" : "/demo/inbox");

/** The real app in a frame, with sample data. See src/demo */
export function Demo() {
  const frame = useRef<HTMLIFrameElement>(null);
  const [src] = useState(startPath);
  const [run, setRun] = useState(0);
  // How many sample emails can still arrive. null while the app is loading
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    const onMessage = ({ source, data }: MessageEvent<{ demo?: { left: number } } | null>) => {
      if (source === frame.current?.contentWindow && data?.demo) setLeft(data.demo.left);
    };
    // The language can be changed in the settings of the sample
    const onStorage = ({ key }: StorageEvent) => {
      if (key === "resender.lang") window.location.reload();
    };
    window.addEventListener("message", onMessage);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("message", onMessage);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return (
    <section aria-label={text.label}>
      <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3 text-white">
        <h2 className="mr-auto text-2xl leading-snug font-bold sm:text-3xl lg:text-4xl">{text.lead}</h2>
        <button
          type="button"
          onClick={() => frame.current?.contentWindow?.postMessage("demo-receive", window.location.origin)}
          disabled={!left}
          className="btn border-white/35 bg-transparent text-white hover:bg-white/10"
        >
          <MailPlus size={17} aria-hidden />
          {text.receive}
        </button>
        <button
          type="button"
          onClick={() => {
            setLeft(null);
            setRun(run + 1);
          }}
          className="btn border-transparent bg-transparent px-2 text-white/80 hover:bg-white/10 hover:text-white"
        >
          <RotateCcw size={16} aria-hidden />
          {text.reset}
        </button>
      </div>
      <div className="on-light relative max-sm:-mx-2.5 h-[clamp(28rem,calc(100svh-15.5rem),50rem)] overflow-hidden rounded-2xl bg-canvas text-ink shadow-2xl lg:h-[clamp(28rem,calc(100svh-13rem),50rem)]">
        {left === null && (
          <p className="absolute inset-0 flex items-center justify-center text-sm text-muted">{text.loading}</p>
        )}
        <iframe
          key={run}
          ref={frame}
          src={src}
          title={text.frame}
          loading="lazy"
          className={`relative block size-full ${left === null ? "opacity-0" : ""}`}
        />
      </div>
      <p className="mt-3 text-sm text-white/75">{text.note}</p>
    </section>
  );
}
