// 바다낚시 지도 – 오프라인·설치·푸시 알림용 서비스워커
const C = "bada-v4";
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./data.js", "./bg.svg"];
self.addEventListener("install", e => { e.waitUntil(caches.open(C).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C && k !== "bada-meta" && k !== "bada-data").map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// 시트·날씨 자료: 네트워크 우선, 끊기면 마지막 자료
self.addEventListener("fetch", e => {
  const r = e.request; if (r.method !== "GET") return;
  const h = new URL(r.url).hostname;
  if (h !== "docs.google.com" && !h.endsWith("open-meteo.com")) return;
  e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open("bada-data").then(c => c.put(r, cp)); } return res; })
    .catch(() => caches.open("bada-data").then(c => c.match(r)).then(m => m || Response.error())));
});
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(C).then(c => c.put(r, cp)); } return res; })
    .catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || caches.match("./index.html"))));
});

// ===== 푸시 =====
async function meta() { try { const c = await caches.open("bada-meta"); const r = await c.match("/meta"); return r ? await r.json() : {}; } catch (e) { return {}; } }
async function saveMeta(m) { try { const c = await caches.open("bada-meta"); await c.put("/meta", new Response(JSON.stringify(m))); } catch (e) {} }
self.addEventListener("push", e => {
  e.waitUntil((async () => {
    const m = await meta(); const seen = m.seen || []; let pick = null;
    for (let t = 0; t < 3 && !pick; t++) {
      if (t) await new Promise(r => setTimeout(r, 2000));
      try { if (m.u) { const L = await (await fetch(m.u + "?a=noti&d=" + encodeURIComponent(m.d || "") + "&_=" + Date.now())).json(); pick = (L || []).find(x => !seen.includes(x.id)) || null; } } catch (x) {}
    }
    const n = pick || { id: "x" + Date.now(), title: "낚시각?", body: "새 소식이 있어요. 눌러서 확인해 보세요", url: "./" };
    m.seen = [n.id].concat(seen).slice(0, 80); await saveMeta(m);
    await self.registration.showNotification(n.title, { body: n.body, icon: "icon-192.png", badge: "icon-192.png", tag: n.id, data: { url: n.url || "./" } });
  })());
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "./", self.registration.scope).href;
  e.waitUntil((async () => {
    const cs = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of cs) { if (c.url.startsWith(self.registration.scope)) { try { await c.navigate(url); } catch (x) {} return c.focus(); } }
    return clients.openWindow(url);
  })());
});
