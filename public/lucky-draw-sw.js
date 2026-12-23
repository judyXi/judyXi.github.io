/* 尾牙轉桌抽獎的離線備份。餐廳地下室沒訊號時，開過一次的頁面照樣能開、能重新整理。
   只管 /lucky-draw 這一頁和它用到的檔案，別的頁面一律不碰。名單不會經過這裡，它只存在瀏覽器的 localStorage。 */
const CACHE = "lucky-draw-v2";
const PAGE = "/lucky-draw";
const SOUNDS = ["music", "music-tense1", "music-tense2", "press", "tick", "tick-last", "end", "good", "bad", "special"].map((n) => `/sounds/lucky-draw/${n}.mp3`);
const PICTURES = ["asleep", "awake"].map((n) => `/images/lucky-draw/cat-${n}.webp`);
const isPage = (url) => url.pathname === PAGE || url.pathname === `${PAGE}/` || url.pathname === `${PAGE}.html`;
/* 檔名帶版本，內容不會變：存了就直接用 */
const isFixed = (url) => url.pathname.startsWith("/_next/static/");
/* 聲音和圖換了內容，檔名還是一樣：有網路就拿新的，拿不到才用存的 */
const isLoose = (url) => /^\/(sounds|images)\/lucky-draw\//.test(url.pathname);

/* 存頁面時，順便把頁面點名要用的程式、樣式、字型一起存 */
async function savePage(res) {
  const cache = await caches.open(CACHE);
  const html = await res.clone().text();
  const found = new Set(html.match(/\/_next\/static\/[^"'\\\s)<>]+/g) || []);
  await Promise.allSettled([...found].map(async (u) => {
    if (await cache.match(u)) return;
    const r = await fetch(u);
    if (!r.ok) return;
    await cache.put(u, r.clone());
    if (!u.includes(".css")) return;
    const css = await r.text();
    const fonts = [...new Set(css.match(/[^"'()\s]+\.woff2/g) || [])].map((f) => new URL(f, new URL(u, location.origin)).pathname);
    if (fonts.length <= 12) await Promise.allSettled(fonts.map(async (f) => { if (!(await cache.match(f))) { const x = await fetch(f); if (x.ok) await cache.put(f, x); } }));
  }));
  await cache.put(PAGE, res);
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const res = await fetch(PAGE, { cache: "no-cache" });
    if (res.ok) await savePage(res);
    const cache = await caches.open(CACHE);
    await Promise.allSettled([...SOUNDS, ...PICTURES].map((u) => cache.add(u)));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith("lucky-draw-") && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return;

  if (request.mode === "navigate" && isPage(url)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const saved = await cache.match(PAGE);
      const net = fetch(request);
      event.waitUntil(net.then((res) => (res.ok ? savePage(res.clone()) : undefined)).catch(() => {}));
      if (!saved) return net;
      /* 網路慢到三秒還沒回，就先拿存好的那份，台上等不起 */
      const slow = new Promise((done) => setTimeout(() => done(saved), 3000));
      return Promise.race([net.then((r) => (r.ok ? r : saved)).catch(() => saved), slow]);
    })());
    return;
  }
  if (isLoose(url)) {
    event.respondWith((async () => {
      const saved = await caches.match(request, { ignoreVary: true });
      const net = fetch(request, { cache: "no-cache" });
      const keep = net.then(async (res) => { if (res.status === 200) await (await caches.open(CACHE)).put(request, res.clone()); });
      event.waitUntil(keep.catch(() => {}));
      if (!saved) return net;
      const slow = new Promise((done) => setTimeout(() => done(saved), 2000));
      return Promise.race([net.then((r) => (r.ok ? r : saved)).catch(() => saved), slow]);
    })());
    return;
  }
  if (!isFixed(url)) return;
  event.respondWith((async () => {
    const hit = await caches.match(request, { ignoreVary: true });
    if (hit && !request.headers.has("range")) return hit;
    try {
      const res = await fetch(request);
      if (res.status === 200) { const copy = res.clone(); event.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy)).catch(() => {})); }
      return res;
    } catch (e) {
      if (hit) return hit;
      throw e;
    }
  })());
});
