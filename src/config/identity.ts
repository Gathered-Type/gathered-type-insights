import { installation } from "@/installation/settings";

export function readIdentity(env: Record<string, string | undefined>) {
  const organization = env.INSIGHTS_ORGANIZATION?.trim() || installation.organization;
  const home = organization === installation.organization;
  const localImage = (value: string | undefined) => {
    const path = value?.trim();
    return path && /^\/branding\/(?:[\w.-]+\/)*[\w.-]+\.(?:svg|png|webp|jpe?g|ico)$/i.test(path)
      && !path.split("/").some((segment) => segment === "." || segment === "..") ? path : null;
  };
  const logo = localImage(env.INSIGHTS_LOGO_PATH);
  return {
    organization,
    name: env.INSIGHTS_NAME?.trim() || `${organization} Insights`,
    shortName: env.INSIGHTS_NAME?.trim() || (home ? "Insights" : `${organization} Insights`),
    initials: env.INSIGHTS_INITIALS?.trim() || (home ? installation.initials : Array.from(organization).slice(0, 2).join("").toUpperCase()),
    app: env.INSIGHTS_APP_NAME?.trim() || `${organization} app`,
    shop: env.INSIGHTS_SHOP_NAME?.trim() || `${organization} Shop`,
    companion: env.INSIGHTS_COMPANION_NAME?.trim() || `${organization} marketing companion`,
    ebookSource: env.INSIGHTS_EBOOK_SOURCE_NAME?.trim() || (home ? installation.ebookSource : "eBook library"),
    ebookSourceShort: env.INSIGHTS_EBOOK_SOURCE_NAME?.trim() || (home ? installation.ebookSourceShort : "eBook library"),
    website: env.INSIGHTS_WEBSITE?.trim() || (home ? installation.website : ""),
    logo: logo || (home ? installation.logo : null),
    icon: localImage(env.INSIGHTS_ICON_PATH) || logo || "/icon.svg",
  };
}

export type Identity = ReturnType<typeof readIdentity>;

export function sourceDisplayName(source: string, fallback: string, env: Record<string, string | undefined>) {
  const { app, shop, companion, ebookSource } = readIdentity(env);
  switch (source) {
    case installation.sources.app: return app;
    case installation.sources.shop: return shop;
    case installation.sources.library: return ebookSource;
    case installation.sources.landing: return companion;
    default: return fallback;
  }
}
