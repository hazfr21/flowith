"use strict";

// Return to Flowith when a system notification is tapped.
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async () => {
    const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const app = pages.find(page => {
      const url = new URL(page.url);
      return new URL(url.pathname, url.origin).href === self.registration.scope ||
        url.href.split(/[?#]/)[0] === self.registration.scope + "index.html";
    });
    if (app) await app.focus();
    else await self.clients.openWindow(self.registration.scope);
  })());
});
