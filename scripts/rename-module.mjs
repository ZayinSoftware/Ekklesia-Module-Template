// Turns this template into your module: replaces the placeholder id `example` everywhere it is an
// identifier, so the manifest, runtime, schema, migration, UI, and tests still agree afterwards.
//
//   node scripts/rename-module.mjs <module-id> "<Display name>" [--package <npm-name>] [--dry-run]
//   node scripts/rename-module.mjs prayer-wall "Prayer Wall"
//
// Run it once, on a clean checkout of the template, then run `pnpm verify`. It needs no network and
// no installed dependency.
//
// What it changes:
//   - `ekklesia.module.json`: `id`, `name`, and every id in the module's namespace;
//   - `package.json`: `name` (default `@ekklesia/<module-id>`);
//   - `src/`, `tests/`, `drizzle/`: the id wherever it stands as a token (`example.records.read`,
//     `"example"`, `.example-page`), and the table prefix (`example_records`);
//   - the migration checksum pinned in the tests, because the migration's table name changed.
//
// What it leaves to you: README.md, CLAUDE.md, the descriptions in the manifest and package.json,
// the names of the example React components, and the example feature itself. It prints that list.
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PLACEHOLDER_ID = "example";
const PLACEHOLDER_NAME = "Example Module";
const PLACEHOLDER_PACKAGE = "@ekklesia/module-template";
// Ekklesia's module id grammar: lowercase words joined by single hyphens.
const MODULE_ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;
// Where the id is an identifier. Documentation and tooling are deliberately not in this list.
const RENAMED_DIRECTORIES = ["src", "tests", "drizzle"];
const RENAMED_FILES = ["ekklesia.module.json"];
const TEXT_EXTENSIONS = new Set([".css", ".json", ".sql", ".ts", ".tsx"]);

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function fail(message) {
  console.error(`rename: ${message}`);
  process.exit(1);
}

function parseArguments(argv) {
  const positional = [];
  let packageName;
  let dryRun = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--dry-run") {
      dryRun = true;
    } else if (argument === "--package") {
      packageName = argv[index + 1];
      index += 1;
    } else if (argument.startsWith("--")) {
      fail(`unknown option ${argument}.`);
    } else {
      positional.push(argument);
    }
  }
  const [moduleId, displayName] = positional;
  if (positional.length !== 2 || !moduleId || !displayName) {
    fail(
      'usage: node scripts/rename-module.mjs <module-id> "<Display name>" [--package <npm-name>] [--dry-run]',
    );
  }
  return { displayName, dryRun, moduleId, packageName: packageName ?? `@ekklesia/${moduleId}` };
}

async function listFiles(directory) {
  const found = [];
  let entries;
  try {
    entries = await readdir(path.join(root, directory), { withFileTypes: true });
  } catch {
    return found;
  }
  for (const entry of entries) {
    const relative = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      found.push(...(await listFiles(relative)));
    } else if (entry.isFile() && TEXT_EXTENSIONS.has(path.extname(entry.name))) {
      found.push(relative);
    }
  }
  return found.sort();
}

async function sha256(relative) {
  return createHash("sha256")
    .update(await readFile(path.join(root, relative)))
    .digest("hex");
}

const { displayName, dryRun, moduleId, packageName } = parseArguments(process.argv.slice(2));

