// Browser check for the service worker (offline fallback, no API caching).
// Read-only: no sign-in, no vault data touched. Needs ASTRALSYNC_URL.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const base = process.env.ASTRALSYNC_URL ?? "http://localhost:8080";
let passed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) {
    passed += 1;
    console.log(`ok   ${name}`);
  } else {
    failures.push(name);
    console.log(`FAIL ${name} ${detail}`);
  }
}

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined });
const context = await browser.newContext();
const page = await context.newPage();
await page.goto(`${base}/login`, { waitUntil: "load" });

const scope = await page.evaluate(async () => {
  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  return reg.scope;
});
check("service worker registered with scope /", scope === `${base}/`, scope);
await page.waitForFunction(() => navigator.serviceWorker.controller || true);
await page.reload({ waitUntil: "load" });
check("page is controlled after activation", await page.evaluate(() => !!navigator.serviceWorker.controller));

const ct = await page.evaluate(async () => {
  const r = await fetch("/sw.js", { cache: "no-store" });
  return [r.headers.get("content-type"), r.headers.get("cache-control")];
});
check("/sw.js is javascript and no-cache", /javascript/.test(ct[0] ?? "") && ct[1] === "no-cache", JSON.stringify(ct));

const manifest = await (await page.request.get(`${base}/manifest.webmanifest`)).json();
check(
  "manifest keeps GET /share-target",
  manifest.share_target?.action === "/share-target" && manifest.share_target?.method === "GET",
  JSON.stringify(manifest.share_target),
);

// Visit an authenticated route while online so the worker sees it.
await page.goto(`${base}/bookmarks`, { waitUntil: "load" });

await context.setOffline(true);
await page.goto(`${base}/login`, { waitUntil: "load" }).catch(() => {});
const apiOffline = await page.evaluate(async () => {
  try {
    await fetch("/api/auth/me");
    return "served";
  } catch {
    return "failed";
  }
});
check("/api/auth/me fails offline (not cached)", apiOffline === "failed", apiOffline);

// A route never visited online: only the offline path can answer it.
await page.goto(`${base}/never-visited-${Date.now()}`, { waitUntil: "load" }).catch(() => {});
const body = await page.content();
check("offline navigation shows the shell or offline.html", /AstralSync|Offline/.test(body));
await context.setOffline(false);

// Offline page itself is precached and answers when the shell is missing.
await page.goto(base + "/", { waitUntil: "load" });
const dump = await page.evaluate(async () => {
  const out = [];
  for (const name of await caches.keys()) {
    const cache = await caches.open(name);
    for (const req of await cache.keys()) out.push({ name, url: new URL(req.url).pathname });
  }
  return out;
});
check("caches hold entries", dump.length > 0, String(dump.length));
check("no /api/ or /v1/ entries cached", !dump.some((e) => /^\/(api|v1)\//.test(e.url)));
check("offline.html is precached", dump.some((e) => e.url === "/offline.html"));
const shellRoutes = dump.filter((e) => e.name.startsWith("astralsync-shell") && !e.url.startsWith("/assets/"));
console.log("shell cache paths:", shellRoutes.map((e) => e.url).join(", "));
check("no authenticated routes in cache", !shellRoutes.some((e) => /^\/(bookmarks|history|tabs|devices|settings)/.test(e.url)));

await browser.close();
console.log(`${passed} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
