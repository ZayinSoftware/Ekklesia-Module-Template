// Writes this module's version to the three places that state it: package.json,
// ekklesia.module.json, and src/version.ts. Ekklesia refuses a package in which they differ.
//
// For trying a package under another version on your own computer. main always states
// 0.0.0-development, and a release needs none of this: its workflow writes the version itself.
//
//   pnpm version:set 0.2.0
//   pnpm version:set 0.0.0-development      (put main's back)
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const version = process.argv[2];

// A release version, or a pre-release of one (`1.4.0`, `1.4.0-rc.1`). No build metadata, no `v`.
if (!version || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z]+(?:\.[0-9A-Za-z]+)*)?$/u.test(version)) {
  console.error("version:set: give one version, such as 0.2.0 or 0.2.0-rc.1.");
  process.exit(1);
}

const targets = [
  ["package.json", /^(\s*"version": ")[^"]+(")/mu],
  ["ekklesia.module.json", /^(\s*"version": ")[^"]+(")/mu],
  ["src/version.ts", /^(export const MODULE_VERSION = ")[^"]+(";)/mu],
];

const updates = [];
for (const [relative, pattern] of targets) {
  const file = path.join(root, relative);
  const before = await readFile(file, "utf8");
  if (!pattern.test(before)) {
    console.error(`version:set: ${relative} does not state a version where one is expected.`);
    process.exit(1);
  }
  updates.push([file, before.replace(pattern, `$1${version}$2`)]);
}
// Nothing is written unless every file can be.
for (const [file, contents] of updates) {
  await writeFile(file, contents);
}
console.log(
  `version:set: ${targets.map(([relative]) => relative).join(", ")} now state ${version}.`,
);
