#!/usr/bin/env node
/**
 * Reprise de `Créé le` et de `Modifié le` vers des dates civiles `AAAA-MM-JJ` (TASK-27).
 *
 *   node scripts/migrate-timestamps.mjs <dossier>                    à blanc : affiche ce qui changerait
 *   node scripts/migrate-timestamps.mjs <dossier> --write            écrit les notes modifiées
 *   node scripts/migrate-timestamps.mjs <dossier> --tz Europe/Paris  fuseau des instants UTC
 *
 * Un instant UTC (`2026-12-05T23:30:00Z`, écrit par TASK-11) devient le jour civil du fuseau
 * local, celui de la machine par défaut : `2026-12-06` à Paris. Une date-heure locale
 * (`2026-12-06T11:55`, écrite avant TASK-11) garde son jour. Chaque entrée reste à sa place :
 * ordre et nombre inchangés, même quand plusieurs tombent le même jour. Les autres valeurs,
 * le reste du frontmatter et le corps restent intacts. Rejouable : une date n'est plus touchée.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";
import { isScalar, isSeq, parseDocument } from "yaml";

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const LOCAL_DATETIME = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/;
const ZONED = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/i;
const KEYS = ["Créé le", "Modifié le"];

export const localZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Jour civil d'une valeur à reprendre dans `timeZone` ; null si elle est déjà une date ou n'est pas reconnue. */
export function toDay(value, timeZone = localZone()) {
  if (typeof value !== "string") return null;
  const v = value.trim();
  const local = LOCAL_DATETIME.exec(v);
  if (local) return local[1];
  if (!ZONED.test(v)) return null;
  const at = new Date(v);
  if (isNaN(at.getTime())) return null;
  // en-CA : AAAA-MM-JJ.
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** Calcule la reprise (chemin → texte) ; renvoie les notes modifiées et le nombre de valeurs converties. */
export function migrateTimestamps(files, timeZone = localZone()) {
  const changed = {};
  let values = 0;
  for (const [path, text] of Object.entries(files)) {
    const m = FRONTMATTER.exec(text);
    if (!m || !KEYS.some((k) => m[1].includes(k))) continue;
    const doc = parseDocument(m[1]);
    let touched = false;
    const convert = (node) => {
      if (!isScalar(node)) return;
      const next = toDay(node.value, timeZone);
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
  const tzIndex = argv.indexOf("--tz");
  const timeZone = tzIndex >= 0 ? argv[tzIndex + 1] : localZone();
  const folder = argv.find((a, i) => !a.startsWith("--") && (tzIndex < 0 || i !== tzIndex + 1));
  if (!folder || !existsSync(folder) || !timeZone) {
    console.error("Usage : node scripts/migrate-timestamps.mjs <dossier> [--write] [--tz <fuseau>]");
    process.exit(2);
  }
  const root = resolvePath(folder);
  const { files, values } = migrateTimestamps(readFolder(root), timeZone);
  const count = Object.keys(files).length;
  console.log(`${values} horodatage(s) dans ${count} note(s) ramenés au jour civil du fuseau ${timeZone}.`);
  if (!write) {
    console.log("Relancer avec --write pour écrire.");
    return;
  }
  for (const [path, text] of Object.entries(files)) writeFileSync(join(root, path), text, "utf8");
  console.log(`${count} note(s) écrites.`);
}

if (process.argv[1] && resolvePath(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
