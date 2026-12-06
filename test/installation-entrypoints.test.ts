import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> };

/** Commands that do not import application code. A new script must be added here or wired to selection. */
const NO_APP = {
  locale: "tsx scripts/language-pack.ts",
  "db:up": "docker compose -f compose.dev.yaml up -d --wait",
  "db:down": "docker compose -f compose.dev.yaml down",
  "db:generate": "drizzle-kit generate",
  lint: "eslint",
};

const APP = {
  dev: "next dev",
  build: "next build",
  start: "next start",
  typecheck: "next typegen && tsc --noEmit",
  test: "vitest run",
  "db:migrate": "tsx --env-file-if-exists=.env scripts/migrate.mts",
  collect: "tsx --env-file-if-exists=.env scripts/collect.mts",
  "demo:seed": "tsx --env-file-if-exists=.env scripts/seed-demo.mts",
  "demo:clear": "tsx --env-file-if-exists=.env scripts/seed-demo.mts --clear",
};

function entrySelects(path: string) {
  const source = readFileSync(path, "utf8");
  expect(source).not.toMatch(/from\s+["']@\//);
  const selectAt = source.indexOf("scripts/select-installation.mjs");
  const dynamicAt = source.indexOf('import("@/');
  expect(selectAt).toBeGreaterThanOrEqual(0);
  expect(dynamicAt).toBeGreaterThan(selectAt);
}

describe("installation selection", () => {
  it("accounts for every package script", () => {
    expect(Object.keys(pkg.scripts).sort()).toEqual([...Object.keys(NO_APP), ...Object.keys(APP)].sort());
    expect(pkg.scripts).toMatchObject({ ...NO_APP, ...APP });
  });

  it("lets the locale script import only the language-pack helper", () => {
    const source = readFileSync("scripts/language-pack.ts", "utf8");
    const relative = [...source.matchAll(/from\s+["']([^"']+)["']/g)].map((match) => match[1])
      .filter((specifier) => specifier.startsWith(".") || specifier.startsWith("@/"));
    expect(relative).toEqual(["../src/i18n/pack"]);
    expect(source).not.toContain('import("@/');
  });

  it("selects inside Next, the test setup, and the migration and collect entries", () => {
    const nextConfig = readFileSync("next.config.ts", "utf8");
    expect(nextConfig).toContain('applyInstallation(process.cwd())');
    expect(nextConfig).toContain('installMetadataIcons(process.cwd())');
    expect(readFileSync("vitest.config.mts", "utf8")).toContain("test/setup-installation.ts");
    expect(readFileSync("test/setup-installation.ts", "utf8")).toContain("scripts/select-installation.mjs");
    entrySelects("scripts/migrate.mts");
    entrySelects("scripts/collect.mts");
    entrySelects("scripts/seed-demo.mts");
  });

  it("selects in the Docker build stage before the application build", () => {
    const build = readFileSync("Dockerfile", "utf8").split(/^FROM /m).find((stage) => stage.startsWith("base AS build"));
    expect(build).toBeTruthy();
    const copyAt = build!.indexOf("\nCOPY . .\n");
    const selectAt = build!.indexOf("node scripts/select-installation.mjs");
    const buildAt = build!.indexOf("pnpm build");
    expect(copyAt).toBeGreaterThan(0);
    expect(selectAt).toBeGreaterThan(copyAt);
    expect(buildAt).toBeGreaterThan(selectAt);
  });
});
