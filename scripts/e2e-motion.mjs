// Browser check for the motion system: route enter, row stagger, list exit/enter/glide, dialog entrance,
// card hover lift, theme cross-fade, scroll reveal, reduced motion, and the frame cost of scrolling a long
// History under CPU throttling. Run it on a throwaway vault with at least ~100 history rows and some bookmarks:
//   ASTRALSYNC_URL=... ASTRALSYNC_OWNER_EMAIL=... ASTRALSYNC_OWNER_PASSWORD=... node scripts/e2e-motion.mjs
// Set MOTION_FRAME_BUDGET_MS (default 50) and MOTION_THROTTLE (default 4) to change the perf check, and
// MOTION_BASELINE_URL to compare the frame cost with the build before a change (same vault, other port).
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const base = process.env.ASTRALSYNC_URL ?? "http://localhost:8080";
const email = process.env.ASTRALSYNC_OWNER_EMAIL;
const password = process.env.ASTRALSYNC_OWNER_PASSWORD;
if (!email || !password) throw new Error("Set ASTRALSYNC_OWNER_EMAIL and ASTRALSYNC_OWNER_PASSWORD.");
const throttle = Number(process.env.MOTION_THROTTLE ?? 4);
const budget = Number(process.env.MOTION_FRAME_BUDGET_MS ?? 50);
// Before the StatusButton fix the desktop History table spent ~57 ms a frame here; after it, ~0.1 ms.
const styleBudget = Number(process.env.MOTION_STYLE_BUDGET_MS ?? 4);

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
const consoleErrors = [];

async function open(options) {
  return openAt(base, options);
}

