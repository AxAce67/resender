import { callApi, UserError } from "./appwrite";
import { t } from "./i18n";

export const isPushSupported = () =>
  "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** iPhone and iPad allow notifications only when opened from the home screen */
export const needsHomeScreen = () => /iPhone|iPad/.test(navigator.userAgent) && !("Notification" in window);

const toBytes = (value: string) =>
  Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));

async function getSubscription() {
  if (!isPushSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}

export const isPushOn = async () =>
  isPushSupported() && Notification.permission === "granted" && Boolean(await getSubscription());

async function isSameKey(subscription: PushSubscription, key: Uint8Array) {
  const current = subscription.options.applicationServerKey;
  return Boolean(current) && new Uint8Array(current!).every((byte, index) => byte === key[index]);
}

export async function turnPushOn() {
  const { publicKey } = await callApi<{ publicKey: string }>("GET", "/push");
  if (!publicKey) throw new UserError(t.push.notReady);
  const key = toBytes(publicKey);
  await navigator.serviceWorker.register("/sw.js");
  const { pushManager } = await navigator.serviceWorker.ready;
  let subscription = await pushManager.getSubscription();
  if (subscription && !(await isSameKey(subscription, key))) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const { endpoint, keys } = subscription.toJSON();
  await callApi("PUT", "/push", { endpoint, keys });
}

export async function turnPushOff() {
  const subscription = await getSubscription();
  if (!subscription) return;
  const { endpoint } = subscription;
  await subscription.unsubscribe();
  await callApi("POST", "/push/delete", { endpoint });
}

export async function testPush() {
  const subscription = await getSubscription();
  await callApi("POST", "/push/test", { endpoint: subscription?.endpoint });
}
