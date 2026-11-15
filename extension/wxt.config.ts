import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "AstralSync",
    short_name: "AstralSync",
    description: "Sync curated bookmarks and contribute read-only history and open tabs.",
    permissions: ["storage", "alarms", "bookmarks", "history", "tabs"],
    host_permissions: ["http://*/*", "https://*/*"],
    action: {
      default_title: "AstralSync",
    },
    browser_specific_settings: {
      gecko: {
        id: "astralsync@local",
        strict_min_version: "121.0",
      },
    },
  },
});
