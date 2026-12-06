#!/usr/bin/env node
/**
 * Reprise ponctuelle des notes de type historiques vers la convention du README (TASK-25).
 *
 *   node scripts/migrate-legacy-types.mjs <dossier>           à blanc : affiche ce qui changerait
 *   node scripts/migrate-legacy-types.mjs <dossier> --write   écrit les notes de type modifiées
 *
 * Seules les notes de type sont réécrites, et seulement leurs clés `Fields`, `Relations`,
 * `FieldOrder` et les jetons de `Layout` ; le reste du frontmatter et le corps restent intacts.
 * Le plugin ne lit pas l'ancienne structure : ce script n'est pas du code de compatibilité.
 *
 * - `Fields` : `id` et `Options` disparaissent ; `Values`, `Multiple`, `Multiline` et `URL`
 *   passent au premier niveau du champ.
 * - `Relations` : chaque extrémité devient un champ `relation` du type qui la porte, avec la même
 *   clé de valeur, le type cible (`Target`), `Multiple` si la cardinalité est `many` et `Inverse`
 *   quand l'autre extrémité a une clé. Une relation `bidirectional` écrit donc aussi un champ sur
 *   le type cible ; une relation `symmetric` est son propre inverse.
 * - `FieldOrder` donne l'ordre des champs, puis il disparaît avec `Relations`.
 * - `Layout` est conservé pour la reprise de la disposition (TASK-10) ; ses jetons d'anciens
 *   identifiants (`S:fld_statut`, `S:rel_sources:left`…) deviennent les clés des champs.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, join, relative, resolve as resolvePath } from "node:path";
import { fileURLToPath } from "node:url";
import { parse, parseDocument } from "yaml";

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const LINK = /^\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]$/;
const STRINGIFY = { lineWidth: 0 };

function frontmatterOf(text) {
  const m = FRONTMATTER.exec(text);
  if (!m) return null;
  try {
    const fm = parse(m[1]);
    return fm && typeof fm === "object" && !Array.isArray(fm) ? fm : null;
  } catch {
    return null;
  }
}

const isObject = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const nonEmpty = (v) => typeof v === "string" && v.trim() !== "";

/** Résout `[[Lien|alias]]` (ou un chemin) vers le chemin d'une note du dossier, par nom de fichier. */
function makeResolver(paths) {
  const byName = new Map();
  for (const p of paths) {
    const name = basename(p, ".md");
    if (!byName.has(name)) byName.set(name, p);
  }
  return (raw) => {
    if (!nonEmpty(raw)) return null;
    const m = LINK.exec(raw.trim());
    const target = (m ? m[1] : raw).trim().replace(/\.md$/, "");
    return byName.get(basename(target)) ?? (paths.includes(`${target}.md`) ? `${target}.md` : null);
  };
}

/** Champ simple historique → champ de la convention. Renvoie null s'il n'a pas de clé. */
function convertField(raw) {
  if (!isObject(raw) || !nonEmpty(raw.Key)) return null;
  const options = isObject(raw.Options) ? raw.Options : {};
  const pick = (k) => (raw[k] !== undefined ? raw[k] : options[k]);
  const out = { Key: raw.Key, Name: nonEmpty(raw.Name) ? raw.Name : raw.Key, Type: raw.Type ?? "text" };
  if (pick("Multiple") === true) out.Multiple = true;
  if (pick("Multiline") === true) out.Multiline = true;
  if (pick("URL") === true) out.URL = true;
  const values = pick("Values");
  if (Array.isArray(values)) out.Values = [...values];
  for (const [k, v] of Object.entries(raw)) {
    if (!["id", "Key", "Name", "Type", "Options", "Multiple", "Multiline", "URL", "Values"].includes(k)) out[k] = v;
  }
  return out;
}

function relationField(side, target, inverseKey) {
  const out = { Key: side.Key, Name: nonEmpty(side.Name) ? side.Name : side.Key, Type: "relation" };
  if (side.Cardinality === "many") out.Multiple = true;
  out.Target = target;
  if (nonEmpty(inverseKey)) out.Inverse = inverseKey;
  return out;
}

