self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// Leaves out the sample inbox, which is a frame inside the landing page
const openPages = async () =>
  (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).filter(
    ({ frameType }) => frameType !== "nested"
  );

async function show({ title, body, url, tag }) {
  const isWatching = (await openPages()).some((page) => page.focused);
  // While Resender is in view, notify inside the page. Safari revokes the subscription if no notification is shown
  const canSkip = /Chrome|Firefox/.test(self.navigator.userAgent);
  if (isWatching && canSkip && tag !== "test") return;
  await self.registration.showNotification(title, {
    body,
    tag,
    icon: "/icons/192.png",
    badge: "/icons/badge.png",
    data: { url }
  });
}

self.addEventListener("push", (event) => {
  if (event.data) event.waitUntil(show(event.data.json()));
});

async function open(url) {
  const [page] = await openPages();
  if (!page) return self.clients.openWindow(url);
  // Navigate inside the page instead of reloading, so an unfinished email is not lost
  page.postMessage({ type: "open", url });
  return page.focus();
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(open(event.notification.data.url));
});
