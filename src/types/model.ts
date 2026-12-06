import { toList } from "../core/links";

/** Types de champs de la convention (README, « Types de champs »). */
export type FieldKind = "bool" | "number" | "text" | "date" | "datetime" | "time" | "select" | "relation";

export const FIELD_KINDS: { kind: FieldKind; label: string }[] = [
  { kind: "text", label: "Texte" },
  { kind: "number", label: "Nombre" },
  { kind: "bool", label: "Booléen" },
  { kind: "date", label: "Date" },
  { kind: "datetime", label: "Date et heure" },
  { kind: "time", label: "Heure" },
  { kind: "select", label: "Sélection" },
  { kind: "relation", label: "Relation" },
];

const KINDS = new Set<string>(FIELD_KINDS.map((k) => k.kind));

export function isFieldKind(raw: unknown): raw is FieldKind {
  return typeof raw === "string" && KINDS.has(raw);
}

/** Définition d'un champ, lue dans `Fields` d'une note de type. */
export interface FieldDef {
  /** Clé YAML de la valeur dans les fiches : identité stable du champ. */
  key: string;
  /** Identique à `key` ; sert de référence au champ dans les réglages. */
  token: string;
  name: string;
  kind: FieldKind;
  /** Plusieurs valeurs. Une relation s'écrit toujours en liste, limitée à un lien sans `Multiple`. */
  multiple: boolean;
  /** Texte : saisie sur plusieurs lignes. */
  multiline: boolean;
  /** Texte : lien externe. */
  url: boolean;
  /** Sélection : choix autorisés. */
  options: string[];
  /** Relation : lien brut et chemin résolu du type cible. */
  targetRaw: unknown;
  targetPath: string | null;
  /** Relation : clé du champ inverse sur le type cible, ou null. */
  inverse: string | null;
  /** Note de type qui déclare le champ. */
  ownerPath: string;
}

export interface TypeDef {
  path: string;
  name: string;
  extendsRaw: unknown;
  extendsPath: string | null;
  fields: FieldDef[];
  /** Disposition de la note (en-tête et pied), ou null si le type n'en déclare pas. */
  layout: Layout | null;
  templateRaw: unknown;
  errors: string[];
}

export interface ResolvedType {
  def: TypeDef;
  /** Le type puis ses ancêtres. */
  chain: TypeDef[];
  /** Champs hérités d'abord, puis ceux du type, dans l'ordre de `Fields`. */
  fields: FieldDef[];
  /** Disposition du type, sinon celle de l'ancêtre le plus proche ; clés inconnues retirées. */
  layout: Layout;
  layoutOwner: TypeDef | null;
  templateRaw: unknown;
  templateOwner: TypeDef | null;
  errors: string[];
}

export interface TypeInput {
  path: string;
  frontmatter?: Record<string, unknown>;
}

type Resolver = (value: unknown, sourcePath: string) => string | null;

/** Clés réservées des fiches, fournies par le plugin. */
export const RESERVED_NOTE_KEYS = [
  "id",
  "Name",
  "Type",
  "Parents",
  "aliases",
  "ShowAtRoot",
  "HiddenInTree",
  "Créé le",
  "Modifié le",
  "Période",
  "Début",
  "Fin",
];
/** Clés réservées des notes de type. */
export const TYPE_DEFINITION_KEYS = ["Fields", "Layout", "Template", "Extends"];
/** Propriété dérivée : notes dont `Parents` cite la fiche. Jamais écrite. */
export const CHILDREN_KEY = "Enfants";
/** Clés que `Layout` peut placer en plus des champs du type. */
export const LAYOUT_BASE_KEYS = ["Name", "Type", "Parents", CHILDREN_KEY, "Créé le", "Modifié le"];

