import { defineConfig } from "wxt";
export default defineConfig({
  manifestVersion: 3,
  manifest: {
    name: "Aethery",
    version: "0.1.0",
    minimum_chrome_version: "115",
    incognito: "not_allowed",
    permissions: ["alarms"],
    optional_permissions: ["history"],
    optional_host_permissions: [
      "https://*/*",
      "http://localhost/*",
      "http://127.0.0.1/*",
      "http://[::1]/*",
    ],
  },
});
