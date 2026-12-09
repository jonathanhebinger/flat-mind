// Build de test versionné, à partir d'une révision git précise (HEAD par défaut) :
//   node scripts/package.mjs [révision]      (ou : npm run package -- [révision])
// La révision est extraite dans un worktree temporaire, donc sans les modifications locales. La
// validation standard y tourne (types, tests, compilation), puis main.js, manifest.json et styles.css
// sont copiés dans release/flat-mind-<version>-<révision>/ avec BUILD.json (révision, date, empreintes).
// Les dépendances sont celles du node_modules local : lancer `npm ci` avant pour suivre package-lock.json.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmdirSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const FILES = ["main.js", "manifest.json", "styles.css"];
const repo = process.cwd();
const git = (args, cwd = repo) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: "inherit", shell: process.platform === "win32" });

const rev = process.argv[2] ?? "HEAD";
const sha = git(["rev-parse", "--verify", `${rev}^{commit}`]);
const short = sha.slice(0, 12);
const date = git(["show", "-s", "--format=%cs", sha]);
if (!existsSync(join(repo, "node_modules"))) {
  console.error("node_modules absent : lancer `npm ci` d'abord.");
  process.exit(1);
}

const work = mkdtempSync(join(tmpdir(), "flat-mind-build-"));
const modules = join(work, "node_modules");
let linked = false;
let status = 0;
try {
  git(["worktree", "add", "--detach", work, sha]);
  symlinkSync(resolve(repo, "node_modules"), modules, "junction");
  linked = true;
  console.log(`Révision ${short} (${date}) extraite dans ${work}`);
  run("npx", ["tsc", "--noEmit"], work);
  run("npx", ["vitest", "run"], work);
  run("node", ["esbuild.config.mjs", "--production"], work);

  const version = JSON.parse(readFileSync(join(work, "manifest.json"), "utf8")).version;
  const out = join(repo, "release", `flat-mind-${version}-${short}`);
  mkdirSync(out, { recursive: true });
  const sha256 = {};
  for (const f of FILES) {
    copyFileSync(join(work, f), join(out, f));
    sha256[f] = createHash("sha256").update(readFileSync(join(out, f))).digest("hex");
  }
  const build = { version, commit: sha, short, date, node: process.version, sha256 };
  writeFileSync(join(out, "BUILD.json"), JSON.stringify(build, null, 2) + "\n");
  console.log(`\nBuild Flat Mind ${version} · ${short} (${date}) → ${out}`);
  for (const f of FILES) console.log(`  ${f}  sha256 ${sha256[f]}`);
} catch (error) {
  console.error(`Échec du build : ${error.message}`);
  status = 1;
} finally {
  // Retirer d'abord le lien vers node_modules (jamais son contenu), puis le worktree.
  if (linked) {
    try {
      unlinkSync(modules);
    } catch {
      rmdirSync(modules);
    }
  }
  if (existsSync(modules)) {
    console.error(`Lien ${modules} non retiré : worktree laissé en place, à supprimer à la main.`);
    status = 1;
  } else {
    git(["worktree", "remove", "--force", work]);
  }
}
process.exit(status);
