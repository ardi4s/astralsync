// Browser check for the browser chips (History, Open tabs, Library, Search) and the
// sheet glass, at 390px. It pairs two fake browsers through the API and fills their
// history, tabs and bookmarks, so run it against a throwaway vault, not your own.
//
//   ASTRALSYNC_URL=http://localhost:8187 ASTRALSYNC_OWNER_EMAIL=... \
//   ASTRALSYNC_OWNER_PASSWORD=... node scripts/e2e-browser-chips.mjs
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const base = process.env.ASTRALSYNC_URL ?? "http://localhost:8080";
const email = process.env.ASTRALSYNC_OWNER_EMAIL;
const password = process.env.ASTRALSYNC_OWNER_PASSWORD;
if (!email || !password) throw new Error("Set ASTRALSYNC_OWNER_EMAIL and ASTRALSYNC_OWNER_PASSWORD.");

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

async function json(url, init = {}) {
  const response = await fetch(base + url, init);
  const text = await response.text();
  if (!response.ok) throw new Error(`${init.method ?? "GET"} ${url} ${response.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

// --- Seed: an owner session, two paired browsers, and what each of them sent.
const login = await fetch(`${base}/api/auth/login`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email, password }),
});
const cookie = login.headers
  .getSetCookie()
  .map((c) => c.split(";")[0])
  .join("; ");
const { csrfToken } = await login.json();
const owner = { Cookie: cookie, "X-CSRF-Token": csrfToken, "Content-Type": "application/json" };

async function pair(name, browserName) {
  const { code } = await json("/api/devices/pairing-code", { method: "POST", headers: owner, body: "{}" });
  const result = await json("/api/devices/pair", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, name, browser: browserName, platform: "Windows" }),
  });
  return { headers: { Authorization: `Bearer ${result.apiKey}`, "Content-Type": "application/json" } };
}
const stamp = Date.now().toString(36);
const dia = await pair(`Dia ${stamp}`, "Dia");
const chrome = await pair(`Chrome ${stamp}`, "Chrome");

const word = `chipword${stamp}`;
for (const [device, label, n] of [
  [dia, "dia", 3],
  [chrome, "chrome", 2],
]) {
  await json("/api/sync/history", {
    method: "POST",
    headers: device.headers,
    body: JSON.stringify({
      events: Array.from({ length: n }, (_, i) => ({
        url: `https://${label}.example.com/${word}/${i}`,
        title: `${word} ${label} ${i}`,
        visitedAt: new Date().toISOString(),
      })),
    }),
  });
  await json("/api/sync/tabs", {
    method: "POST",
    headers: device.headers,
    body: JSON.stringify({
      complete: true,
      tabs: Array.from({ length: n }, (_, i) => ({
        url: `https://tabs-${label}.example.com/${word}/${i}`,
        title: `${word} tab ${label} ${i}`,
        active: i === 0,
      })),
    }),
  });
  await json("/api/sync/ops", {
    method: "POST",
    headers: device.headers,
    body: JSON.stringify({
      ops: [
        {
          clientOpId: `b-${label}-${stamp}`,
          type: "createBookmark",
          url: `https://saved-${label}.example.com/${word}`,
          title: `${word} saved by ${label}`,
        },
      ],
    }),
  });
}
await json("/api/bookmarks", {
  method: "POST",
  headers: owner,
  body: JSON.stringify({ url: `https://dashboard.example.com/${word}`, title: `${word} from the dashboard` }),
});

// --- Browser.
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
});
await context.addInitScript(() => localStorage.setItem("as:bookmark-layout", "list"));
const page = await context.newPage();
const errors = [];
await page.goto(`${base}/login`);
await page.getByLabel("Email").fill(email);
await page.getByLabel("Password", { exact: true }).fill(password);
await page.getByRole("button", { name: /sign in/i }).click();
await page.waitForURL((url) => !url.pathname.startsWith("/login"));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

const chips = () => page.getByRole("list", { name: "Browser" });
const chipNames = async () => (await chips().getByRole("button").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());
const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const pageText = () => page.locator("#root").innerText();
// The URL changes a moment before the list re-renders, so a check waits for the state it asserts
// instead of reading the page right after a click. A timeout is not an error here: the check that
// follows reports it.
const settled = (condition, arg) => page.waitForFunction(condition, arg, { timeout: 5000 }).catch(() => {});
const chip = (name) => page.getByRole("button", { name: new RegExp(name) });

