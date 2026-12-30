# Ekklesia module template

> [!WARNING]
> **This template targets pre-release Ekklesia packages, under active development.** They are not yet ready for general production deployment. Interfaces, data formats and installation steps may change between releases without a migration path. Do not rely on it for data you cannot afford to lose.
>
> **Security issues:** please report them privately; see [SECURITY.md](SECURITY.md). Do not open public issues for vulnerabilities.

A starting point for an Ekklesia module in its own repository. Copy it, rename it, and you have a
module that builds, tests, validates, and packages on its own, against Ekklesia's published
module-development packages. You need no Ekklesia checkout and no Ekklesia account.

The template is a small working module, not an empty skeleton. Every part of it is there to show one
contract, and every part is covered by a test you can keep or replace.

## Start a module

```bash
git clone <this repository> my-module
cd my-module
rm -rf .git && git init -b main        # your module's own history
corepack enable
node scripts/rename-module.mjs prayer-wall "Prayer Wall"
pnpm install --frozen-lockfile
pnpm verify
```

`rename-module.mjs` replaces the placeholder id `example` wherever it is an identifier, and prints
what is still yours to do. `pnpm verify` must pass before and after.

Before you protect the new repository's `main`:

- Name your own maintainer in `.github/CODEOWNERS` and `.github/release-maintainers.txt`. They name
  this template's.
- Delete the `rename` job from `.github/workflows/ci.yml`, with `ci/rename-proof.sh` and
  `scripts/rename-module.mjs`. A module's required checks are `verify`, `package`, and `integration`. If
  `rename` stays a required check after its job is gone, nothing can merge.

The workflow already runs for a merge queue (`merge_group`), so you can switch one on.

You need **Node.js** in the range `engines.node` declares (`.node-version` names the version CI
uses) and **pnpm** at the version `packageManager` pins, through Corepack.

## What is in the template

| Path | What it shows |
| --- | --- |
| `ekklesia.module.json` | The static manifest (version 10): id, compatibility ranges, one capability, two permissions, one setting, navigation pages, a contribution, and the entrypoints. |
| `src/server/index.ts` | The backend runtime. One permissioned route, `GET /records`, that reads the module's table and one setting. |
| `src/schema/` | The module's own Drizzle table (`tables.ts`) and the plain schema metadata Ekklesia loads (`index.ts`). |
| `drizzle/` | One generated, forward-only migration, and the policy file that classifies it. |
| `src/ui/` | The management UI: two declared pages, a detail page, links through the host's navigation, and a Settings link. |
| `src/display/` | A full-screen display, guarded by its own permission. |
| `src/contributions/summary-card/` | A browser contribution: a piece of this module's UI that another module can mount. |
| `src/version.ts` | The module's version, written once for all source. |
| `tests/` | The manifest, runtime, migration, and built-artifact tests, and `identity.test.ts`. |
| `scripts/validate-module.mjs` | Reads the **built** module the way Ekklesia reads it. |
| `ci/package.sh` | Builds the Ekklesia Module Package an installation installs. |
| `ci/integration.sh` | Installs that package into a real Ekklesia and uses it there, in a real browser. |
| `ci/received-package.sh` | Proves that package is the one the `package` job built, before it is used. |
| `ci/platform.env`, `ci/fetch-platform.sh` | Which Ekklesia release that is, and how CI fetches it. |
| `.github/workflows/release.yml`, `ci/release-tool.env` | The release workflow every first-party module runs, and which Ekklesia release its tool comes from. |
| `.github/release-maintainers.txt`, `.github/unfinished-releases.txt` | Who may release, and which versions were given up. |
| `.github/workflows/ci.yml` | CI: verify, package, integration, and the template's own rename check, for pull requests, a merge queue, and `main`. |
| `.github/CODEOWNERS` | Whose approval counts when `main` requires a code owner's. |

The primary UI, the display, and the contribution are each optional, and the build succeeds with
any of them missing. Dropping one is more than deleting its folder, because the tests assert the
template's whole shape:

- **Display:** delete `src/display/`, `entrypoints.display`, and the `example.display.view`
  permission if nothing else uses it.
- **Contribution:** delete `src/contributions/` and the `contributions` entry.
- **All UI (backend only):** also delete `src/ui/`, `src/module-styles.d.ts`, `tsconfig.ui.json`,
  `tsconfig.ui-test.json`, `tests/module-ui.test.ts`, the `ui` entrypoint and `navigation`, the
  React and module-UI dependencies, and the two UI projects in the `typecheck` script.

Then run `pnpm verify` and remove what now fails: the assertions that name the dropped part in
`tests/manifest.test.ts`, and in `tests/module-ui.test.ts` both its cases and its place in the shared
`beforeAll`, which builds all three artifacts and requires each one.

The template declares no storage bucket on purpose. A declared bucket is a real requirement: a
module that declares one cannot be enabled on an installation without object storage.

## Commands