const isLegacy = (fm) =>
  fm.Relations !== undefined ||
  fm.FieldOrder !== undefined ||
  (Array.isArray(fm.Fields) && fm.Fields.some((f) => isObject(f) && (f.id !== undefined || f.Options !== undefined)));

/**
 * Calcule la reprise sur un ensemble de notes (chemin → texte). Pure : renvoie le texte des notes
 * de type modifiées et un rapport, sans rien écrire.
 */
export function migrateVault(files) {
  const paths = Object.keys(files).filter((p) => p.endsWith(".md"));
  const resolve = makeResolver(paths);
  const types = new Map();
  for (const path of paths) {
    const fm = frontmatterOf(files[path]);
    if (fm && (fm.Fields !== undefined || fm.Relations !== undefined)) types.set(path, fm);
  }
  const legacy = [...types].filter(([, fm]) => isLegacy(fm)).map(([p]) => p);

  /** Par type porteur : entrées { token, field, rank } ; jetons historiques → clé. */
  const entries = new Map();
  const tokens = new Map();
  const warnings = new Map();
  const warn = (path, text) => warnings.set(path, [...(warnings.get(path) ?? []), text]);
  const add = (owner, token, field, rank, declaredIn) => {
    if (!owner || !types.has(owner)) {
      warn(declaredIn, `« ${field.Name} » : type porteur introuvable, champ non repris.`);
      return;
    }
    if (!entries.has(owner)) entries.set(owner, []);
    entries.get(owner).push({ token, field, rank });
    if (token) tokens.set(token, field.Key);
  };

  for (const path of legacy) {
    const fm = types.get(path);
    const id = fm.id === undefined || fm.id === null ? basename(path, ".md") : String(fm.id);
    (Array.isArray(fm.Fields) ? fm.Fields : []).forEach((raw, i) => {
      const field = convertField(raw);
      if (!field) return warn(path, `Champ n°${i + 1} sans clé, non repris.`);
      add(path, isObject(raw) && raw.id !== undefined ? `${id}:${raw.id}` : null, field, [0, path, i], path);
    });
    (Array.isArray(fm.Relations) ? fm.Relations : []).forEach((rel, i) => {
      if (!isObject(rel)) return warn(path, `Relation n°${i + 1} illisible, non reprise.`);
      const token = (side) => `${id}:${rel.id}:${side}`;
      if (rel.Mode === "symmetric") {
        const e = rel.Endpoint;
        if (!isObject(e) || !nonEmpty(e.Key)) return warn(path, `Relation ${rel.id} : extrémité sans clé, non reprise.`);
        add(resolve(e.Type) ?? path, token("endpoint"), relationField(e, e.Type, e.Key), [1, path, i], path);
        return;
      }
      const left = rel.Left;
      const right = rel.Right;
      if (!isObject(left) || !isObject(right)) return warn(path, `Relation ${rel.id} : Left ou Right absent, non reprise.`);
      if (rel.Mode !== "directed" && rel.Mode !== "bidirectional") warn(path, `Relation ${rel.id} : mode « ${rel.Mode} » inconnu, traité comme bidirectional.`);
      const both = nonEmpty(left.Key) && nonEmpty(right.Key);
      if (nonEmpty(left.Key)) {
        add(resolve(left.Type) ?? path, token("left"), relationField(left, right.Type, both ? right.Key : null), [1, path, i], path);
      }
      if (nonEmpty(right.Key)) {
        add(resolve(right.Type), token("right"), relationField(right, left.Type, both ? left.Key : null), [2, path, i], path);
      }
    });
  }

  const changed = {};
  const report = [];
  for (const path of legacy) {
    const fm = types.get(path);
    const order = (Array.isArray(fm.FieldOrder) ? fm.FieldOrder : []).map(String);
    const position = (e) => (e.token && order.includes(e.token) ? order.indexOf(e.token) : order.length);
    const compare = (a, b) => {
      const d = position(a) - position(b);
      if (d) return d;
      for (let k = 0; k < 3; k++) {
        if (a.rank[k] < b.rank[k]) return -1;
        if (a.rank[k] > b.rank[k]) return 1;
      }
      return 0;
    };
    const fields = [];
    const keys = new Set();
    for (const e of [...(entries.get(path) ?? [])].sort(compare)) {
      if (keys.has(e.field.Key)) {
        warn(path, `Clé « ${e.field.Key} » déclarée deux fois : seule la première est reprise.`);
        continue;
      }
      keys.add(e.field.Key);
      fields.push(e.field);
    }
    for (const t of order) if (!tokens.has(t)) warn(path, `FieldOrder : « ${t} » ne correspond à aucun champ.`);
    changed[path] = rewrite(files[path], fields, tokens, (t) => warn(path, `Layout : jeton « ${t} » inconnu, laissé tel quel.`));
    report.push({ path, fields: fields.map((f) => f.Key), warnings: warnings.get(path) ?? [] });
  }
  // Un type moderne qui reçoit l'extrémité d'une relation historique (cas rare) : signalé seulement.
  for (const [owner, list] of entries) {
    if (!legacy.includes(owner)) warn(owner, `${list.length} champ(s) à ajouter à la main : le type n'est pas au format historique.`);
  }
  for (const [path, list] of warnings) {
    if (!legacy.includes(path)) report.push({ path, fields: [], warnings: list });
  }
  const relationsOf = new Map();
  for (const path of types.keys()) {
    const fm = changed[path] ? frontmatterOf(changed[path]) : types.get(path);
    relationsOf.set(path, (Array.isArray(fm?.Fields) ? fm.Fields : []).filter((f) => isObject(f) && f.Type === "relation"));
  }
  const linked = linkBareNames(files, types, relationsOf, resolve);
  Object.assign(changed, linked.files);
  const merged = { ...files, ...changed };
  return { files: changed, report, linked: linked.done, fiches: checkFiches(merged, types, relationsOf, resolve) };
}

