import { constants, closeSync, fstatSync, lstatSync, openSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { themeIds } from "@/themes/ids";

const THEMES = Object.fromEntries(themeIds.map((id) => [`${id}.jpg`, true]));

/** Resolve the five installed snapshots under the packaged directory. */
export function readThemePreview(directory: string, name: string) {
  if (!Object.hasOwn(THEMES, name)) return null;
  const path = join(directory, name);
  if (realpathSync(path) !== path || !lstatSync(path).isFile()) {
    throw new Error("The theme preview or its directory is linked or is not a regular file.");
  }
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = fstatSync(fd);
    if (!info.isFile()) throw new Error("The theme preview must be a regular file.");
    return { body: readFileSync(fd), modified: info.mtime };
  } finally {
    closeSync(fd);
  }
}