```bash
pnpm lint        # Biome, with this repository's biome.json
pnpm typecheck   # the server, browser, and browser-test projects
pnpm test        # Vitest
pnpm build       # tsc, then the module UI build of every declared artifact
pnpm validate    # after build: the built module and its migrations, as Ekklesia reads them
pnpm verify      # all five, in that order
pnpm package     # after a commit: the Module Package and its checksum, in build/module-package/
```

CI runs exactly these, from a clean checkout.

`pnpm validate` uses only the published SDK parsers. It cannot check what only an installation
knows: compatibility with that installation, other installed modules' capabilities, or a migration's
checksum against a database's applied history. Ekklesia checks those when the module is installed.

## One identity, several files

Ekklesia refuses a package whose files disagree about who it is. `tests/identity.test.ts` compares
these with the manifest, reading each value from the files and hardcoding none, so it keeps working
after a rename. `tests/module-ui.test.ts` does the same for the built UI artifacts.

| What | Where it is written |
| --- | --- |
| Module id | `ekklesia.module.json`; `defineModuleRuntime` in `src/server/index.ts`; `src/schema/index.ts` and `src/schema/tables.ts`; `drizzle/meta/_ekklesia.json`; `defineModuleUi` in `src/ui/index.tsx` and `src/display/index.tsx` |
| Namespace `<id>.` | Every permission, capability, and contribution id |
| Table prefix `<id>_` (hyphens become underscores) | Every table, and the migration SQL |
| Version | `package.json`, `ekklesia.module.json`, `src/version.ts` |

On `main` all three state `0.0.0-development`, and a pull request never changes them: the release
workflow writes the released version into its own commit. `pnpm version:set <version>` writes all three
for a package you want to try on your own computer.

## Rules the host enforces

