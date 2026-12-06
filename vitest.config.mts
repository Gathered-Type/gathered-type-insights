import path from "node:path";
import { defineConfig } from "vitest/config";

const src = path.resolve(import.meta.dirname, "src");

export default defineConfig({
  resolve: {
    alias: [
      { find: "@/installation/settings", replacement: path.join(src, "installation/active-settings.ts") },
      { find: "@/installation/fonts", replacement: path.join(src, "installation/active-fonts.ts") },
      { find: "@", replacement: src },
    ],
  },
  test: {
    include: ["test/**/*.test.ts", "private/tests/**/*.test.ts"],
    environment: "node",
    setupFiles: ["test/setup-installation.ts"],
  },
});