async function openAt(url, options) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await page.goto(`${url}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  return { context, page };
}

/** Samples `read()` in the page every frame for `ms` and returns the samples. */
const sample = (page, source, ms) =>
  page.evaluate(
    ([source, ms]) =>
      new Promise((resolve) => {
        const read = new Function(`return (${source})()`);
        const out = [];
        const end = performance.now() + ms;
        const tick = () => {
          out.push(read());
          if (performance.now() < end) requestAnimationFrame(tick);
          else resolve(out);
        };
        tick();
      }),
    [source, ms],
  );

try {
  // ---------- Web, 1280px ----------
  {
    const { context, page } = await open({ viewport: { width: 1280, height: 800 }, reducedMotion: "no-preference" });
    await page.goto(`${base}/history`);
    await page.waitForSelector("tbody tr[data-flip]");

    // Route change: the page container animates, and it keeps no transform afterwards.
    const route = sample(page, `() => document.getElementById("main").getAnimations().length`, 500);
    await page.getByRole("link", { name: "Bookmarks" }).first().click();
    const counts = await route;
    check("web route change animates the page container", Math.max(...counts) > 0, JSON.stringify(counts.slice(0, 5)));
    await page.waitForTimeout(400);
    check("page container is left without inline transform", (await page.evaluate(() => document.getElementById("main").style.transform)) === "");

    // First rows: staggered, bounded.
    await page.goto(`${base}/bookmarks`);
    await page.waitForSelector("tbody tr[data-flip]");
    const rowsAnimating = await sample(page, `() => document.querySelectorAll("tbody tr").length && document.getElementById("main").getAnimations({subtree:true}).length`, 300);
    check("rows appear with an entrance", Math.max(...rowsAnimating) > 1);
    check("the entrance is bounded (long lists do not start hundreds of animations)", Math.max(...rowsAnimating) < 60, String(Math.max(...rowsAnimating)));
    await page.waitForTimeout(900);

    // Filtering: the rows that leave fade out as inert copies, the rest glide.
    const filtering = sample(
      page,
      `() => ({ ghosts: document.querySelectorAll("[data-list-exit] > *").length, gliding: document.querySelectorAll("tbody tr").length && [...document.querySelectorAll("tbody tr")].filter((tr) => tr.getAnimations().length).length })`,
      350,
    );
    const search = page.getByRole("searchbox").first();
    // Search for the second row's title: a filter that keeps some rows and drops most, in any vault.
    const term = (await page.locator("tbody tr[data-flip] a").nth(1).innerText()).trim().slice(0, 40);
    await search.fill(term);
    const states = await filtering;
    check("rows that leave fade out in place", Math.max(...states.map((s) => s.ghosts)) > 0, JSON.stringify(states.slice(0, 3)));
    check("rows that stay glide or rise into place", Math.max(...states.map((s) => s.gliding)) > 0);
    await page.waitForTimeout(500);
    check("leaving copies are removed afterwards", (await page.locator("[data-list-exit]").count()) === 0);
    // Nothing waits on an animation: clear the search and click the first row's link straight away.
    await search.fill("");
    const clickable = await page.locator("tbody tr[data-flip] a").first().evaluate((link) => {
      const box = link.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + 4, box.top + box.height / 2);
      return Boolean(hit && (hit === link || link.contains(hit)));
    });
    check("a row is clickable while the list animates", clickable);
    await page.waitForTimeout(500);

    // Card hover lift.
    await page.getByRole("button", { name: "Card view" }).click();
    await page.waitForSelector("article");
    await page.waitForTimeout(700);
    const card = page.locator("article").first();
    await card.hover();
    await page.waitForTimeout(350);
    const hovered = await card.evaluate((element) => ({ transform: getComputedStyle(element).transform, shadow: getComputedStyle(element).boxShadow }));
    check("a hovered card lifts", hovered.transform !== "none", hovered.transform);
    check("a hovered card gets a shadow", hovered.shadow !== "none", hovered.shadow);
    await page.mouse.move(5, 5);

    // Dialog entrance.
    const dialog = sample(page, `() => { const d = document.querySelector('[role="dialog"]'); return d ? Number(getComputedStyle(d).opacity) : null; }`, 450);
    await page.getByRole("button", { name: "Add bookmark" }).first().click();
    const opacities = (await dialog).filter((value) => value !== null);
    check("dialog fades in", opacities.length > 0 && Math.min(...opacities) < 0.95 && opacities.at(-1) > 0.99, JSON.stringify(opacities.slice(0, 4)));
    check("dialog focus is inside it", await page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null));
    await page.keyboard.press("Escape");
    await page.waitForSelector('[role="dialog"]', { state: "detached" });

    // Theme switch cross-fade.
    await page.goto(`${base}/settings`);
    const theme = sample(page, `() => ({ fade: document.documentElement.hasAttribute("data-theme-switch"), transitions: document.getAnimations().filter((a) => String(a.effect?.pseudoElement ?? "").startsWith("::view-transition")).length })`, 800);
    await page.getByRole("radio", { name: "Dark" }).click();
    const frames = await theme;
    const webPill = page.locator('[role="radiogroup"][aria-label="Theme"] > span');
    check("web theme choice is one control with a sliding highlight", (await webPill.count()) === 1);
    check("theme switch cross-fades colours", frames.some((f) => f.fade) && Math.max(...frames.map((f) => f.transitions)) > 0, JSON.stringify(frames.slice(0, 3)));
    check("the theme actually changed", (await page.evaluate(() => document.documentElement.dataset.theme)) === "dark");
    check("the cross-fade switches itself off", frames.at(-1).fade === false);
    await page.getByRole("radio", { name: "Light" }).click();
    await page.waitForTimeout(500);

    // Scroll reveal: a section heading below the fold waits, then rises when scrolled to.
    await page.setViewportSize({ width: 1280, height: 420 });
    await page.goto(`${base}/history`);
    await page.waitForSelector("tbody tr[data-flip]");
    await page.waitForTimeout(300);
    const hidden = await page.evaluate(() => [...document.querySelectorAll("[data-reveal]")].filter((el) => el.style.opacity === "0").length);
    check("headings below the fold wait to be revealed", hidden > 0, String(hidden));
    // Scroll down step by step, as a reader would, so each heading crosses the viewport.
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          let y = 0;
          const step = () => {
            y += 300;
            window.scrollTo(0, y);
            if (y < document.documentElement.scrollHeight) setTimeout(step, 30);
            else resolve();
          };
          step();
        }),
    );
    await page.waitForTimeout(700);
    console.log("     reveal:", hidden, "hidden at first,", await page.evaluate(() => [...document.querySelectorAll("[data-reveal]")].filter((el) => el.style.opacity === "0").length), "after scrolling");
    check("they are visible once scrolled to", (await page.evaluate(() => [...document.querySelectorAll("[data-reveal]")].filter((el) => el.style.opacity === "0").length)) < hidden);
    await context.close();
  }

  // ---------- Reduced motion ----------
  {
    const { context, page } = await open({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
    await page.goto(`${base}/bookmarks`);
    await page.waitForSelector("tbody tr[data-flip]");
    const animations = await sample(page, `() => document.getElementById("main").getAnimations({subtree:true}).filter((a) => !["CSSAnimation", "CSSTransition"].includes(a.constructor.name)).length`, 300);
    check("reduced motion: no entrance animations", Math.max(...animations) === 0, JSON.stringify(animations.slice(0, 5)));
    await page.goto(`${base}/settings`);
    await page.getByRole("radio", { name: "Dark" }).click();
    check("reduced motion: no theme cross-fade", !(await page.evaluate(() => document.documentElement.hasAttribute("data-theme-switch"))));
    await page.getByRole("radio", { name: "Light" }).click();
    await context.close();
  }

  // ---------- Phone, 390px ----------
  {
    const { context, page } = await open({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
      reducedMotion: "no-preference",
    });
    await page.goto(`${base}/history`);
    await page.waitForSelector("[data-flip]");
    const entrance = await sample(page, `() => [...document.querySelectorAll("#main [data-appear]")].filter((el) => el.getAnimations().some((a) => a.playState === "running") || (el.style.opacity !== "" && Number(el.style.opacity) < 0.95)).length`, 600);
    check("phone: rows keep their staggered entrance", Math.max(...entrance) > 0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    check("phone: no horizontal overflow", !overflow);

    // Browser chips: the yellow highlight is one pill that slides; the rows reveal again one by one.
    // `motion` drives the pill and rows from JS, so the checks sample inline styles over time.
    // The sampling starts when the chosen chip is marked, because History re-renders every row first.
    const sampleAfterPress = (buttonIndex, readSource, ms) =>
      page.evaluate(
        ([buttonIndex, readSource, ms]) =>
          new Promise((resolve) => {
            const read = new Function(`return (${readSource})()`);
            const button = document.querySelectorAll('[aria-label="Browser"] button')[buttonIndex];
            const out = [];
            const start = () => {
              const end = performance.now() + ms;
              const tick = () => {
                out.push(read());
                if (performance.now() < end) requestAnimationFrame(tick);
                else resolve(out);
              };
              tick();
            };
            const observer = new MutationObserver(() => {
              if (button.getAttribute("aria-pressed") !== "true") return;
              observer.disconnect();
              start();
            });
            observer.observe(button, { attributes: true });
            button.click();
          }),
        [buttonIndex, readSource, ms],
      );
    const chipRow = page.getByRole("list", { name: "Browser" });
    const chipButtons = chipRow.getByRole("button");
    if ((await chipButtons.count()) > 1) {
      await page.waitForTimeout(800);
      const frames = await sampleAfterPress(
        1,
        `() => ({
          pill: document.querySelector('[aria-label="Browser"] li[aria-hidden="true"] > span').getBoundingClientRect().left,
          hidden: [...document.querySelectorAll("#main [data-flip]")].filter((el) => el.getAnimations().some((a) => a.playState === "running") || (el.style.opacity !== "" && Number(el.style.opacity) < 0.95)).length,
          exits: document.querySelectorAll("[data-list-exit]").length,
        })`,
        700,
      );
      const target = await chipButtons.nth(1).evaluate((el) => el.getBoundingClientRect().left);
      const positions = [...new Set(frames.map((f) => Math.round(f.pill)))];
      check("phone chips: the highlight slides (passes through in-between positions)", positions.length > 3 && Math.abs(frames.at(-1).pill - target) < 3, `${positions.length} positions, end ${frames.at(-1).pill} target ${target}`);
      check("phone chips: the rows reveal one by one", Math.max(...frames.map((f) => f.hidden)) > 2, JSON.stringify(frames.slice(0, 4)));
      check("phone chips: a chip change reveals instead of fading copies out", frames.every((f) => f.exits === 0));
      check("phone chips: the chosen chip shows the pill through", (await chipButtons.nth(1).evaluate((el) => getComputedStyle(el).backgroundColor)) === "rgba(0, 0, 0, 0)");
      await chipButtons.first().click();
      await page.waitForTimeout(900);
    } else {
      console.log("     (one browser in this vault: chip checks skipped)");
    }

    // Tab switch: the new page's rows reveal one by one inside the tab bar's cross-fade.
    const tabWatch = sample(
      page,
      `() => [...document.querySelectorAll("#main [data-appear]")].filter((el) => el.getAnimations().some((a) => a.playState === "running") || (el.style.opacity !== "" && Number(el.style.opacity) < 0.95)).length`,
      900,
    );
    await page.locator("[data-tabbar]").getByRole("link", { name: /tabs/i }).first().click();
    const tabFrames = await tabWatch;
    check("phone tab switch: rows reveal one by one", Math.max(...tabFrames) > 1, JSON.stringify(tabFrames.filter((_, i) => i % 5 === 0)));

    // Segmented controls (theme, history retention) slide on the phone too.
    await page.goto(`${base}/settings`);
    const theme = page.getByRole("radiogroup", { name: "Theme" });
    await theme.waitFor();
    await page.waitForTimeout(600);
    const segWatch = sample(page, `() => Math.round(document.querySelector('[role="radiogroup"][aria-label="Theme"] > span').getBoundingClientRect().left)`, 500);
    await theme.getByRole("radio", { name: "Dark" }).click();
    check("phone theme choice: the highlight slides", new Set(await segWatch).size > 3);
    await page.waitForTimeout(400);
    await theme.getByRole("radio", { name: "System" }).click();
    await page.waitForTimeout(400);
    await context.close();
  }

  // ---------- Frame cost: scroll long lists under CPU throttling ----------
  // Measures frames and style-recalc time while History scrolls, at 1280px (table) and 390px (rows).
  // With MOTION_BASELINE_URL (the same vault served by the build before the change) the check is
  // relative: no more than 10% slower than the baseline. Without it, the numbers are printed and the
  // check is the absolute frame budget.
  const baselineUrl = process.env.MOTION_BASELINE_URL;
  async function scrollCost(url, viewport) {
    const { context, page } = await openAt(url, viewport);
    await page.goto(`${url}/history`);
    const rowSelector = '[aria-label^="History,"] > *, tbody tr';
    await page.waitForSelector(rowSelector);
    await page.waitForTimeout(1200);
    const rows = await page.locator(rowSelector).count();
    const client = await context.newCDPSession(page);
    await client.send("Performance.enable");
    await client.send("Emulation.setCPUThrottlingRate", { rate: throttle });
    const metric = async () => Object.fromEntries((await client.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
    const m0 = await metric();
    const deltas = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const out = [];
          let last = performance.now();
          let y = 0;
          const end = last + 3000;
          const tick = (now) => {
            out.push(now - last);
            last = now;
            y += 40;
            window.scrollTo(0, y);
            if (now < end) requestAnimationFrame(tick);
            else resolve(out.slice(2));
          };
          requestAnimationFrame(tick);
        }),
    );
    const m1 = await metric();
    await client.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    await context.close();
    const sorted = [...deltas].sort((a, b) => a - b);
    return {
      rows,
      frames: deltas.length,
      median: sorted[Math.floor(sorted.length / 2)],
      p95: sorted[Math.floor(sorted.length * 0.95)],
      slow: deltas.filter((delta) => delta > budget).length,
      stylePerFrame: ((m1.RecalcStyleDuration - m0.RecalcStyleDuration) * 1000) / Math.max(1, deltas.length),
    };
  }
  const describe = (label, r) =>
    console.log(`     ${label}: ${r.rows} rows, ${throttle}x CPU, ${r.frames} frames, median ${r.median.toFixed(1)} ms, p95 ${r.p95.toFixed(1)} ms, style ${r.stylePerFrame.toFixed(1)} ms/frame, over ${budget} ms: ${r.slow}`);
  for (const [name, viewport] of [
    ["1280px", { viewport: { width: 1280, height: 800 } }],
    ["390px", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }],
  ]) {
    const after = await scrollCost(base, viewport);
    describe(`${name} this build`, after);
    if (baselineUrl) {
      const before = await scrollCost(baselineUrl, viewport);
      describe(`${name} baseline`, before);
      check(
        `${name}: scrolling History costs no more than the baseline (frames and style time within 10%)`,
        after.frames >= before.frames * 0.9 && after.stylePerFrame <= before.stylePerFrame * 1.1 + 1,
      );
    } else {
      // Style recalc is what the app controls; the remaining slow frames on a machine without a GPU are paint.
      check(`${name}: scrolling History recalculates at most ${styleBudget} ms of style a frame`, after.stylePerFrame <= styleBudget, after.stylePerFrame.toFixed(1));
      check(`${name}: at most 10% of frames over ${budget} ms under ${throttle}x CPU`, after.slow <= Math.ceil(after.frames * 0.1), `${after.slow} of ${after.frames}`);
    }
  }

  const unexpected = consoleErrors.filter((text) => !/favicon|Failed to load resource/i.test(text));
  check("no console errors", unexpected.length === 0, unexpected.slice(0, 3).join(" | "));
} finally {
  await browser.close();
}

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
