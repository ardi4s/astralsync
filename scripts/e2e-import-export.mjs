// Import and export in a real browser, at 390px (phone) and 1280px (web).
// Writes to the vault: run it on a throwaway server and database.
//   ASTRALSYNC_URL=http://localhost:8099 ASTRALSYNC_OWNER_EMAIL=... ASTRALSYNC_OWNER_PASSWORD=... node scripts/e2e-import-export.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
const require = createRequire(process.env.NODE_PATH ? `${process.env.NODE_PATH}/` : import.meta.url);
const { chromium } = require("playwright");

const base = process.env.ASTRALSYNC_URL ?? "http://localhost:8080";
const email = process.env.ASTRALSYNC_OWNER_EMAIL;
const password = process.env.ASTRALSYNC_OWNER_PASSWORD;
const executablePath = process.env.PLAYWRIGHT_CHROMIUM || undefined;
const shots = process.env.SHOTS_DIR;
if (shots) mkdirSync(shots, { recursive: true });

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
}

const dir = join(tmpdir(), `astralsync-import-${process.pid}`);
mkdirSync(dir, { recursive: true });
function file(name, body) {
  const path = join(dir, name);
  writeFileSync(path, body);
  return path;
}

const browser = await chromium.launch({ executablePath });
for (const [width, mobile] of [[390, true], [1280, false]]) {
  const tag = `${width}px`;
  const mark = `ie${width}`; // keeps the two runs from importing the same addresses
  const html = file(
    `${mark}.html`,
    `<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><p>
<DT><H3>Reading ${mark}</H3><DL><p>
<DT><A HREF="https://${mark}.example/one" ADD_DATE="1600000000" TAGS="alpha,beta">One ${mark}</A>
<DD>a note
<DT><A HREF="https://${mark}.example/two">Two ${mark}</A>
</DL><p>
<DT><A HREF="javascript:alert(1)">Bad</A>
</DL><p>`,
  );
  const junk = file(`${mark}.txt`, "this is not a bookmark file");

  const context = await browser.newContext({ viewport: { width, height: 844 }, isMobile: mobile, hasTouch: mobile, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));

  await page.goto(`${base}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  errors.length = 0;

  const overflow = async (what) => {
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
    check(`${tag} ${what}: no horizontal overflow (${scrollWidth} <= ${innerWidth})`, scrollWidth <= innerWidth);
  };
  const shot = async (name) => shots && (await page.screenshot({ path: join(shots, `${tag}-${name}.png`) }));

  // On the phone Import is its own screen, reached from the Settings list.
  if (mobile) {
    await page.goto(`${base}/settings`);
    await page.getByRole("link", { name: "Import bookmarks" }).click();
    await page.waitForURL("**/settings/import");
  } else {
    await page.goto(`${base}/settings`);
    await page.getByRole("heading", { name: "Export bookmarks" }).waitFor();
    check(`${tag}: Settings shows Import and Export sections`, (await page.getByRole("heading", { name: "Import bookmarks" }).count()) === 1 && (await page.getByRole("heading", { name: "Export bookmarks" }).count()) === 1);
  }
  await page.waitForLoadState("networkidle");
  await overflow("import (empty)");
  await shot("import-empty");

  // A file nobody recognises is refused in words.
  await page.getByLabel("Bookmarks file").setInputFiles(junk);
  await page.getByRole("alert").waitFor();
  check(`${tag}: a text file is refused with a reason`, /not a supported bookmark export/.test(await page.getByRole("alert").innerText()));

  // A real file: preview first, nothing written.
  await page.getByLabel("Bookmarks file").setInputFiles(html);
  await page.getByTestId("import-preview").waitFor();
  check(`${tag}: preview names the detected format`, (await page.getByText("Detected from the file.").count()) === 1);
  const previewText = await page.getByTestId("import-preview").innerText();
  check(`${tag}: preview counts 2 new bookmarks and skips the javascript: link`, /2\s*New bookmarks/i.test(previewText.replace(/\n/g, "")) || (previewText.includes("New bookmarks") && previewText.includes("not an http or https address")), previewText);
  await overflow("import (preview)");
  await shot("import-preview");
  const before = await page.evaluate(async (m) => (await (await fetch(`/api/bookmarks?q=${m}.example`)).json()).total, mark);
  check(`${tag}: the preview wrote nothing`, before === 0, String(before));

  await page.getByRole("button", { name: /^Import 2 bookmarks$/ }).click();
  await page.getByRole("link", { name: "Open the folder" }).waitFor();
  const after = await page.evaluate(async (m) => (await (await fetch(`/api/bookmarks?q=${m}.example`)).json()), mark);
  check(`${tag}: import added 2 bookmarks with tags and the note`, after.total === 2 && after.bookmarks.some((b) => b.description === "a note" && b.tags.map((t) => t.name).sort().join() === "alpha,beta"), JSON.stringify(after.bookmarks?.map((b) => b.title)));
  await overflow("import (done)");
  await shot("import-done");

  // Undo puts the bookmarks in Recently deleted.
  await page.getByRole("button", { name: /Undo this import/ }).click();
  await page.getByText("Moved 2 bookmarks to Recently deleted. You can restore them there.").waitFor();
  const gone = await page.evaluate(async (m) => (await (await fetch(`/api/bookmarks?q=${m}.example`)).json()).total, mark);
  check(`${tag}: undo removed the imported bookmarks`, gone === 0, String(gone));
  const deleted = await page.evaluate(async () => (await (await fetch("/api/bookmarks/deleted")).json()).bookmarks.length);
  check(`${tag}: they are in Recently deleted`, deleted >= 2, String(deleted));

  // The same file imports again (deleted bookmarks do not count as duplicates); the folder link opens the Library on it.
  await page.getByLabel("Bookmarks file").setInputFiles(html);
  await page.getByTestId("import-preview").waitFor();
  await page.getByRole("button", { name: /^Import 2 bookmarks$/ }).click();
  await page.getByRole("link", { name: "Open the folder" }).click();
  await page.waitForURL("**/bookmarks?folder=*");
  await page.waitForLoadState("networkidle");
  const listed = await page.getByText(`Reading ${mark}`).first().waitFor({ timeout: 10000 }).then(() => true, () => false);
  check(`${tag}: Open the folder shows the imported folder`, listed);

  // A second import of the same file finds only duplicates and cannot be applied.
  await page.goto(`${base}/settings${mobile ? "/import" : ""}`);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Bookmarks file").setInputFiles(html);
  await page.getByTestId("import-preview").waitFor();
  check(`${tag}: a file already imported has nothing new`, await page.getByRole("button", { name: "Import 0 bookmarks" }).isDisabled());
  await shot("import-nothing-new");
  await page.getByRole("button", { name: "Cancel" }).click();

  // Export: each format downloads with the right type.
  if (mobile) {
    await page.goto(`${base}/settings`);
    await page.getByRole("link", { name: "Export bookmarks" }).click();
    await page.waitForURL("**/settings/export");
  }
  await page.waitForLoadState("networkidle");
  await overflow("export");
  await shot("export");
  for (const [format, type, ext] of [["netscape-html", "text/html", ".html"], ["csv", "text/csv", ".csv"], ["astralsync-json", "application/json", ".json"]]) {
    await page.getByLabel("Export format").selectOption(format);
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: /Download/ }).click()]);
    check(`${tag}: ${format} downloads as ${ext}`, download.suggestedFilename().endsWith(ext), download.suggestedFilename());
    const response = await page.request.get(`${base}/api/export?format=${format}`);
    check(`${tag}: ${format} content type`, (response.headers()["content-type"] ?? "").startsWith(type), response.headers()["content-type"]);
  }

  // The refused text file makes the browser log its 422; that one is expected.
  const unexpected = errors.filter((e) => !/status of 422/.test(e));
  check(`${tag}: no console errors`, unexpected.length === 0, unexpected.join(" | "));
  await context.close();
}
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
