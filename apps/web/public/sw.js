// BotFolio service worker: web push only (#94). No fetch handler and no cache, so it never serves a stale page.

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    // not JSON: show the default text
  }
  const title = typeof data.title === "string" ? data.title : "BotFolio";
  const body = typeof data.body === "string" ? data.body : "Your bot has something for you.";
  // Same-origin paths only: a payload can't send the tap anywhere else.
  const url = typeof data.url === "string" && data.url.startsWith("/") && !data.url.startsWith("//") ? data.url : "/me";
  event.waitUntil(self.registration.showNotification(title, { body, icon: "/icon.svg", data: { url } }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/me", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => w.url === url);
      return open ? open.focus() : self.clients.openWindow(url);
    }),
  );
});
