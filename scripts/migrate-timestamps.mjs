#!/usr/bin/env node
/**
 * Reprise ponctuelle des horodatages écrits avant TASK-11 (heure locale à la minute,
 * `2026-12-06T11:55`) vers des instants ISO 8601 UTC (`2026-12-06T10:55:00Z`).
 *
 *   node scripts/migrate-timestamps.mjs <dossier>           à blanc : affiche ce qui changerait
 *   node scripts/migrate-timestamps.mjs <dossier> --write   écrit les notes modifiées
 *
 * Seules les valeurs de `Créé le` et de `Modifié le` au format local `AAAA-MM-JJTHH:mm` sont
 * converties, en les lisant dans le fuseau horaire de la machine qui lance le script (celui
 * du plugin qui les a écrites). Les autres valeurs, le reste du frontmatter et le corps restent
 * intacts. Rejouable : un instant déjà en UTC n'est plus touché.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";
import { isScalar, isSeq, parseDocument } from "yaml";

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const LOCAL_MINUTE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const KEYS = ["Créé le", "Modifié le"];

/** `2026-12-06T11:55` lu en heure locale → `2026-12-06T10:55:00Z` ; null si la valeur n'est pas à reprendre. */
export function toInstant(value) {
  if (typeof value !== "string") return null;
  const m = LOCAL_MINUTE.exec(value.trim());
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** Calcule la reprise (chemin → texte) ; renvoie les notes modifiées et le nombre de valeurs converties. */
export function migrateTimestamps(files) {
  const changed = {};
  let values = 0;
  for (const [path, text] of Object.entries(files)) {
    const m = FRONTMATTER.exec(text);
    if (!m || !KEYS.some((k) => m[1].includes(k))) continue;
    const doc = parseDocument(m[1]);
    let touched = false;
    const convert = (node) => {
      if (!isScalar(node)) return;
      const next = toInstant(node.value);
      if (next) {
        node.value = next;
        values++;
        touched = true;
      }
    };
    for (const key of KEYS) {
      const node = doc.get(key, true);
      if (isSeq(node)) node.items.forEach(convert);
      else convert(node);
    }
    if (!touched) continue;
    const eol = m[0].includes("\r\n") ? "\r\n" : "\n";
    const yaml = doc.toString({ lineWidth: 0 }).replace(/\n$/, "").split("\n").join(eol);
    changed[path] = `---${eol}${yaml}${eol}---${eol}${text.slice(m[0].length)}`;
  }
  return { files: changed, values };
}

function readFolder(root) {
  const files = {};
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (name.startsWith(".")) continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith(".md")) files[relative(root, full).replace(/\\/g, "/")] = readFileSync(full, "utf8");
    }
  };
  walk(root);
  return files;
}

function main(argv) {
  const write = argv.includes("--write");
  const folder = argv.find((a) => !a.startsWith("--"));
  if (!folder || !existsSync(folder)) {
    console.error("Usage : node scripts/migrate-timestamps.mjs <dossier> [--write]");
    process.exit(2);
  }
  const root = resolvePath(folder);
  const { files, values } = migrateTimestamps(readFolder(root));
  const count = Object.keys(files).length;
  console.log(`${values} horodatage(s) dans ${count} note(s), lus dans le fuseau ${Intl.DateTimeFormat().resolvedOptions().timeZone}.`);
  if (!write) {
    console.log("Relancer avec --write pour écrire.");
    return;
  }
  for (const [path, text] of Object.entries(files)) writeFileSync(join(root, path), text, "utf8");
  console.log(`${count} note(s) écrites.`);
}

if (process.argv[1] && resolvePath(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
