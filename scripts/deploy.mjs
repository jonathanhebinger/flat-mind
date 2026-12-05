// Copie le plugin construit dans le dossier plugin d'un coffre de test.
// Destination : variable FLAT_MIND_PLUGIN_DIR, sinon "pluginDir" dans deploy.local.json (non versionné).
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

let target = process.env.FLAT_MIND_PLUGIN_DIR;
if (!target && existsSync("deploy.local.json")) {
  target = JSON.parse(readFileSync("deploy.local.json", "utf8")).pluginDir;
}
if (!target) {
  console.error(
    "Destination inconnue : définir FLAT_MIND_PLUGIN_DIR ou créer deploy.local.json avec {\"pluginDir\": \"<coffre>/.obsidian/plugins/flat-mind\"}.",
  );
  process.exit(1);
}
mkdirSync(target, { recursive: true });
for (const file of ["main.js", "manifest.json", "styles.css"]) {
  copyFileSync(file, join(target, file));
  console.log(`${file} -> ${join(target, file)}`);
}
