// Keeps the launcher's own files (page + icons) on the phone so the splash screen opens instantly.
// LineCheck itself always loads fresh from Google, so schedules are never out of date.
const CACHE = "linecheck-launcher-v5";
const FILES = ["./", "index.html", "firebase-config.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "favicon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Launcher files: try the network first (so updates show up), fall back to the saved copy.
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then(res => { if (!url.search) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return res; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(hit => hit || caches.match("index.html")))
  );
});

// Phone alerts. LineCheck sends data-only messages through Firebase; this shows them,
// and tapping one opens LineCheck on the right screen.
self.addEventListener("push", e => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch (err) { p = { data: { title: "LineCheck", body: e.data ? e.data.text() : "" } }; }
  const d = p.data || p.notification || p;
  const title = d.title || "LineCheck";
  e.waitUntil(Promise.all([
    self.registration.showNotification(title, {
      body: d.body || "", icon: d.icon || "icon-192.png", badge: "icon-192.png", tag: d.tag || undefined, renotify: !!d.tag,
      data: { link: d.link || self.registration.scope },
    }),
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => list.forEach(c => c.postMessage({ lc: "push-arrived", title, body: d.body || "" }))),
  ]));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const link = (e.notification.data && e.notification.data.link) || self.registration.scope;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    const open = list.find(c => c.url.startsWith(self.registration.scope));
    if (open) return open.navigate(link).then(c => (c || open).focus()).catch(() => open.focus());
    return self.clients.openWindow(link);
  }));
});
