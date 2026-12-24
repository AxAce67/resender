export type Toast = {
  message: string;
  action?: { label: string; run: () => void };
  duration: number;
};

export function notify(message: string, action?: Toast["action"], duration?: number) {
  duration ??= action ? 6000 : Math.max(3000, message.length * 130);
  window.dispatchEvent(new CustomEvent<Toast>("mail-toast", { detail: { message, action, duration } }));
}