// History
await page.goto(`${base}/history`);
await chips().waitFor();
let names = await chipNames();
check("History: All browsers, then one chip per browser", names[0].startsWith("All browsers") && names.length >= 3, JSON.stringify(names));
check(
  "History: the chips carry the visit counts",
  names.some((n) => n.includes(`Dia ${stamp}`) && n.endsWith("3")) && names.some((n) => n.includes(`Chrome ${stamp}`) && n.endsWith("2")),
  JSON.stringify(names),
);
await chip(`Chrome ${stamp}`).click();
await page.waitForURL(/device=/);
await settled((w) => document.body.innerText.includes(`${w} chrome 0`) && !document.body.innerText.includes(`${w} dia 0`), word);
let text = await pageText();
check("History: choosing a browser shows only its visits", text.includes(`${word} chrome 0`) && !text.includes(`${word} dia 0`));
check("History: the chosen chip is pressed", (await chip(`Chrome ${stamp}`).getAttribute("aria-pressed")) === "true");
check("History: no horizontal overflow at 390px", await noOverflow());
await chip("All browsers").click();
await page.getByText(`${word} dia 0`).waitFor();
text = await pageText();
check("History: All browsers brings everything back", text.includes(`${word} dia 0`) && text.includes(`${word} chrome 0`));

// Tabs
await page.goto(`${base}/tabs`);
await chips().waitFor();
await chip(`Dia ${stamp}`).click();
await page.waitForURL(/device=/);
await settled((w) => document.body.innerText.includes(`${w} tab dia 0`) && !document.body.innerText.includes(`${w} tab chrome 0`), word);
text = await pageText();
check("Open tabs: choosing a browser shows only its tabs", text.includes(`${word} tab dia 0`) && !text.includes(`${word} tab chrome 0`));

// Library: a browser opens a flat list of what it saved
await page.goto(`${base}/bookmarks`);
await chips().waitFor();
names = await chipNames();
check(
  "Library: chips for both browsers and the Vault",
  names.some((n) => n.startsWith("Vault")) && names.some((n) => n.includes(`Dia ${stamp}`)) && names.some((n) => n.includes(`Chrome ${stamp}`)),
  JSON.stringify(names),
);
await chip(`Dia ${stamp}`).click();
await page.waitForURL(/device=/);
await page.getByText(`${word} saved by dia`).waitFor();
text = await pageText();
check(
  "Library: a browser chip lists what that browser saved",
  !text.includes(`${word} saved by chrome`) && !text.includes("from the dashboard"),
);
await chip("^Vault").click();
await page.getByText(`${word} from the dashboard`).waitFor();
text = await pageText();
check("Library: the Vault chip lists what no browser saved", !text.includes(`${word} saved by dia`));
await chip("All browsers").click();
await page.waitForFunction(() => !location.search.includes("device="));
await settled(() => /Stash/.test(document.body.innerText));
check("Library: All browsers goes back to the folder list", /Stash/.test(await pageText()));

// Search
await page.goto(`${base}/search?q=${word}`);
await chips().waitFor();
await page.getByText(`${word} saved by dia`).waitFor();
names = await chipNames();
check("Search: a chip per browser, with its result count", names.some((n) => n.includes(`Dia ${stamp}`) && /\d$/.test(n)), JSON.stringify(names));
await chip(`Chrome ${stamp}`).click();
await page.waitForURL(/device=/);
await page.waitForFunction((w) => !document.body.innerText.includes(`${w} dia 0`), word);
text = await pageText();
check(
  "Search: a browser chip narrows bookmarks, history and tabs",
  text.includes(`${word} chrome 0`) && text.includes(`${word} saved by chrome`) && !text.includes(`${word} saved by dia`),
);
check("Search: the scope chips are still there", (await page.getByRole("list", { name: "Search in" }).count()) === 1);
await page.goto(`${base}/search`);
await chips().waitFor();
check("Search: the chips show before you type", (await chipNames()).some((n) => n.includes(`Dia ${stamp}`)));

// Sheet glass: the sheet is the same clear glass as the tab bar
await page.goto(`${base}/bookmarks?all=1`);
await page.getByRole("button", { name: /^Actions for/ }).first().click();
await page.getByRole("dialog").waitFor();
const glass = await page.evaluate(() => {
  const read = (el) => {
    const s = getComputedStyle(el);
    return { bg: s.backgroundColor, filter: s.backdropFilter || s.webkitBackdropFilter, border: s.borderTopColor };
  };
  const tab = document.querySelector("[data-glass=capsule]");
  return { sheet: read(document.querySelector("[role=dialog]")), tab: tab ? read(tab) : null };
});
check(
  "Sheet: the same fill, blur and edge as the tab bar",
  Boolean(glass.tab) && glass.sheet.bg === glass.tab.bg && glass.sheet.filter.includes("blur(4px)") && glass.sheet.border === glass.tab.border,
  JSON.stringify(glass),
);
await page.keyboard.press("Escape");

check("no console errors", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
