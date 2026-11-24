/// <reference lib="webworker" />
import { cleanupOutdatedCaches, precacheAndRoute } from "workbox-precaching";
import { strategyFor } from "./sw/route";

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null } | string>;
};

// Runtime cache for the shell page and loose assets. Bump on rule changes.
const CACHE = "astralsync-shell-v7";

// Hashed bundles, fonts, icons and offline.html. index.html is not precached:
// navigations are network-first so a page is never pinned.
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(["/", "/manifest.webmanifest"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE && !key.startsWith("workbox-precache"))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const strategy = strategyFor(request, self.location.origin);

  if (strategy === "navigate") {
    event.respondWith(
      // Revalidate with the server: an HTTP-cached page would pin an old bundle.
      fetch(request.url, { cache: "no-cache", credentials: "same-origin" })
        .then((response) => {
          // Every route serves the same shell; keep one copy under "/" so no
          // per-route (authenticated) page entries pile up in the cache.
          if (response.ok && new URL(request.url).pathname === "/") {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put("/", copy)).catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          return (
            (await caches.match("/")) ??
            (await caches.match("/offline.html")) ??
            Response.error()
          );
        }),
    );
    return;
  }

  if (strategy === "static") {
    event.respondWith(
      caches.match(request).then((cached) => {
        const network = fetch(request)
          .then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
            }
            return response;
          })
          .catch(() => cached ?? Response.error());
        return cached ?? network;
      }),
    );
  }
});