const typeOfNote = (fm, resolve) => (fm ? resolve(Array.isArray(fm.Type) ? fm.Type[0] : fm.Type) : null);
const asList = (v) => (Array.isArray(v) ? v : v === null || v === undefined || v === "" ? [] : [v]);
const isLink = (v) => typeof v === "string" && LINK.test(v.trim());

/**
 * L'ancien plugin résolvait une valeur de relation écrite en nom simple (« Mao ») par le nom de la
 * note. La convention veut un lien : une valeur simple devient `[[fichier|valeur]]` quand une
 * seule note du type cible porte ce nom (Name, alias ou titre du fichier). Sinon elle reste telle
 * quelle et figure dans le contrôle.
 */
function linkBareNames(files, types, relationsOf, resolve) {
  const notes = [];
  for (const [path, text] of Object.entries(files)) {
    if (types.has(path)) continue;
    const fm = frontmatterOf(text);
    if (!fm) continue;
    const base = basename(path, ".md");
    const title = base.includes(" · ") ? base.slice(0, base.lastIndexOf(" · ")) : base;
    const names = new Set([title, ...(nonEmpty(fm.Name) ? [fm.Name] : []), ...asList(fm.aliases).filter(nonEmpty)].map((n) => n.trim()));
    notes.push({ path, fm, names, type: typeOfNote(fm, resolve) });
  }
  const files_ = {};
  const done = [];
  for (const note of notes) {
    const replacements = [];
    for (const field of relationsOf.get(note.type) ?? []) {
      const target = resolve(field.Target);
      for (const value of asList(note.fm[field.Key])) {
        if (!nonEmpty(value) || isLink(value)) continue;
        const matches = notes.filter((n) => n.names.has(value.trim()) && (!target || n.type === target));
        if (matches.length !== 1) continue;
        const link = `[[${basename(matches[0].path, ".md")}|${value.trim()}]]`;
        replacements.push({ key: field.Key, value, link });
        done.push({ path: note.path, key: field.Key, value, link });
      }
    }
    if (!replacements.length) continue;
    const text = files[note.path];
    const m = FRONTMATTER.exec(text);
    const eol = m[0].includes("\r\n") ? "\r\n" : "\n";
    const doc = parseDocument(m[1]);
    for (const r of replacements) {
      const node = doc.get(r.key, true);
      if (node && Array.isArray(node.items)) {
        node.items = node.items.map((item) => (item?.value === r.value ? doc.createNode(r.link) : item));
      } else {
        doc.set(r.key, doc.createNode([r.link]));
      }
    }
    const yaml = doc.toString(STRINGIFY).replace(/\n$/, "").split("\n").join(eol);
    files_[note.path] = `---${eol}${yaml}${eol}---${eol}${text.slice(m[0].length)}`;
  }
  return { files: files_, done };
}

