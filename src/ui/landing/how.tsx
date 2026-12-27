import { ArrowLeft, ArrowRight } from "lucide-react";
import { t } from "../../lib/i18n";
import { Mark } from "../components/brand";
import { ResendLogo } from "./resend-logo";

const text = t.landing.how;

const Way = () => (
  <div className="flex shrink-0 justify-center gap-6 py-1 text-xs text-white/80 lg:flex-col lg:gap-3 lg:px-1">
    <span className="flex items-center gap-1.5 lg:flex-col">
      {text.arrives}
      <ArrowRight size={22} aria-hidden className="max-lg:rotate-90" />
    </span>
    <span className="flex items-center gap-1.5 lg:flex-col-reverse">
      {text.reply}
      <ArrowLeft size={22} aria-hidden className="max-lg:rotate-90" />
    </span>
  </div>
);

const place = "flex flex-1 flex-col items-center justify-center gap-4 rounded-xl px-6 py-7 text-center";

/** The way an email takes, there and back */
export const How = () => (
  <div className="flex flex-col gap-3 lg:flex-row lg:items-stretch lg:[&>*]:self-center">
    <div className={`${place} bg-[#161616] lg:self-stretch!`}>
      <p className="flex h-7 items-center text-lg font-bold">{text.sender}</p>
      <p className="w-full max-w-64 rounded-lg bg-[#262626] px-4 py-2.5 text-left text-sm leading-6">
        <span className="block font-bold">{text.senderName}</span>
        {text.message}
      </p>
    </div>
    <Way />
    <div className={`${place} bg-[#161616] lg:self-stretch!`}>
      <ResendLogo className="h-7" />
      <p className="max-w-60 text-sm leading-6 text-balance text-white/80">{text.resend}</p>
    </div>
    <Way />
    <div className={`${place} on-light bg-white text-ink lg:self-stretch!`}>
      <p className="flex h-7 items-center gap-2.5 text-lg font-bold">
        <Mark className="size-7" />
        Resender
      </p>
      <p className="max-w-60 text-sm leading-6 text-balance">{text.resender}</p>
    </div>
  </div>
);
