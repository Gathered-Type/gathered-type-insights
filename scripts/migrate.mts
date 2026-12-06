import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
execFileSync(process.execPath, [join(root, "scripts/select-installation.mjs")], { stdio: "inherit" });

const { closeDb } = await import("@/db/client");
const { runMigrations } = await import("@/db/migrate");

runMigrations()
  .then(() => console.log("Migrations applied."))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(closeDb);