export type LayoutFormat = "inline" | "list";
export interface LayoutItem {
  key: string;
  /** Plusieurs valeurs : en ligne (séparées) ou en liste (une par ligne). */
  format: LayoutFormat;
}
/** Zones affichées dans la note ; tout élément absent des deux est masqué. */
export interface Layout {
  header: LayoutItem[];
  footer: LayoutItem[];
}
export const LAYOUT_ZONES = [
  { zone: "header", yaml: "Header", label: "En-tête" },
  { zone: "footer", yaml: "Footer", label: "Pied de note" },
] as const;

/**
 * Lecture de `Layout` : `{ Header: [...], Footer: [...] }`, chaque élément étant une clé (en
 * ligne) ou `{ Key, Format: list }`. L'ancien format à jetons (`Version`, `Token`) n'est pas lu :
 * il se reprend avec `scripts/migrate-layout.mjs`.
 */
export function parseLayout(raw: unknown, errors: string[]): Layout | null {
  if (!isSet(raw)) return null;
  if (typeof raw !== "object" || Array.isArray(raw)) {
    errors.push("`Layout` doit contenir `Header` et `Footer`.");
    return null;
  }
  const data = raw as Record<string, unknown>;
  if ("Version" in data) {
    errors.push("`Layout` à l'ancien format : lancer scripts/migrate-layout.mjs. Disposition ignorée.");
    return null;
  }
  const layout: Layout = { header: [], footer: [] };
  const seen = new Set<string>();
  for (const { zone, yaml } of LAYOUT_ZONES) {
    if (!isSet(data[yaml])) continue;
    if (!Array.isArray(data[yaml])) errors.push(`\`Layout.${yaml}\` doit être une liste.`);
    for (const item of toList(data[yaml])) {
      const key = typeof item === "string" ? item.trim() : item && typeof item === "object" ? String((item as Record<string, unknown>).Key ?? "").trim() : "";
      if (!key) {
        errors.push(`\`Layout.${yaml}\` : élément illisible, ignoré.`);
        continue;
      }
      if (seen.has(key)) {
        errors.push(`Disposition : « ${key} » placé deux fois, seule la première place compte.`);
        continue;
      }
      seen.add(key);
      const format = item && typeof item === "object" && (item as Record<string, unknown>).Format === "list" ? "list" : "inline";
      layout[zone].push({ key, format });
    }
  }
  return layout;
}

/** Écriture YAML de `Layout` : une clé seule en ligne, `{ Key, Format: list }` en liste. */
export function layoutToYaml(layout: Layout): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const { zone, yaml } of LAYOUT_ZONES) out[yaml] = layout[zone].map((i) => (i.format === "list" ? { Key: i.key, Format: "list" } : i.key));
  return out;
}

/** Une note de type se reconnaît à la présence de `Fields`, même vide. */
export function isTypeDefinition(fm: Record<string, unknown> | undefined): boolean {
  return !!fm && Object.prototype.hasOwnProperty.call(fm, "Fields");
}

const nonEmpty = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const isSet = (v: unknown) => v !== undefined && v !== null && v !== "";

/** Modèle des types du coffre, construit depuis le frontmatter des notes de type. */
export class TypeModel {
  readonly defs = new Map<string, TypeDef>();
  private resolved = new Map<string, ResolvedType>();

  constructor(
    inputs: TypeInput[],
    private resolve: Resolver,
    private displayName: (path: string) => string,
  ) {
    for (const input of inputs) {
      if (isTypeDefinition(input.frontmatter)) this.defs.set(input.path, this.parseDef(input));
    }
    for (const def of this.defs.values()) this.checkRelations(def);
  }

  private safeResolve(value: unknown, source: string): string | null {
    try {
      return this.resolve(value, source);
    } catch {
      return null;
    }
  }

