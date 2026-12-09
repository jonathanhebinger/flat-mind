// Prépare la publication d'une release à partir d'un build de recette (scripts/package.mjs), sans
// rien publier : vérifie le build, puis rassemble les fichiers et les notes dans release/publish-<version>/
// et affiche les commandes à lancer à la main (tag, envoi, release GitHub).
//   node scripts/release.mjs release/flat-mind-<version>-<révision> [--draft]
// --draft accepte des notes de version encore marquées « À COMPLÉTER » (essai de la procédure).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const ASSETS = ["main.js", "manifest.json", "styles.css"];
const TODO = "À COMPLÉTER";

/**
 * Contrôles d'un build avant publication. Renvoie la liste des problèmes (vide si tout va bien).
 * `git` exécute une commande git dans le dépôt et renvoie sa sortie, ou null en cas d'échec.
 */
export function checkRelease(buildDir, repo, git, { draft = false } = {}) {
  const problems = [];
  const buildFile = join(buildDir, "BUILD.json");
  if (!existsSync(buildFile)) return [`${buildFile} absent : construire avec scripts/package.mjs.`];
  const build = JSON.parse(readFileSync(buildFile, "utf8"));
  for (const f of ASSETS) {
    const path = join(buildDir, f);
    if (!existsSync(path)) {
      problems.push(`${f} absent du build.`);
      continue;
    }
    const sum = createHash("sha256").update(readFileSync(path)).digest("hex");
    if (sum !== build.sha256?.[f]) problems.push(`${f} ne correspond plus à l'empreinte de BUILD.json.`);
  }
  if (!existsSync(join(buildDir, "manifest.json"))) return problems;
  const manifest = JSON.parse(readFileSync(join(buildDir, "manifest.json"), "utf8"));
  const version = manifest.version;
  if (version !== build.version) problems.push(`Version du manifeste ${version} ≠ version du build ${build.version}.`);
  if (!/^\d+\.\d+\.\d+$/.test(version)) problems.push(`Version « ${version} » : attendu x.y.z, qui sert aussi de nom de tag.`);
  // Le manifeste publié est celui de la révision construite, et versions.json y déclare cette version.
  const committed = git(["show", `${build.commit}:manifest.json`]);
  if (committed === null) problems.push(`Révision ${build.commit} introuvable dans le dépôt.`);
  else if (JSON.stringify(JSON.parse(committed)) !== JSON.stringify(manifest)) problems.push("manifest.json du build ≠ manifest.json de la révision.");
  const versions = git(["show", `${build.commit}:versions.json`]);
  const minApp = versions === null ? undefined : JSON.parse(versions)[version];
  if (minApp !== manifest.minAppVersion) problems.push(`versions.json de la révision : ${version} → ${minApp ?? "absent"}, attendu ${manifest.minAppVersion}.`);
  // Un tag existant doit désigner la même révision.
  const tagged = git(["rev-parse", "--verify", "--quiet", `refs/tags/${version}^{commit}`]);
  if (tagged && tagged !== build.commit) problems.push(`Le tag ${version} existe déjà sur ${tagged.slice(0, 12)}, pas sur ${build.short}.`);
  // Notes de version : présentes, et complètes hors essai.
  const notesPath = join(repo, "docs", "releases", `${version}.md`);
  if (!existsSync(notesPath)) problems.push(`Notes de version absentes : docs/releases/${version}.md.`);
  else if (!draft) {
    const open = readFileSync(notesPath, "utf8").split("\n").filter((l) => l.includes(TODO) && !l.trimStart().startsWith("<!--") && !l.includes("scripts/release.mjs"));
    if (open.length) problems.push(`Notes de version incomplètes (${open.length} ligne(s) « ${TODO} »).`);
  }
  return problems;
}

function main() {
  const args = process.argv.slice(2);
  const draft = args.includes("--draft");
  const dir = args.find((a) => !a.startsWith("--"));
  if (!dir) {
    console.error("Usage : node scripts/release.mjs release/flat-mind-<version>-<révision> [--draft]");
    process.exit(1);
  }
  const repo = process.cwd();
  const git = (a) => {
    try {
      return execFileSync("git", a, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    } catch {
      return null;
    }
  };
  const buildDir = resolve(dir);
  const problems = checkRelease(buildDir, repo, git, { draft });
  if (problems.length) {
    console.error("Publication non préparée :\n" + problems.map((p) => `- ${p}`).join("\n"));
    process.exit(1);
  }
  const build = JSON.parse(readFileSync(join(buildDir, "BUILD.json"), "utf8"));
  const out = join(repo, "release", `publish-${build.version}${draft ? "-brouillon" : ""}`);
  mkdirSync(out, { recursive: true });
  for (const f of [...ASSETS, "BUILD.json"]) copyFileSync(join(buildDir, f), join(out, f));
  writeFileSync(join(out, "NOTES.md"), readFileSync(join(repo, "docs", "releases", `${build.version}.md`), "utf8"));
  console.log(`Fichiers de la release ${build.version} (révision ${build.short}) prêts dans ${out}${draft ? " — BROUILLON, ne pas publier" : ""}.`);
  console.log("\nÀ lancer à la main, après accord, pour publier :");
  console.log(`  git tag -a ${build.version} ${build.commit} -m "Flat Mind ${build.version}"`);
  console.log(`  git push origin ${build.version}`);
  console.log(
    `  Sur GitHub (Releases → Draft a new release) : tag ${build.version}, titre « Flat Mind ${build.version} », texte de NOTES.md, fichiers joints ${[...ASSETS, "BUILD.json"].join(", ")}.`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
