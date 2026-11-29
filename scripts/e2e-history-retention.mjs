// How long history is kept, in real Chromium at 390px and 1280px: the Settings choice, the question
// before older visits are deleted, Cancel, confirm, ingest refusing visits older than the choice, and
// the History page saying how long visits are kept. Writes to the vault (and puts the choice back to
// 30 days): run it on a throwaway server and database.
//   ASTRALSYNC_URL=http://localhost:8099 ASTRALSYNC_OWNER_EMAIL=... ASTRALSYNC_OWNER_PASSWORD=... node scripts/e2e-history-retention.mjs
import { createRequire } from "node:module";
const require = createRequire(process.env.NODE_PATH ? `${process.env.NODE_PATH}/` : import.meta.url);
const { chromium } = require("playwright");
const base = process.env.ASTRALSYNC_URL ?? "http://localhost:8080";
const email = process.env.ASTRALSYNC_OWNER_EMAIL;
const password = process.env.ASTRALSYNC_OWNER_PASSWORD;
const shots = process.env.SHOTS_DIR;
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined });
let ok = 0, bad = 0; const check = (n, c, d = "") => { c ? ok++ : bad++; console.log(`${c ? "ok  " : "FAIL"} ${n}${c ? "" : " " + d}`); };
for (const [w, mobile] of [[390, true], [1280, false]]) {
  const tag = `${w}px`;
  const ctx = await browser.newContext({ viewport: { width: w, height: 844 }, isMobile: mobile, hasTouch: mobile, colorScheme: "dark" });
  const page = await ctx.newPage();
  await page.goto(`${base}/login`);
  await page.getByLabel("Email").fill(email); await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: /sign in/i }).click(); await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  const api = (method, path, body) => page.evaluate(async ([m, p, b]) => { const csrf = (await (await fetch("/api/auth/me")).json()).csrfToken; const r = await fetch(p, { method: m, headers: { "content-type": "application/json", "x-csrf-token": csrf }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, body: await r.json().catch(() => null) }; }, [method, path, body]);
  const total = async () => (await api("GET", "/api/history?limit=1")).body.total;

  // Device key to ingest old visits.
  const code = (await api("POST", "/api/devices/pairing-code", {})).body.code;
  const pair = await (await fetch(`${base}/api/devices/pair`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code, name: `Retention ${tag}`, browser: "Chrome", platform: "Linux" }) })).json();

  await page.goto(`${base}/settings`);
  await page.getByRole("radio", { name: "30 days" }).waitFor();
  const group = page.getByRole("radiogroup", { name: "Keep history for" });
  await page.waitForFunction(() => [...document.querySelectorAll('[role=radiogroup]')].find((g) => g.getAttribute("aria-label") === "Keep history for")?.querySelector("[aria-checked=true]")?.textContent === "30 days");
  check(`${tag}: Settings shows History with 30 days chosen`, true);
  check(`${tag}: four choices`, (await page.getByRole("radiogroup", { name: "Keep history for" }).getByRole("radio").allInnerTexts()).join() === "1 day,7 days,30 days,90 days");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  check(`${tag}: no horizontal overflow`, !overflow);

  // Lengthen to 90: no question, no deletion.
  await page.getByRole("radio", { name: "90 days" }).click();
  await page.getByText("History is kept for 90 days.").waitFor();
  check(`${tag}: 90 days applies at once`, (await page.getByRole("dialog").count()) === 0);

  // Old visits come in (now allowed), then shorten to 7 days.
  const mk = (days, i) => ({ url: `https://${tag}-old${i}.example/`, title: `Old ${days}d`, visitedAt: new Date(Date.now() - days * 864e5).toISOString() });
  const events = [2, 10, 45, 80].map((d, i) => mk(d, i));
  const r = await fetch(`${base}/api/sync/history`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${pair.apiKey}` }, body: JSON.stringify({ events }) });
  check(`${tag}: visits 2 to 80 days old are accepted under 90 days`, r.status === 200 && (await r.json()).accepted === 4);
  const before = await total();

  await page.getByRole("radio", { name: "7 days" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  const text = await dialog.innerText();
  check(`${tag}: shortening asks first, with the count`, /older than 7 days will be deleted: \d+ of \d+/.test(text) && /cannot be undone/.test(text), text);
  check(`${tag}: nothing deleted while asking`, (await total()) === before);
  if (shots) await page.screenshot({ path: `${shots}/retention-ask-${w}.png` });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await dialog.waitFor({ state: "detached" });
  check(`${tag}: Cancel keeps 90 days and every visit`, (await group.locator("[aria-checked=true]").innerText()) === "90 days" && (await total()) === before);

  await page.getByRole("radio", { name: "7 days" }).click();
  await dialog.waitFor();
  await dialog.getByRole("button", { name: "Delete and keep" }).click();
  await page.getByText(/History is kept for 7 days\. Deleted \d+ older/).waitFor();
  const after = await total();
  check(`${tag}: confirmed: older visits are gone, newer stay`, after < before && after >= 1, `${before} -> ${after}`);
  const left = await api("GET", "/api/history?limit=500");
  check(`${tag}: nothing older than 7 days is left`, left.body.events.every((e) => Date.now() - Date.parse(e.visitedAt) < 7 * 864e5 + 60000));
  if (shots) await page.screenshot({ path: `${shots}/retention-done-${w}.png` });

  // A visit older than the choice is refused on the way in.
  const refused = await fetch(`${base}/api/sync/history`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${pair.apiKey}` }, body: JSON.stringify({ events: [mk(20, 9)] }) });
  check(`${tag}: a 20-day-old visit is refused under 7 days`, refused.status === 400);

  await page.goto(`${base}/history`); await page.waitForLoadState("networkidle");
  await page.getByText("Visits are kept for 7 days.").waitFor();
  check(`${tag}: the History page says how long visits are kept`, true);
  if (shots) await page.screenshot({ path: `${shots}/history-${w}.png` });
  // Put it back for the next run.
  await api("PATCH", "/api/settings", { historyRetentionDays: 30, confirm: true });
  await ctx.close();
}
console.log(`\n${ok} passed, ${bad} failed`);
await browser.close(); process.exit(bad ? 1 : 0);
