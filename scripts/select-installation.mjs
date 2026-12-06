#!/usr/bin/env node
import { copyFileSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ICON_FILES = ["icon.svg", "apple-icon.png", "favicon.ico"];
export const THEME_FILES = ["briefing.jpg", "confluence.jpg", "night-sky.jpg", "signal.jpg", "strip.jpg"];
export const REQUIRED_PACK_FILES = [
  "settings.json",
  "disclosure.json",
  "fonts.ts",
  "messages/en.json",
  "messages/es.json",
  ...ICON_FILES.map((file) => `assets/${file}`),
  ...THEME_FILES.map((file) => `assets/themes/${file}`),
];

const MARKER = "src/installation/expect-private-pack";
const BRAND = "private/brand";
// This script is tracked outside the pack and removed by the public snapshot.
const EXPORTER = "scripts/public-snapshot.sh";

export class IncompletePack extends Error {}

function stat(path) {
  try {
    return lstatSync(path);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return null;
    throw error;
  }
}

function packFile(root, path) {
  return stat(path)?.isFile() && path.startsWith(root + "/") && realpathSync(path) === path;
}

/** Return private only after checking every required file, including symlinked parents. */
export function resolveInstallation(root) {
  const canonicalRoot = realpathSync(root);
  const marker = join(canonicalRoot, MARKER);
  const brand = join(canonicalRoot, BRAND);
  const marked = stat(marker);
  const exportsPublicSnapshot = stat(join(canonicalRoot, EXPORTER));
  if (!marked && !stat(brand) && !exportsPublicSnapshot) return "public";
  const invalid = REQUIRED_PACK_FILES.map((file) => `${BRAND}/${file}`)
    .filter((file) => !packFile(canonicalRoot, join(canonicalRoot, file)));
  if ((marked || exportsPublicSnapshot) && !packFile(canonicalRoot, marker)) invalid.unshift(MARKER);
  if (invalid.length) {
    throw new IncompletePack(
      `This checkout expects the private installation pack. Missing, non-regular, or linked files:\n${invalid.join("\n")}\nRefusing to fall back to the public defaults.`,
    );
  }
  if (marked) validateRequiredMessages(canonicalRoot, marker);
  return "private";
}

function validateRequiredMessages(root, marker) {
  const overlay = `${BRAND}/messages/en.json`;
  const { requiredEnglishMessages: required } = JSON.parse(readFileSync(marker, "utf8"));
  const messages = JSON.parse(readFileSync(join(root, overlay), "utf8"));
  if (!Array.isArray(required) || !required.length || required.some((key) => typeof key !== "string" || !key.trim())) {
    throw new IncompletePack(`${MARKER} must list the required English messages.`);
  }
  const missing = required.filter((key) => !messages || !Object.hasOwn(messages, key)
    || typeof messages[key] !== "string" || !messages[key].trim());
  if (missing.length) {
    throw new IncompletePack(`${overlay} is missing required English messages:\n${missing.join("\n")}`);
  }
}

export function applyInstallation(root) {
  const mode = resolveInstallation(root);
  const usePrivate = mode === "private";
  const settings = JSON.parse(readFileSync(join(root, usePrivate ? `${BRAND}/settings.json` : "src/installation/defaults.json"), "utf8"));
  const { currency, weekStartsOn, groupRangeDays } = settings;
  // Freeze the same zone into the server and browser shims. CLI commands run the
  // selector too, so separate collectors can use the same setting as the build.
  const timeZone = (usePrivate ? undefined : process.env.INSIGHTS_REPORT_TIME_ZONE?.trim()) || settings.timeZone;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
  } catch {
    throw new IncompletePack("The reporting time zone must be a valid IANA name.");
  }
  write(join(root, "src/installation/active-settings.ts"), usePrivate
    ? 'import settings from "../../private/brand/settings.json";\nimport { assertInstallation, type Installation } from "./types";\nexport const installation = assertInstallation(settings as Installation);\n'
    : `import { publicInstallation } from "./defaults";\nexport const installation = publicInstallation(${JSON.stringify(timeZone)});\n`);
  write(join(root, "src/installation/active-fonts.ts"), usePrivate
    ? 'export { fontClassName } from "../../private/brand/fonts";\n'
    : 'export { fontClassName } from "./public-fonts";\n');
  write(join(root, "src/installation/active-display.ts"),
    `export const display = ${JSON.stringify({ currency, timeZone, weekStartsOn, groupRangeDays })} as const;\n`);
  return mode;
}

/** Next's metadata routes reproduce the original bytes, dimensions and cache headers. */
export function installMetadataIcons(root) {
  mkdirSync(join(root, "src/app"), { recursive: true });
  for (const file of ICON_FILES) {
    // These gitignored paths are reserved for generated metadata. Do not follow symlinks.
    const dest = join(realpathSync(root), "src/app", file);
    const entry = stat(dest);
    if ((entry && !packFile(realpathSync(root), dest)) || realpathSync(dirname(dest)) !== dirname(dest)) {
      throw new Error(`Invalid generated icon path: ${dest}`);
    }
    copyFileSync(join(root, BRAND, "assets", file), dest);
  }
}

function write(path, contents) {
  mkdirSync(dirname(path), { recursive: true });
  if (stat(path)?.isSymbolicLink()) throw new Error(`Invalid generated module path: ${path}`);
  if (stat(path) && readFileSync(path, "utf8") === contents) return;
  writeFileSync(path, contents);
}

const invoked = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (invoked) {
  try {
    const root = join(dirname(fileURLToPath(import.meta.url)), "..");
    const mode = applyInstallation(root);
    console.log(mode === "private" ? "installation: private pack" : "installation: public defaults");
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