These are Ekklesia's rules, not this template's. The
[module development guide](https://github.com/ZayinSoftware/Ekklesia/blob/main/docs/module-development/README.md)
is the authority; this is the short list a new module trips over.

- **The module reads nothing from its surroundings.** No environment variable, no database client,
  no object-storage configuration, no hardcoded Ekklesia URL, no socket of its own. Everything
  reaches it through the context the host hands `register`, `start`, `stop`, and each route handler.
- **`register` is declarative.** Declare routes, capabilities, and realtime channels there. Acquire
  resources in `start`, and release every one of them in `stop`.
- **Work that reaches outside begins in `context.whenOpen`.** A `start` can be the trial of an update that
  is undone. So timers, queues, messages, and calls to an outside service begin there. 0.2.13 has no
  `whenOpen`; begin at once on it: `(context.whenOpen ?? ((work) => void work()))(…)`.
- **The database is the executor you are given.** `context.services.database` is the only way to
  this module's tables, and it does not exist during `register`. Build Drizzle on it with
  `moduleDrizzle`. Never import another module's schema.
- **Migrations are forward-only.** Generate one with `pnpm migration:generate --name=lowercase_name`,
  review the SQL, and add its tag to `drizzle/meta/_ekklesia.json` as `none` or
  `approval-required`. A shipped migration is never edited; a change is a new migration. A test
  pins each migration's checksum so an accidental edit fails.
- **Every route names a permission the manifest declares, and a body limit.** `maxBodyBytes: 0`
  means "no body accepted".
- **Navigation belongs to the host.** Declare pages in the manifest and render the page
  `context.navigation` reports. No tab strip for those pages, no router, no `window.history`.
- **The UI asks the host.** Relative API paths through `context.api`, never an absolute Ekklesia
  route. `context.permissions` is a hint for what to show; the server enforces.
- **Shared look.** Colours and spacing come from `@ekklesia/design-tokens` and `@ekklesia/ui`,
  never a hardcoded colour. No `window.alert`, `confirm`, or `prompt` (the linter refuses them).
  Normal user-facing text does not hardcode the product name.

## Compatibility

The template is built with the Ekklesia **0.2.14** package train: manifest version 10 and Module Database
ABI v1. Its manifest claims `platform: ">=0.2.13 <0.3.0"`, because it needs nothing newer than 0.2.13,
the first Ekklesia that can be installed from its release. CI runs it in that one.

- `package.json` takes the `@ekklesia/*` packages as `^0.2.14` ranges, except `@ekklesia/module-pack`,
  which is pinned exactly. `pnpm-lock.yaml` pins every package's exact version and integrity, so
  always install with `--frozen-lockfile` unless you mean to change a dependency.
- Always name a version when you add an `@ekklesia/*` package. npm's `latest` tag is an empty
  placeholder until Ekklesia has a release that is not a pre-release; the newest one is tagged `next`.
- `.npmrc` points the `@ekklesia` scope at Ekklesia's public package registry. Reading it needs no
  token. Never add a credential to that file; a test refuses one.
- `pnpm-workspace.yaml` exempts exactly this package train from pnpm's minimum release age. When
  you move to a newer train, replace those versions; do not widen the exemption.

This train also carries contracts the template does not use: scoped permissions, scope directories,
relationship grants, and account display names. Ekklesia's own in-repository example shows each one:
[`templates/module` at `v0.2.14`](https://github.com/ZayinSoftware/Ekklesia/tree/v0.2.14/templates/module).
Its `main` branch may show contracts that are not published yet.

## Packaging

```bash
git commit ...        # the package records the commit it was built from
pnpm package
```

This writes `<id>-<version>-any.tar.gz` and its `.sha256` to `build/module-package/`. That pair is
what an Ekklesia installation verifies and installs. Copying `dist/` is not enough: the compiled
server imports the Module SDK and Drizzle by name, and the packager bundles them.

The target is `any` because the template has no native addon. A module that adds one (an image
library, for example) names the platform it was built for, and the packager refuses the wrong
choice either way:

```bash
MODULE_PACK_TARGET=linux-x64-glibc pnpm package
```

## Testing inside Ekklesia

```bash
bash ci/package.sh
bash ci/fetch-platform.sh
bash ci/integration.sh        # needs Docker; about 15 minutes
```

This installs the real package into the Ekklesia release `ci/platform.env` names and runs that
release's own deployment test on it. The test applies the module's migrations and opens its pages,
Settings, and display in a real browser. It then restarts the server, disables and enables the module,
removes and reinstalls it, and checks that it answers again with its migration history kept. CI does the
same on every pull request, as the `integration` check, with the exact package the `package` job built: it
refuses any other bytes, and refuses to run without that job's digest.

**Only the template's own data is checked.** Ekklesia's test writes a row to `example_records` and reads
it back after every step. It has no such step for a module with another id. It only asks for a 200, which
an empty module gives as well.

For your own module:

- Set `probe_route` in `ci/integration.sh` to one of your `GET` routes. It must answer 200 to the
  installation's owner while the module has no data.
- Keep `ci/platform.env` at the oldest release the manifest admits. A test compares the two.
- Add a check of your own data before you say that it survives a restart or a reinstallation: write
  through your API, then read the same thing back afterwards.
- It proves that the module installs, loads, and comes back. It knows nothing about your own screens, so
  a behaviour only a browser or a real database can show still needs a check of its own. For a module
  with kiosk displays, `EKKLESIA_SMOKE_DISPLAY_DEVICE=1` also pairs a display and restarts it;
  Signage's `ci/integration.sh` is the worked example, and it also runs against Ekklesia's `main`.

## Releasing

This is for the project's own (first-party) modules. Ekklesia installs a module only from a release that
such a module's workflow signed.

**Actions → Release module → Run workflow** makes the whole release: it writes the version, runs
`pnpm verify`, builds the package once, installs it into Ekklesia, and publishes it with everything an
installer checks. Tick **Dry run** to rehearse. Ekklesia's
[guide to releasing a module](https://github.com/ZayinSoftware/Ekklesia/blob/main/docs/module-development/releasing.md)
says what each step does, which settings the repository needs, and what to do when a run fails. The
maintainer approves once, after every check has passed and before anything is written. The title and
notes are published exactly as the run shows them, so type them when you start it.

- `release.yml` and `ci/fetch-platform.sh` are Ekklesia's files, unchanged, and its tool refuses to run
  with any other text. To change how your module is checked or packaged, change `pnpm verify`,
  `ci/package.sh`, or `ci/integration.sh`.
- `ci/release-tool.env` pins the Ekklesia release the tool comes from. To take a newer one, move the pin
  and copy that release's `release.yml` and `fetch-platform.sh` from `scripts/module-release/` in one pull
  request. CI compares them, and checks that no other workflow names `release-app`, the environment that
  holds the release key.
- Ekklesia must list your module first. This template is not a module, so its own run is always refused.

## Habits worth starting with

The first six come from defects found in a real module, after its tests were green.

1. **Anything that waits must know when it will look again.** A state with no timer armed and no
   event that wakes it is a stuck state, however correct it looked when it was entered.
2. **Drop in-process state when its row goes.** A timer, cache entry, or map keyed by a database row
   must be released when that row is deleted, and all of it in `stop`.
3. **Test the path that really runs.** Fire the timer the code armed, rather than calling the
   function the timer would have called.
4. **A fake store cannot prove a transaction.** If you promise that two writes happen together,
   prove it against a real database.
5. **Write the comment after the test.** A comment, README, or ADR that describes behaviour no test
   shows will be wrong sooner than the code.
6. **An enabled button does something.** If an action means nothing in a state, disable it there.
7. **Never remove a stored file while starting.** If an update fails, Ekklesia puts the module's tables
   back, not its files, so the version before would miss them. Remove files later, once it runs.

## License

`package.json` declares `AGPL-3.0-or-later`, the license of Ekklesia and of official Ekklesia
modules, and `LICENSE` holds its text. The packager is given that file explicitly and copies its
exact bytes into the package. A module with a different license replaces both.
