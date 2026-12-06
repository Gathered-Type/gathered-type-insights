import "server-only";
import { join } from "node:path";
import { currentUser } from "@/lib/guard";
import { readThemePreview } from "@/installation/assets";

export async function GET(request: Request, context: { params: Promise<{ file: string }> }) {
  if (process.env.INSIGHTS_PRIVATE_ASSETS !== "true") return new Response(null, { status: 404 });
  const { file } = await context.params;
  if (!(await currentUser())) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", `/themes/${encodeURIComponent(file)}`);
    return Response.redirect(login, 307);
  }

  // The installation's assets are explicitly included in the standalone trace.
  const directory = join(/* turbopackIgnore: true */ process.cwd(), "private/brand/assets/themes");
  const asset = readThemePreview(directory, file);
  if (!asset) return new Response(null, { status: 404 });

  const tag = `W/"${asset.body.length.toString(16)}-${asset.modified.getTime().toString(16)}"`;
  const headers = {
    "Cache-Control": "private, max-age=0",
    "Content-Type": "image/jpeg",
    "Last-Modified": asset.modified.toUTCString(),
    ETag: tag,
    Vary: "Cookie",
  };
  const noneMatch = request.headers.get("if-none-match");
  const modifiedSince = request.headers.get("if-modified-since");
  const fresh = noneMatch
    ? noneMatch.split(",").some((value) => value.trim() === "*" || value.trim().replace(/^W\//, "") === tag.slice(2))
    : modifiedSince && Date.parse(modifiedSince) >= Math.floor(asset.modified.getTime() / 1000) * 1000;
  if (fresh) return new Response(null, { status: 304, headers });

  return new Response(new Uint8Array(asset.body), { headers });
}