  private parseDef(input: TypeInput): TypeDef {
    const fm = input.frontmatter ?? {};
    const errors: string[] = [];
    let extendsPath: string | null = null;
    if (isSet(fm.Extends)) {
      extendsPath = this.safeResolve(fm.Extends, input.path);
      if (!extendsPath) errors.push(`Type parent introuvable : ${String(fm.Extends)}`);
    }
    if (fm.Fields !== null && !Array.isArray(fm.Fields)) errors.push("`Fields` doit être une liste.");
    const fields: FieldDef[] = [];
    const keys = new Set<string>();
    toList(fm.Fields).forEach((raw, index) => {
      const field = this.parseField(raw, index, input.path, errors);
      if (!field) return;
      if (keys.has(field.key)) {
        errors.push(`Clé « ${field.key} » déclarée deux fois : seule la première compte.`);
        return;
      }
      keys.add(field.key);
      fields.push(field);
    });
    const layout = parseLayout(fm.Layout, errors);
    return {
      path: input.path,
      name: nonEmpty(fm.Name) ? fm.Name.trim() : this.displayName(input.path),
      extendsRaw: fm.Extends,
      extendsPath,
      fields,
      layout,
      templateRaw: isSet(fm.Template) ? fm.Template : undefined,
      errors,
    };
  }