if (!MODULE_ID.test(moduleId)) {
  fail(
    `"${moduleId}" is not a module id. Use lowercase words joined by hyphens, such as prayer-wall.`,
  );
}
if (moduleId === PLACEHOLDER_ID) {
  fail(`"${PLACEHOLDER_ID}" is the template's placeholder. Choose your module's own id.`);
}
if (displayName.trim() !== displayName || displayName.length === 0 || displayName.length > 80) {
  fail("the display name must be 1 to 80 characters with no leading or trailing space.");
}
if (/["\\\n\r]/u.test(displayName)) {
  fail("the display name cannot contain a quote, a backslash, or a line break.");
}

const manifestPath = path.join(root, "ekklesia.module.json");
const currentId = JSON.parse(await readFile(manifestPath, "utf8")).id;
if (currentId !== PLACEHOLDER_ID) {
  fail(
    `this module is already named "${currentId}". The script renames the untouched template only.`,
  );
}

// A module's tables share one snake-case prefix: `care-team` owns `care_team_members`.
const oldPrefix = `${PLACEHOLDER_ID}_`;
const newPrefix = `${moduleId.replaceAll("-", "_")}_`;
// The id as a whole token: not part of a longer word (`examples`, `ExampleApp` stay as they are).
const idToken = new RegExp(`(?<![A-Za-z0-9_])${PLACEHOLDER_ID}(?![A-Za-z0-9_])`, "gu");

const files = [...RENAMED_FILES];
for (const directory of RENAMED_DIRECTORIES) {
  files.push(...(await listFiles(directory)));
}

const migrations = files.filter((file) => file.startsWith("drizzle") && file.endsWith(".sql"));
const checksumsBefore = new Map();
for (const migration of migrations) {
  checksumsBefore.set(migration, await sha256(migration));
}

const changed = [];
const contents = new Map();
for (const file of files) {
  const before = await readFile(path.join(root, file), "utf8");
  let after = before.replaceAll(oldPrefix, newPrefix).replace(idToken, moduleId);
  if (file === "ekklesia.module.json") {
    after = after.replace(`"name": "${PLACEHOLDER_NAME}"`, `"name": "${displayName}"`);
  }
  contents.set(file, after);
  if (after !== before) {
    changed.push(file);
  }
}

// A test pins each migration's checksum, so that a shipped migration is never edited by accident.
// Renaming the table is the one deliberate edit, so the pin moves with it.
for (const migration of migrations) {
  const before = checksumsBefore.get(migration);
  const after = createHash("sha256").update(contents.get(migration)).digest("hex");
  if (before === after) {
    continue;
  }
  for (const [file, text] of contents) {
    if (text.includes(before)) {
      contents.set(file, text.replaceAll(before, after));
      if (!changed.includes(file)) {
        changed.push(file);
      }
    }
  }
}

const packagePath = path.join(root, "package.json");
const packageBefore = await readFile(packagePath, "utf8");
const packageAfter = packageBefore.replace(
  `"name": "${PLACEHOLDER_PACKAGE}"`,
  `"name": "${packageName}"`,
);
if (packageAfter === packageBefore) {
  fail(`package.json is not named ${PLACEHOLDER_PACKAGE}; rename it by hand.`);
}

if (!dryRun) {
  for (const file of changed) {
    await writeFile(path.join(root, file), contents.get(file));
  }
  await writeFile(packagePath, packageAfter);
}

console.log(
  `${dryRun ? "Would rename" : "Renamed"} the module to ${moduleId} ("${displayName}"), package ${packageName}.`,
);
for (const file of ["package.json", ...changed.sort()]) {
  console.log(`  ${file}`);
}
console.log(`
Still yours to do:
  1. Run: pnpm verify
  2. Rewrite README.md and CLAUDE.md for your module, and the "description" in
     ekklesia.module.json and package.json.
  3. Replace the example feature (records, the About page, the display, the summary card) with your
     own. Rename the example React components (ExampleApp, ExampleDisplay) as you go, and set
     probe_route in ci/integration.sh to one of your own routes. Its data check knows only the
     example's table: add one for your own (README.md, "Testing inside Ekklesia").
  4. Before the first release, replace the example migration with your own schema's: delete
     drizzle/0000_initial.sql and drizzle/meta/, then run pnpm migration:generate --name=initial
     and write drizzle/meta/_ekklesia.json again. Never edit a migration after it has shipped.
  5. Delete scripts/rename-module.mjs, ci/rename-proof.sh, and the "rename" job in
     .github/workflows/ci.yml. They have done their job.
  6. Name your own maintainer in .github/CODEOWNERS and .github/release-maintainers.txt.
  7. Before the first release, follow "Releasing" in README.md.`);
