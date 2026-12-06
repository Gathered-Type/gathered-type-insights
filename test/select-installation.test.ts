import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyInstallation, installMetadataIcons, IncompletePack, REQUIRED_PACK_FILES, resolveInstallation } from "../scripts/select-installation.mjs";

const roots: string[] = [];
const MARKER = "src/installation/expect-private-pack";
const MESSAGES = { "One sentence": "First replacement", "Another sentence": "Second replacement" };

function checkout() {
  const root = mkdtempSync(join(tmpdir(), "installation-pack-"));
  roots.push(root);
  return root;
}

function copyPublicDefaults(root: string) {
  const directory = join(root, "src/installation");
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, "defaults.json"), readFileSync("src/installation/defaults.json"));
}

function writePack(root: string, skip: string[] = []) {
  const fixtures: Record<string, string> = {
    "settings.json": '{"currency":"USD","timeZone":"UTC","weekStartsOn":1,"groupRangeDays":false}',
    "messages/en.json": JSON.stringify(MESSAGES),
  };
  for (const file of REQUIRED_PACK_FILES) {
    if (skip.includes(file)) continue;
    const path = join(root, "private/brand", file);
    mkdirSync(join(path, ".."), { recursive: true });
    writeFileSync(path, fixtures[file] ?? "pack");
  }
}

function markPrivate(root: string) {
  mkdirSync(join(root, "src/installation"), { recursive: true });
  writeFileSync(join(root, MARKER), JSON.stringify({ requiredEnglishMessages: Object.keys(MESSAGES) }));
}

afterEach(() => {
  vi.unstubAllEnvs();
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("installation pack selection", () => {
  it("uses the public defaults when the checkout has no marker and no pack", () => {
    expect(resolveInstallation(checkout())).toBe("public");
  });

  it("selects one public reporting zone for the server and browser and rejects invalid overrides", () => {
    const root = checkout();
    copyPublicDefaults(root);
    vi.stubEnv("INSIGHTS_REPORT_TIME_ZONE", "");
    expect(applyInstallation(root)).toBe("public");
    expect(readFileSync(join(root, "src/installation/active-settings.ts"), "utf8")).toContain('publicInstallation("UTC")');
    expect(readFileSync(join(root, "src/installation/active-display.ts"), "utf8")).toContain('"timeZone":"UTC"');
    vi.stubEnv("INSIGHTS_REPORT_TIME_ZONE", " Pacific/Auckland ");
    expect(applyInstallation(root)).toBe("public");
    expect(readFileSync(join(root, "src/installation/active-settings.ts"), "utf8")).toContain('publicInstallation("Pacific/Auckland")');
    expect(readFileSync(join(root, "src/installation/active-display.ts"), "utf8")).toContain('"timeZone":"Pacific/Auckland"');
    vi.stubEnv("INSIGHTS_REPORT_TIME_ZONE", "invalid/fixture");
    expect(() => applyInstallation(root)).toThrow(/valid IANA/);
  });

  it("uses the private pack only when every required file is present", () => {
    const root = checkout();
    markPrivate(root);
    writePack(root);
    expect(resolveInstallation(root)).toBe("private");
  });

  it("fails instead of falling back when the marker is present and the pack is missing", () => {
    const root = checkout();
    markPrivate(root);
    expect(() => resolveInstallation(root)).toThrow(IncompletePack);
    expect(() => resolveInstallation(root)).toThrow(/Refusing to fall back/);
  });

  it("fails when context rules drop both the marker and the pack from an exporting checkout", () => {
    const root = checkout();
    mkdirSync(join(root, "scripts"));
    writeFileSync(join(root, "scripts/public-snapshot.sh"), "#!/usr/bin/env bash\n");
    expect(() => resolveInstallation(root)).toThrow(/expect-private-pack/);
  });

  it.each([{}, { "One sentence": " " }, { "One sentence": "First replacement" }])(
    "fails when the English overlay lacks required wording (%j)", (messages) => {
      const root = checkout();
      markPrivate(root);
      writePack(root);
      writeFileSync(join(root, "private/brand/messages/en.json"), JSON.stringify(messages));
      expect(() => resolveInstallation(root)).toThrow(/missing required English messages.*\n(?:.*\n)*Another sentence/);
    },
  );

  it("fails when the pack is only half present", () => {
    const root = checkout();
    writePack(root, ["fonts.ts", "assets/favicon.ico", "messages/en.json"]);
    expect(() => resolveInstallation(root)).toThrow(/private\/brand\/messages\/en\.json/);
    expect(() => resolveInstallation(root)).toThrow(/private\/brand\/fonts\.ts/);
    expect(() => resolveInstallation(root)).toThrow(/private\/brand\/assets\/favicon\.ico/);
  });

  it("refuses a linked file or linked parent in a private pack", () => {
    const root = checkout();
    writePack(root, ["messages/en.json"]);
    symlinkSync(join(root, "private/brand/messages/es.json"), join(root, "private/brand/messages/en.json"));
    expect(() => resolveInstallation(root)).toThrow(/linked files/);
    const another = checkout();
    symlinkSync(join(root, "private"), join(another, "private"));
    expect(() => resolveInstallation(another)).toThrow(/linked files/);
  });

  it("applies a private pack without modifying a tracked file", () => {
    const root = checkout();
    writeFileSync(join(root, ".gitignore"), "/src/installation/active-settings.ts\n/src/installation/active-fonts.ts\n/src/installation/active-display.ts\n/src/app/favicon.ico\n/src/app/icon.svg\n/src/app/apple-icon.png\n");
    mkdirSync(join(root, "public/themes"), { recursive: true });
    mkdirSync(join(root, "src/installation"), { recursive: true });
    writeFileSync(join(root, "public/icon.svg"), "PUBLIC");
    writeFileSync(join(root, "public/apple-icon.png"), "PUBLIC");
    for (const name of ["briefing", "confluence", "night-sky", "signal", "strip"]) {
      writeFileSync(join(root, "public/themes", `${name}.jpg`), "PUBLIC");
    }
    markPrivate(root);
    writePack(root);
    writeFileSync(join(root, "private/brand/assets/icon.svg"), "PRIVATE");
    const git = (...args: string[]) => execFileSync("git", args, { cwd: root, stdio: "pipe" });
    git("init", "-q");
    git("config", "user.email", "test@example.com");
    git("config", "user.name", "Test");
    git("add", ".gitignore", "public", "src/installation/expect-private-pack", "private");
    git("commit", "-qm", "fixture");

    vi.stubEnv("INSIGHTS_REPORT_TIME_ZONE", "Pacific/Auckland");
    expect(applyInstallation(root)).toBe("private");
    expect(readFileSync(join(root, "src/installation/active-display.ts"), "utf8")).toContain('"timeZone":"UTC"');

    expect(readFileSync(join(root, "public/icon.svg"), "utf8")).toBe("PUBLIC");
    expect(readFileSync(join(root, "private/brand/assets/icon.svg"), "utf8")).toBe("PRIVATE");
    expect(existsSync(join(root, "src/app/favicon.ico"))).toBe(false);
    installMetadataIcons(root);
    expect(readFileSync(join(root, "src/app/icon.svg"), "utf8")).toBe("PRIVATE");
    expect(execFileSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" })).toBe("");
  });
});