  private parseField(raw: unknown, index: number, source: string, errors: string[]): FieldDef | null {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      errors.push(`Champ n°${index + 1} illisible.`);
      return null;
    }
    const f = raw as Record<string, unknown>;
    if (!nonEmpty(f.Key)) {
      errors.push(`Champ n°${index + 1} sans clé (Key).`);
      return null;
    }
    const key = f.Key.trim();
    if (RESERVED_NOTE_KEYS.includes(key)) {
      errors.push(`Champ « ${key} » : clé réservée par le plugin.`);
      return null;
    }
    const name = nonEmpty(f.Name) ? f.Name.trim() : key;
    let kind: FieldKind = "text";
    if (isFieldKind(f.Type)) kind = f.Type;
    else errors.push(`Champ « ${name} » : type inconnu « ${String(f.Type)} », traité comme texte.`);
    const field: FieldDef = {
      key,
      token: key,
      name,
      kind,
      multiple: f.Multiple === true,
      multiline: kind === "text" && f.Multiline === true,
      url: kind === "text" && f.URL === true,
      options: kind === "select" ? toList(f.Values).filter((v) => v !== null && v !== undefined).map(String) : [],
      targetRaw: undefined,
      targetPath: null,
      inverse: null,
      ownerPath: source,
    };
    if (kind === "select" && field.options.length === 0) errors.push(`Champ « ${name} » : aucune valeur dans Values.`);
    if (kind === "relation") {
      field.targetRaw = f.Target;
      if (!isSet(f.Target)) errors.push(`Relation « ${name} » sans type cible (Target).`);
      else {
        field.targetPath = this.safeResolve(f.Target, source);
        if (!field.targetPath) errors.push(`Relation « ${name} » : type cible introuvable ${String(f.Target)}.`);
      }
      if (nonEmpty(f.Inverse)) field.inverse = f.Inverse.trim();
    }
    return field;
  }

  /** Une relation vise un type, et son inverse doit être déclaré en retour sur ce type. */
  private checkRelations(def: TypeDef): void {
    for (const field of def.fields) {
      if (field.kind !== "relation" || !field.targetPath) continue;
      const target = this.defs.get(field.targetPath);
      if (!target) {
        def.errors.push(`Relation « ${field.name} » : la cible « ${this.displayName(field.targetPath)} » n'est pas une note de type.`);
        continue;
      }
      if (!field.inverse) continue;
      const back = this.resolveType(target.path)?.fields.find((f) => f.key === field.inverse);
      if (!back || back.kind !== "relation") {
        def.errors.push(`Relation « ${field.name} » : inverse « ${field.inverse} » absent du type « ${target.name} ».`);
      } else if (back.inverse !== field.key) {
        def.errors.push(`Relation « ${field.name} » : le champ « ${field.inverse} » de « ${target.name} » ne renvoie pas vers « ${field.key} ».`);
      }
    }
    this.resolved.clear();
  }

  isType(path: string): boolean {
    return this.defs.has(path);
  }

  /** Type et ancêtres, avec champs hérités, en-tête et template. */
  resolveType(path: string): ResolvedType | null {
    const cached = this.resolved.get(path);
    if (cached) return cached;
    const def = this.defs.get(path);
    if (!def) return null;
    const chain: TypeDef[] = [];
    const errors = [...def.errors];
    const seen = new Set<string>();
    let current: TypeDef | undefined = def;
    while (current) {
      if (seen.has(current.path)) {
        errors.push(`Cycle d'héritage : ${[...chain.map((d) => d.name), current.name].join(" → ")}`);
        break;
      }
      seen.add(current.path);
      chain.push(current);
      if (!current.extendsPath) break;
      const next = this.defs.get(current.extendsPath);
      if (!next) {
        errors.push(`Type parent « ${this.displayName(current.extendsPath)} » sans définition (Fields absent).`);
        break;
      }
      current = next;
    }
    const fields: FieldDef[] = [];
    const keys = new Set<string>();
    for (const t of [...chain].reverse()) {
      for (const f of t.fields) {
        if (keys.has(f.key)) {
          if (t === def) errors.push(`Champ « ${f.key} » déjà défini par un type parent : la définition héritée compte.`);
          continue;
        }
        keys.add(f.key);
        fields.push(f);
      }
    }
    const layoutOwner = chain.find((d) => d.layout) ?? null;
    const known = (k: string) => keys.has(k) || LAYOUT_BASE_KEYS.includes(k);
    for (const item of [...(layoutOwner?.layout?.header ?? []), ...(layoutOwner?.layout?.footer ?? [])]) {
      if (!known(item.key)) errors.push(`Disposition : clé « ${item.key} » inconnue, ignorée.`);
    }
    const templateOwner = chain.find((d) => d.templateRaw !== undefined) ?? null;
    const result: ResolvedType = {
      def,
      chain,
      fields,
      layout: {
        header: (layoutOwner?.layout?.header ?? []).filter((i) => known(i.key)),
        footer: (layoutOwner?.layout?.footer ?? []).filter((i) => known(i.key)),
      },
      layoutOwner,
      templateRaw: templateOwner?.templateRaw,
      templateOwner,
      errors: [...new Set(errors)],
    };
    this.resolved.set(path, result);
    return result;
  }

  /** Vrai si une note du type `typePath` est une cible acceptable pour `targetTypePath` (le type ou un sous-type). */
  isCompatible(typePath: string | null, targetTypePath: string | null): boolean {
    if (!targetTypePath) return true;
    if (!typePath) return false;
    const resolved = this.resolveType(typePath);
    return !!resolved?.chain.some((d) => d.path === targetTypePath);
  }
}

/** Type d'une note : chemin de sa note de type, ou la valeur brute si elle est introuvable. */
export function noteTypeOf(
  fm: Record<string, unknown> | undefined,
  sourcePath: string,
  resolve: Resolver,
  model: TypeModel,
): { path: string | null; missing: string | null } {
  const raw = fm?.Type;
  if (!isSet(raw)) return { path: null, missing: null };
  const value = Array.isArray(raw) ? raw[0] : raw;
  const path = resolve(value, sourcePath);
  if (path && model.isType(path)) return { path, missing: null };
  return { path: null, missing: String(value) };
}

/** Vrai si la valeur du champ s'écrit en liste YAML : champ multiple ou relation. */
export function isListField(field: Pick<FieldDef, "multiple" | "kind">): boolean {
  return field.multiple || field.kind === "relation";
}

/** Valeur vide d'un champ, écrite à la création d'une fiche : `[]` pour une liste, sinon `null`. */
export function emptyValue(field: Pick<FieldDef, "multiple" | "kind">): unknown {
  return isListField(field) ? [] : null;
}
