import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "AstralSync",
    short_name: "AstralSync",
    description: "Sync curated bookmarks and contribute read-only history and open tabs.",
    permissions: ["storage", "alarms", "bookmarks", "history", "tabs", "contextMenus", "scripting"],
    host_permissions: ["http://*/*", "https://*/*"],
    action: {
      default_title: "AstralSync",
    },
    omnibox: { keyword: "as" },
    commands: {
      "save-to-inbox": {
        suggested_key: { default: "Alt+Shift+S" },
        description: "Save this page to AstralSync (Inbox)",
      },
    },
    browser_specific_settings: {
      gecko: {
        id: "astralsync@local",
        strict_min_version: "121.0",
      },
    },
  },
});
