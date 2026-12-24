const KEY = "resender.notify";

export const isNotifySupported = () => "Notification" in window;
export const isNotifyOn = () =>
  isNotifySupported() && Notification.permission === "granted" && localStorage.getItem(KEY) === "on";

export async function turnNotifyOn() {
  if ((await Notification.requestPermission()) !== "granted") return false;
  localStorage.setItem(KEY, "on");
  return true;
}
export const turnNotifyOff = () => localStorage.removeItem(KEY);

export function notifyDesktop(id: string, title: string, body: string, onOpen: () => void) {
  if (!isNotifyOn() || (document.visibilityState === "visible" && document.hasFocus())) return;
  try {
    const notification = new Notification(title, { body, tag: id, icon: "/favicon.svg" });
    notification.onclick = () => {
      window.focus();
      onOpen();
      notification.close();
    };
  } catch {
    // Some mobile browsers don't allow this kind of notification
  }
}
