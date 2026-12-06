#!/usr/bin/env node
/**
 * Reprise ponctuelle des notes de jour écrites selon l'ancienne convention
 * `☀️ Journal/<année>/<année-mois>/<date>.md`, sans `Période` ni `Début` (TASK-14).
 *
 *   node scripts/migrate-journal.mjs "<coffre>/Flat Mind" ["☀️ Journal"]           à blanc
 *   node scripts/migrate-journal.mjs "<coffre>/Flat Mind" ["☀️ Journal"] --write   écrit
 *
 * Une note du dossier du journal (sous-dossiers compris) est une ancienne note de jour si elle
 * n'a pas de `Période` et que son `Name`, ou sans `Name` le titre de son fichier, est une date
 * `AAAA-MM-JJ`. La reprise ajoute `Période: Jour`, `Début` et `Fin`, et ramène le fichier à la
 * racine du dossier du journal sous le même nom : les liens, qui visent le nom du fichier,
 * restent valides. Le corps et les autres propriétés ne changent pas.
 *
 * Rien n'est écrit pour une date revendiquée par plusieurs notes (anciennes ou déjà reprises),
 * ni pour un fichier dont le nom est déjà pris à la racine : ces cas sont signalés.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";
import { parse, parseDocument } from "yaml";

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

function frontmatterOf(text) {
  const m = FRONTMATTER.exec(text);
  if (!m) return {};
  try {
    const fm = parse(m[1]);
    return fm && typeof fm === "object" && !Array.isArray(fm) ? fm : {};
  } catch {
    return null;
  }
}

function validDay(text) {
  const m = DAY.exec(text);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? text : null;
}

const titleOf = (path) => {
  const base = path.split("/").pop().replace(/\.md$/, "");
  return base.includes(" · ") ? base.slice(0, base.lastIndexOf(" · ")) : base;
};

/** Ajoute la période au frontmatter (créé s'il manque), sans toucher au reste. */
function withPeriod(text, day) {
  const m = FRONTMATTER.exec(text);
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const doc = parseDocument(m ? m[1] : "");
  doc.set("Période", "Jour");
  doc.set("Début", day);
  doc.set("Fin", day);
  const yaml = doc.toString({ lineWidth: 0 }).replace(/\n$/, "").split("\n").join(eol);
  return `---${eol}${yaml}${eol}---${eol}${m ? text.slice(m[0].length) : text}`;
}

/**
 * Calcule la reprise sur les notes du dossier du journal (chemin relatif au dossier Flat Mind →
 * texte). Pure : renvoie les écritures prévues et les cas signalés.
 */
export function planJournal(files, journalFolder = "☀️ Journal") {
  const inJournal = Object.keys(files).filter((p) => p.startsWith(journalFolder + "/") && p.endsWith(".md"));
  const claims = new Map();
  const legacy = [];
  const unreadable = [];
  for (const path of inJournal) {
    const fm = frontmatterOf(files[path]);
    if (fm === null) {
      unreadable.push(path);
      continue;
    }
    if (fm["Période"] !== undefined && fm["Période"] !== null) {
      if (/^jour$/i.test(String(fm["Période"])) && typeof fm["Début"] === "string") {
        claims.set(fm["Début"], [...(claims.get(fm["Début"]) ?? []), path]);
      }
      continue;
    }
    // Le Name fait foi quand il existe ; sinon le titre du fichier.
    const day = validDay(typeof fm.Name === "string" ? fm.Name.trim() : titleOf(path));
    if (!day) continue;
    legacy.push({ path, day });
    claims.set(day, [...(claims.get(day) ?? []), path]);
  }
  const conflicts = [...claims].filter(([, paths]) => paths.length > 1).map(([day, paths]) => ({ day, paths }));
  const blocked = new Set(conflicts.flatMap((c) => c.paths));
  const taken = new Set(inJournal);
  const moves = [];
  const clashes = [];
  for (const { path, day } of legacy) {
    if (blocked.has(path)) continue;
    const target = `${journalFolder}/${path.split("/").pop()}`;
    if (target !== path && taken.has(target)) {
      clashes.push({ path, target });
      continue;
    }
    taken.add(target);
    moves.push({ from: path, to: target, day, text: withPeriod(files[path], day) });
  }
  return { moves, conflicts, clashes, unreadable };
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
  const [folder, journal = "☀️ Journal"] = argv.filter((a) => !a.startsWith("--"));
  if (!folder || !existsSync(folder)) {
    console.error('Usage : node scripts/migrate-journal.mjs "<coffre>/Flat Mind" ["☀️ Journal"] [--write]');
    process.exit(2);
  }
  const root = resolvePath(folder);
  const { moves, conflicts, clashes, unreadable } = planJournal(readFolder(root), journal);
  for (const m of moves) console.log(`${m.from}${m.from === m.to ? "" : ` → ${m.to}`} : Période Jour, ${m.day}`);
  for (const c of conflicts) console.log(`! ${c.day} revendiqué par plusieurs notes, rien n'est écrit :\n    ${c.paths.join("\n    ")}`);
  for (const c of clashes) console.log(`! ${c.path} : « ${c.target} » existe déjà, rien n'est écrit.`);
  for (const p of unreadable) console.log(`! ${p} : frontmatter illisible, ignoré.`);
  if (!write) {
    console.log(`\n${moves.length} note(s) de jour à reprendre. Relancer avec --write pour écrire.`);
    return;
  }
  for (const m of moves) {
    writeFileSync(join(root, m.from), m.text, "utf8");
    if (m.from !== m.to) {
      mkdirSync(dirname(join(root, m.to)), { recursive: true });
      renameSync(join(root, m.from), join(root, m.to));
    }
  }
  console.log(`\n${moves.length} note(s) de jour reprises.`);
}

if (process.argv[1] && resolvePath(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
