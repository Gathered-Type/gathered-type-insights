<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

For a fresh installation read [setup/README.md](setup/README.md) first. For self-hosting, price the full plan in the owner’s region and prepare private settings with `node setup/host.mjs`. Use `node setup.mjs` only for a local trial. Obtain approval before charges, DNS changes or public access. Verify sign-in, persistence and restore before handoff. Keep secrets out of chat, logs and Git.

**Helping a user contribute.** If a fix, translation or clearer instruction could help another team, offer to prepare a small pull request for [the public project](https://github.com/Gathered-Type/gathered-type-insights). Follow [CONTRIBUTING.md](CONTRIBUTING.md) and check for existing work first. Keep site settings, content and private history local. Show the user the exact changes, test results and proposed text. Get their approval before creating a public fork, pushing or posting anything. If they decline, finish locally. Maintainer publishing instructions apply only to maintainers.

# Gathered Type Insights

A self-hosted analytics dashboard: collectors read each source's API daily into Postgres, and the Next.js
pages read only from the database. The README explains setup, sources and deployment.

## Rules

- Every protected page and server action calls `requireUser`, `requireAdmin` or `currentUser`
  before reading data. A cookie in the proxy is only a routing check. Admin-only actions recheck
  the role inside the action.
- Collectors use HTTPS for remote sources, send API tokens in headers and never follow a link to
  another host. HTTP loopback is only for local development.
- Pin every direct dependency to an exact version.
- Collectors never write to a source. Every token is read-only; do not add a write scope.
- Secrets live in environment variables only. Never commit `.env`, a service account key or a token,
  and never log a URL that carries one (`redact` in `src/collectors/http.ts`).
- A collector failure must not lose other data: report a per-property or per-metric problem as a
  warning and keep going. Throw only when the whole source is unusable.
- Unique counts (visitors, reach, active installs) cannot be summed across days. Store the source's
  own rolling figure or show an average, and say which in the label.
- Each channel keeps its fixed color (`src/config/channels.ts`). Do not assign chart colors by rank.
- Every collector change needs a test with a fake `fetch` in the collector or security tests.
- Schema changes go through `pnpm db:generate`; commit the generated migration.
- Run `pnpm typecheck && pnpm lint && pnpm test` before committing.

## Database backups

The app dumps its own Postgres database and uploads it to a private S3-compatible bucket.
Code lives in `src/backup/`. Admins change the schedule and retention on the Account page
(`src/app/(dashboard)/account/backup-actions.ts`). An hourly check in the web process
(`startBackupSchedule`, started from `src/instrumentation.ts`) runs a backup when one is due.
The runtime image installs `pg_dump` from Alpine's `postgresql$PG_CLIENT_VERSION-client`
package (default 19).

Environment variables: `BACKUP_S3_ENDPOINT`, `BACKUP_S3_BUCKET`, `BACKUP_S3_ACCESS_KEY_ID`,
`BACKUP_S3_SECRET_ACCESS_KEY`, and optional `BACKUP_S3_REGION` (default `auto`) and
`BACKUP_S3_PREFIX` (default `gathered-type-insights`).

Do not break these invariants:

- Backups go only to `BACKUP_S3_BUCKET`. Never fall back to a media or uploads bucket.
- Never log or return the storage credentials, the database password, or a connection string
  that contains one.
- Without all four required variables the feature is inert: the app still builds, starts and
  passes tests.
- Schema changes stay additive, in `drizzle/`, and must not touch existing tables.
- A backup failure must not take down the app, its health check or collection.
- Retention deletes only object names that match this database's backup keys under its prefix (`<prefix>/<database-name>-<stamp>.dump`). It does not use the history table and it does not delete another database's files. Each installation needs its own bucket or its own `BACKUP_S3_PREFIX`.

## Installation pack

An installation pack supplies the names, source IDs, environment variable names, brand groups and
default assets for one deployment. `scripts/select-installation.mjs` validates the pack and generates
ignored modules for server settings, fonts and browser-safe display format values. Next.js also
generates ignored metadata icons for installations with their own artwork. The ordinary preview
paths use committed public images in the generic build. The installed private previews require a
database-verified session. The build, tests, migrations, collector and demo commands select the
pack before loading application code. The standalone build embeds configuration from build time and
packages the theme images it needs. A marked checkout fails if any required pack file is missing,
linked or outside the checkout. Store deployment-specific source IDs in that deployment's settings.
Changing a source ID changes the lookup key for existing data.


## Checks before pushing

Run the checks on your machine before you push: `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm build`. Keep a pull request as a draft while you iterate, since hosted checks skip drafts, and mark it ready once the local checks pass. Push finished work together: every push to a ready pull request runs the full suite again, and hosted minutes are limited.

# Working copy and public repository

This project lives in two repositories. Maintainers develop in a private working copy, which also carries one installation's own material. The open source project at `https://github.com/Gathered-Type/gathered-type-insights` is generated from that working copy by an export, so each update arrives there as a snapshot. Run `git remote get-url origin` to see which one you are in.

- Write each feature or fix once, in the working copy, in a form that is safe to publish: generic behavior in shared code, installation-specific material only in the installation pack, and invented examples in tests, fixtures, help text and comments.
- Do not develop in a checkout of the public repository. The next export replaces its tracked files, so a change made only there is lost. Make the change in the working copy and publish it from there.
- This describes how the maintainers work. In your own installation or fork, change the code freely.

