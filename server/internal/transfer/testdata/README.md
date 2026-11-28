# Import fixtures

None of these files is a real export from the named app. Each one is written by
hand from the app's documented layout (and, for Netscape HTML, from the shape
browsers write). When a real export is available, add it next to the fixture
and extend the test; do not replace the hand-written file.

| File | Layout taken from |
|---|---|
| `browser.html` | Netscape bookmark file as written by Chrome/Firefox (`<DL><p>`, `<DT><H3>`, `ADD_DATE`), plus `TAGS` and `<DD>` as Pinboard and Linkding write them |
| `floccus.xbel` | XBEL 1.0 (`<folder><title>`, `<bookmark href>`), the file Floccus syncs |
| `billion-laughs.xml` | hostile input: nested entity definitions |
| `firefox.json` | Mozilla places backup (`text/x-moz-place*`, `dateAdded` in microseconds, `annos` for the description) |
| `chrome.json` | Chromium `Bookmarks` file (`roots`, `date_added` in microseconds since 1601) |
| `linkwarden.json` | `collections[].links[]`, as read in Karakeep's Linkwarden importer (layout only; no code copied) |
| `karakeep.json` | `bookmarks[]` and `lists[]` as in Karakeep's `zExportSchema` |
| `pinboard.json` | Pinboard API fields (`href`, `description`, `extended`, `tags` separated by spaces, `time`) |
| `omnivore.json` | array of `title`, `url`, `labels`, `savedAt`, as read by Karakeep's Omnivore importer |
| `pocket.csv` | `title,url,time_added,tags,status` with `|` between tags, as read by Karakeep's Pocket importer |
| `raindrop.csv` | Raindrop's documented import template (`folder,url,title,note,tags,created`, `/` for nesting) |
| `sheet.csv` | a spreadsheet with other column names and a formula-guarded cell |
| `urls.txt` | one address per line, `#` comments |
