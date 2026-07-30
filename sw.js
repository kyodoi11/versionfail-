'use strict';

const BUILD_ID = "f1305a8bfff2ab8b";
const APP_SHELL_URL = "/index.html";
const PRECACHE_URLS = [
  "/299.e225134c42a06160.js",
  "/android-chrome-192x192.png",
  "/android-chrome-512x512.png",
  "/apple-touch-icon.png",
  "/assets/css/bootstrap-with-vars.css",
  "/assets/css/custom-styles/base.css",
  "/assets/css/custom-styles/layout.css",
  "/assets/css/custom-styles/module.css",
  "/assets/css/custom-styles/util.css",
  "/assets/css/skeletons.css",
  "/assets/css/thickstrap.css",
  "/assets/images/bg.avif",
  "/assets/logos/angular-logo.png",
  "/assets/logos/angular-shadow-logo.png",
  "/assets/logos/brand-violet.png",
  "/assets/logos/brand.png",
  "/assets/logos/ng-bootstrap-logo.png",
  "/assets/logos/ng-bootstrap-shadow-logo.png",
  "/bootstrap-icons.70a9dee9e5ab72aa.woff",
  "/bootstrap-icons.bfa90bda92a84a6a.woff2",
  "/favicon-16x16.png",
  "/favicon-32x32.png",
  "/favicon.ico",
  "/index.html",
  "/main.fc5bde23ef098407.js",
  "/manifest.webmanifest",
  "/polyfills.c891cb492ff3f4a9.js",
  "/runtime.118b04e6c154452f.js",
  "/scripts.024f6df6a826190c.js",
  "/styles.4c64bf6b8417529a.css"
];
const CACHE_PREFIX = 'project-blue-logic-';
const APP_CACHE = `${CACHE_PREFIX}app-${BUILD_ID}`;
const RUNTIME_CACHE = `${CACHE_PREFIX}runtime-${BUILD_ID}`;
const CURRENT_CACHES = new Set([APP_CACHE, RUNTIME_CACHE]);
const RUNTIME_DESTINATIONS = new Set(['font', 'image', 'script', 'style']);
const RUNTIME_LIMIT = 80;

async function trimCache(cacheName, maximumEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  const excess = keys.length - maximumEntries;
  if (excess <= 0) return;
  await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names
          .filter((name) => name.startsWith(CACHE_PREFIX) && !CURRENT_CACHES.has(name))
          .map((name) => caches.delete(name))
      ))
      .then(() => self.clients.claim())
      // Existing mobile tabs can otherwise keep an obsolete build alive for
      // days. Reload each open app window once after the new cache is ready.
      .then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
      .then((clients) => Promise.all(clients.map((client) => {
        if (!('navigate' in client)) return undefined;
        return client.navigate(client.url);
      })))
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    void self.skipWaiting();
    return;
  }

  if (event.data?.type === 'GET_VERSION' && event.source) {
    event.source.postMessage({ type: 'VERSION', buildId: BUILD_ID });
  }
});

async function networkNavigation(request) {
  try {
    return await fetch(request);
  } catch {
    const shell = await caches.match(APP_SHELL_URL);
    return shell || Response.error();
  }
}

async function staticRequest(request) {
  const cached = await caches.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (
      response.ok
      && response.type === 'basic'
      && RUNTIME_DESTINATIONS.has(request.destination)
    ) {
      const cache = await caches.open(RUNTIME_CACHE);
      await cache.put(request, response.clone());
      void trimCache(RUNTIME_CACHE, RUNTIME_LIMIT);
    }
    return response;
  } catch {
    return Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js') || url.pathname.endsWith('/version.json')) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkNavigation(request));
    return;
  }

  event.respondWith(staticRequest(request));
});
