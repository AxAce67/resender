type ResendLogoProps = { kind: "wordmark" | "icon"; on?: "page" | "dark"; className: string };

/** Resend's own files, unchanged. Follow https://resend.com/design/brand/logo: no effects, at least 16px high, space around it */
export function ResendLogo({ kind, on = "page", className }: ResendLogoProps) {
  if (on === "dark") return <img src={`/resend/${kind}-white.svg`} alt="Resend" className={`w-auto ${className}`} />;
  return (
    <>
      <img src={`/resend/${kind}-black.svg`} alt="Resend" className={`w-auto dark:hidden ${className}`} />
      <img src={`/resend/${kind}-white.svg`} alt="Resend" className={`hidden w-auto dark:block ${className}`} />
    </>
  );
}
