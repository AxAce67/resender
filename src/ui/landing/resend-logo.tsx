/** Resend's own file, unchanged. Follow https://resend.com/design/brand/logo: no effects, at least 16px high, space around it */
export const ResendLogo = ({ className }: { className: string }) => (
  <img src="/resend/wordmark-white.svg" alt="Resend" className={`w-auto ${className}`} />
);
