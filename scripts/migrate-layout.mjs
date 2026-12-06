#!/usr/bin/env node
/**
 * Reprise des dispositions vers `Layout` (TASK-10).
 *
 *   node scripts/migrate-layout.mjs <dossier>           à blanc : affiche ce qui changerait
 *   node scripts/migrate-layout.mjs <dossier> --write   écrit les notes de type modifiées
 *
 * Sur les notes de type (celles qui ont `Fields`) :
 * - l'ancien `Layout` à jetons (`Version`, entrées `{ id, Kind: prop, Token, Format }`) devient
 *   `Layout: { Header: [...], Footer: [...] }`. L'ordre, la zone et le format sont gardés : une
 *   entrée en liste s'écrit `{ Key, Format: list }`, une entrée en ligne par sa seule clé. Les
 *   jetons de base deviennent `Name`, `Type`, `Parents`, `Enfants` (`base:Children`), `Créé le`,
 *   `Modifié le` ; les jetons de champs sont déjà des clés (TASK-25).
 * - une liste `Header` (version précédente du plugin) devient `Layout.Header`.
 * Un `Layout` au nouveau format n'est plus touché : le script est rejouable. Les notes qui ne
 * sont pas des types gardent leur ancien `Layout`, signalé dans le rapport : la disposition
 * se règle désormais par type. Le reste du frontmatter et le corps restent intacts.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";
import { parseDocument } from "yaml";

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const BASE = { Name: "Name", Type: "Type", Parents: "Parents", Children: "Enfants", "Créé le": "Créé le", "Modifié le": "Modifié le" };
const ZONES = ["Header", "Footer"];

const isLegacy = (layout) =>
  !!layout && typeof layout === "object" && ("Version" in layout || ZONES.some((z) => Array.isArray(layout[z]) && layout[z].some((i) => i && typeof i === "object" && "Token" in i)));

/** Ancien Layout → nouveau ; `warn` reçoit les entrées non reprises. */
export function convertLayout(layout, warn = () => {}) {
  const out = {};
  for (const zone of ZONES) {
    out[zone] = [];
    for (const item of Array.isArray(layout?.[zone]) ? layout[zone] : []) {
      if (!item || typeof item !== "object" || (item.Kind && item.Kind !== "prop") || typeof item.Token !== "string") {
        warn(`${zone} : entrée non reprise (${JSON.stringify(item)}).`);
        continue;
      }
      let key = item.Token.trim();
      if (key.startsWith("base:")) {
        const base = BASE[key.slice(5)];
        if (!base) {
          warn(`${zone} : jeton « ${key} » inconnu, non repris.`);
          continue;
        }
        key = base;
      }
      out[zone].push(item.Format === "list" ? { Key: key, Format: "list" } : key);
    }
  }
  return out;
}

/** Calcule la reprise (chemin → texte) ; renvoie les notes modifiées et le rapport. */
export function migrateLayouts(files) {
  const changed = {};
  const report = { converted: [], fromHeader: [], notTypes: [], warnings: [] };
  for (const [path, text] of Object.entries(files)) {
    const m = FRONTMATTER.exec(text);
    if (!m || !/^(Layout|Header):/m.test(m[1])) continue;
    const doc = parseDocument(m[1]);
    const fm = doc.toJS() ?? {};
    const layout = fm.Layout;
    if (!("Fields" in fm)) {
      if (layout) report.notTypes.push(path);
      continue;
    }
    let touched = false;
    if (isLegacy(layout)) {
      doc.set("Layout", doc.createNode(convertLayout(layout, (w) => report.warnings.push(`${path} : ${w}`))));
      report.converted.push(path);
      touched = true;
    }
    if (Array.isArray(fm.Header)) {
      if (!layout) {
        doc.set("Layout", doc.createNode({ Header: fm.Header.filter((k) => typeof k === "string"), Footer: [] }));
        report.fromHeader.push(path);
      } else report.warnings.push(`${path} : Header retiré, Layout déjà présent gardé.`);
      doc.delete("Header");
      touched = true;
    }
    if (!touched) continue;
    const eol = m[0].includes("\r\n") ? "\r\n" : "\n";
    const yaml = doc.toString({ lineWidth: 0 }).replace(/\n$/, "").split("\n").join(eol);
    changed[path] = `---${eol}${yaml}${eol}---${eol}${text.slice(m[0].length)}`;
  }
  return { files: changed, report };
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
    console.error("Usage : node scripts/migrate-layout.mjs <dossier> [--write]");
    process.exit(2);
  }
  const root = resolvePath(folder);
  const { files, report } = migrateLayouts(readFolder(root));
  console.log(`Dispositions reprises : ${report.converted.length} (ancien Layout), ${report.fromHeader.length} (Header).`);
  for (const p of [...report.converted, ...report.fromHeader]) console.log(`  ${p}`);
  if (report.notTypes.length) {
    console.log(`Notes qui ne sont pas des types, ancien Layout laissé tel quel : ${report.notTypes.length}`);
    for (const p of report.notTypes) console.log(`  ${p}`);
  }
  for (const w of report.warnings) console.log(`! ${w}`);
  if (!write) {
    console.log("Relancer avec --write pour écrire.");
    return;
  }
  for (const [path, text] of Object.entries(files)) writeFileSync(join(root, path), text, "utf8");
  console.log(`${Object.keys(files).length} note(s) écrites.`);
}

if (process.argv[1] && resolvePath(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
