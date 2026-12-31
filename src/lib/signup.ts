/** Whether public sign-up is open. The signup function reads the same setting when it is deployed */
export const isSignupOpen = import.meta.env.VITE_SIGNUP_OPEN === "true";
export const siteKey: string | undefined = import.meta.env.VITE_TURNSTILE_SITE_KEY || undefined;
