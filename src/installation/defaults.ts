import defaults from "./defaults.json";
import { assertInstallation, type Installation } from "./types";

export function publicInstallation(timeZone: string = defaults.timeZone) {
  return assertInstallation({
    ...defaults,
    timeZone,
    sources: { ...defaults.sources, library: process.env.INSIGHTS_LIBRARY_SOURCE_ID?.trim() || defaults.sources.library },
  } as Installation);
}
