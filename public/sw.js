// Registered as /sw.js?v=<build>, so every deployment installs a fresh worker with its own cache.
const CACHE_NAME = `campuspilot-${new URL(self.location.href).searchParams.get("v") ?? "dev"}`;
const FALLBACK_PAGE = "/dashboard";
const PAGES = [
  "/",
  "/dashboard",
  "/timetable",
  "/calendar",
  "/assignments",
  "/attendance",
  "/notes",
  "/pomodoro",
  "/exams",
  "/analytics",
  "/ai-planner",
  "/settings",
  "/auth/login",
  "/auth/signup"
];
const FILES = ["/manifest.webmanifest", "/icons/icon-192.svg", "/icons/icon-512.svg"];

// The pages are static shells around local data, so caching each one together with
// the scripts, styles and fonts it refers to is enough to open any of them offline.
async function precache() {
  const cache = await caches.open(CACHE_NAME);
  await cache.addAll(FILES);

  const assets = new Set();
  await Promise.all(
    PAGES.map(async (page) => {
      const response = await fetch(page, { cache: "no-cache" });
      if (!response.ok) throw new Error(`${page} answered ${response.status}`);
      const html = await response.clone().text();
      for (const [path] of html.matchAll(/\/_next\/static\/[\w\-./~%]+\.(?:js|css|woff2)/g)) assets.add(path);
      await cache.put(page, response);
    })
  );
  await cache.addAll(assets);
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(precache());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

async function fetchAndStore(request, key = request) {
  const response = await fetch(request);
  if (response.ok && !response.redirected) {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(key, response.clone());
  }
  return response;
}

async function pageFromNetwork(request, pathname) {
  try {
    return await fetchAndStore(request, pathname);
  } catch (error) {
    const cached = (await caches.match(pathname)) ?? (await caches.match(FALLBACK_PAGE));
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Never store API answers, sign-in traffic, or the router's own data requests.
  // When the last kind fails offline, the router falls back to a normal page load.
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || request.headers.has("RSC")) return;

  if (request.mode === "navigate") {
    event.respondWith(pageFromNetwork(request, url.pathname));
    return;
  }

  // Everything else the app loads is either content-hashed or listed in FILES.
  if (url.pathname.startsWith("/_next/static/") || FILES.includes(url.pathname)) {
    event.respondWith(caches.match(request).then((cached) => cached ?? fetchAndStore(request)));
  }
});
