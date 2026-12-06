import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { readThemePreview } from "@/installation/assets";

describe("private theme previews", () => {
  it("returns only allowlisted regular files in the installation directory", () => {
    const dir = mkdtempSync(join(realpathSync(tmpdir()), "brand-assets-"));
    try {
      writeFileSync(join(dir, "strip.jpg"), "PREVIEW");
      writeFileSync(join(dir, "secret.txt"), "SECRET");
      symlinkSync(join(dir, "secret.txt"), join(dir, "signal.jpg"));
      expect(readThemePreview(dir, "strip.jpg")?.body.toString()).toBe("PREVIEW");
      expect(readThemePreview(dir, "secret.txt")).toBeNull();
      expect(readThemePreview(dir, "../strip.jpg")).toBeNull();
      expect(readThemePreview(dir, "constructor")).toBeNull();
      expect(() => readThemePreview(dir, "signal.jpg")).toThrow(/linked/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("public icon fallbacks", () => {
  it("resolves the legacy icon URLs when the branding mount only contains a custom logo", async () => {
    const root = mkdtempSync(join(realpathSync(tmpdir()), "public-icons-"));
    const directory = join(root, "src/installation");
    mkdirSync(directory, { recursive: true });
    cpSync("src/installation/defaults.json", join(directory, "defaults.json"));
    cpSync("public/default-icons", join(root, "public/default-icons"), { recursive: true });
    mkdirSync(join(root, "public/branding"));
    writeFileSync(join(root, "public/branding/custom.svg"), "<svg/>");
    vi.stubEnv("INSIGHTS_UI_LOCALE", "en");
    vi.spyOn(process, "cwd").mockReturnValue(root);
    try {
      const { default: config } = await import("../next.config");
      const rewrites = await config.rewrites?.();
      const afterFiles = rewrites && !Array.isArray(rewrites) ? rewrites.afterFiles : undefined;
      if (!afterFiles) throw new Error("Expected afterFiles rewrites");
      for (const file of ["icon.svg", "apple-icon.png"]) {
        const rewrite = afterFiles.find(({ source }) => source === `/${file}`);
        if (!rewrite) throw new Error(`Missing rewrite for /${file}`);
        const destination = join(root, "public", rewrite.destination);
        expect(readFileSync(destination)).toEqual(readFileSync(join(root, "public/default-icons", file)));
      }
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
      rmSync(root, { recursive: true, force: true });
    }
  });
});