/**
 * Contrôle des fiches après reprise, sans rien écrire : valeurs de relation qui ne sont pas un
 * lien résolu, et liens dont l'inverse manque sur la cible (l'ancien plugin pouvait le calculer
 * sans l'écrire ; « Réparer les relations inverses » l'écrit).
 */
function checkFiches(files, types, relationsOf, resolve) {
  const unresolved = [];
  const missingInverse = [];
  for (const [path, text] of Object.entries(files)) {
    if (types.has(path)) continue;
    const fm = frontmatterOf(text);
    for (const field of relationsOf.get(typeOfNote(fm, resolve)) ?? []) {
      for (const value of asList(fm[field.Key])) {
        const target = isLink(value) ? resolve(value) : null;
        if (!target) {
          unresolved.push({ path, key: field.Key, value });
          continue;
        }
        if (!nonEmpty(field.Inverse)) continue;
        const back = asList(frontmatterOf(files[target] ?? "")?.[field.Inverse]).map((v) => (isLink(v) ? resolve(v) : null));
        if (!back.includes(path)) missingInverse.push({ path, key: field.Key, target, inverse: field.Inverse });
      }
    }
  }
  return { unresolved, missingInverse };
}

function rewrite(text, fields, tokens, onUnknown) {
  const m = FRONTMATTER.exec(text);
  const eol = m[0].includes("\r\n") ? "\r\n" : "\n";
  const doc = parseDocument(m[1]);
  doc.set("Fields", doc.createNode(fields));
  doc.delete("Relations");
  doc.delete("FieldOrder");
  for (const zone of ["Header", "Footer", "Hidden"]) {
    const list = doc.getIn(["Layout", zone]);
    if (!list || !Array.isArray(list.items)) continue;
    for (const item of list.items) {
      const token = item?.get?.("Token");
      if (typeof token !== "string" || token.startsWith("base:")) continue;
      if (tokens.has(token)) item.set("Token", tokens.get(token));
      else if (![...tokens.values()].includes(token)) onUnknown(token);
    }
  }
  const yaml = doc.toString(STRINGIFY).replace(/\n$/, "").split("\n").join(eol);
  return `---${eol}${yaml}${eol}---${eol}${text.slice(m[0].length)}`;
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
    console.error("Usage : node scripts/migrate-legacy-types.mjs <dossier> [--write]");
    process.exit(2);
  }
  const root = resolvePath(folder);
  const { files, report, linked, fiches } = migrateVault(readFolder(root));
  for (const line of report) {
    console.log(`\n${line.path}`);
    if (line.fields.length) console.log(`  Fields : ${line.fields.join(", ")}`);
    for (const w of line.warnings) console.log(`  ! ${w}`);
  }
  console.log(`\nValeurs en nom simple converties en lien : ${linked.length}`);
  for (const l of linked) console.log(`  ${l.path} · ${l.key} : ${JSON.stringify(l.value)} → ${l.link}`);
  console.log(`\nValeurs de relation non résolues (laissées telles quelles) : ${fiches.unresolved.length}`);
  for (const u of fiches.unresolved) console.log(`  ${u.path} · ${u.key} : ${JSON.stringify(u.value)}`);
  console.log(`Inverses absents sur la cible (« Réparer les relations inverses » les écrit) : ${fiches.missingInverse.length}`);
  for (const m of fiches.missingInverse) console.log(`  ${m.path} · ${m.key} → ${m.target} · ${m.inverse}`);
  const count = Object.keys(files).length;
  if (!write) {
    console.log(`\n${count} note(s) à reprendre. Relancer avec --write pour écrire.`);
    return;
  }
  for (const [path, text] of Object.entries(files)) writeFileSync(join(root, path), text, "utf8");
  console.log(`\n${count} note(s) écrites.`);
}

if (process.argv[1] && resolvePath(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
