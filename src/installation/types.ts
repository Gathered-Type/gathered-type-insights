/**
 * Everything an installation changes, in one object. The generic core reads it and nothing else
 * about who is running the dashboard. `scripts/select-installation.mjs` points the active module
 * at `private/brand` when that pack is in the tree, and at `defaults.ts` when it is not.
 */
export interface BrandGroup {
  id: string;
  name: string;
  /** Lower-cased fragments matched against a property's name and URL. */
  match: string[];
}

export interface Installation {
  /** Display name used when INSIGHTS_ORGANIZATION is unset. */
  organization: string;
  /** Two-letter mark used when the organization is this installation's own. */
  initials: string;
  /** eBook source label when the organization is this installation's own. Other organizations get "eBook library". */
  ebookSource: string;
  ebookSourceShort: string;
  /** Report website when the organization is this installation's own. */
  website: string;
  /** Public path of the default logo, or null when there is no logo until one is configured. */
  logo: string | null;
  /** Source ids stored in the database. They never change for an installation that already has rows. */
  sources: {
    app: string;
    shop: string;
    library: string;
    landing: string;
  };
  /** Environment variable names the app, shop and library collectors read. */
  env: {
    appUrl: string;
    appToken: string;
    appEdge: string;
    shopUrl: string;
    shopKey: string;
    libraryUrl: string;
    libraryToken: string;
  };
  /** Optional shared-secret header for the app collector. Also redacted from errors. */
  edgeHeader: string;
  /** Path on the marketing companion, beginning with a slash. */
  landingExportPath: string;
  /** Object-key prefix when BACKUP_S3_PREFIX is unset. */
  backupPrefix: string;
  brands: BrandGroup[];
  /**
   * Production collection runs unless COLLECT_SCHEDULE=off.
   * A public install runs only when COLLECT_SCHEDULE=on.
   */
  scheduleOnByDefault: boolean;
  /** Locales may group the digits in a custom range day count. */
  groupRangeDays: boolean;
  /** Emit icon metadata. An installation that ships favicon.ico leaves this off. */
  declareIcons: boolean;
  /** IANA zone for eBook download days and collected-at labels. */
  timeZone: string;
  /** ISO 4217 code. Shop amounts are stored as cents of this currency. */
  currency: string;
  /** 0 is Sunday through 6 Saturday. Chart weeks start on this day. */
  weekStartsOn: number;
  /**
   * "comma" writes "A, B, C". "conjunction" uses the locale list ("A, B, and C" in English).
   */
  proseList: "comma" | "conjunction";
  /** Sources-page setup sentences that name this installation. */
  setup: { library: string; landing: string };
}

const SOURCE_ID = /^[a-z][a-z0-9_]*$/;

export function assertInstallation(value: Installation) {
  const ids = Object.values(value.sources);
  if (new Set(ids).size !== ids.length) throw new Error("Installation source ids must be unique.");
  for (const id of ids) {
    if (!SOURCE_ID.test(id)) throw new Error(`Installation source id "${id}" must be a lowercase identifier.`);
  }
  if (!value.edgeHeader || /[^a-z0-9-]/i.test(value.edgeHeader)) {
    throw new Error("Installation edge header must be a header name.");
  }
  if (!value.landingExportPath.startsWith("/") || value.landingExportPath.includes("..")) {
    throw new Error("Installation landing path must be an absolute path.");
  }
  if (typeof value.backupPrefix !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value.backupPrefix)) {
    throw new Error("Installation backup prefix must be a lowercase slug.");
  }
  if (!/^[A-Z]{3}$/.test(value.currency)) throw new Error("Installation currency must be a three-letter code.");
  try {
    Intl.DateTimeFormat("en-US", { timeZone: value.timeZone });
  } catch {
    throw new Error("Installation time zone must be an IANA name.");
  }
  if (!Number.isInteger(value.weekStartsOn) || value.weekStartsOn < 0 || value.weekStartsOn > 6) {
    throw new Error("Installation week start must be 0 (Sunday) through 6 (Saturday).");
  }
  if (value.proseList !== "comma" && value.proseList !== "conjunction") {
    throw new Error('Installation prose list must be "comma" or "conjunction".');
  }
  return value;
}

/** A source id safe to interpolate into SQL that this process built itself. */
export function sourceId(value: string) {
  if (!SOURCE_ID.test(value)) throw new Error("Invalid source id.");
  return value;
}
