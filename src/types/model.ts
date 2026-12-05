import { toList } from "../core/links";

export type FieldKind = "text" | "number" | "checkbox" | "select" | "datetime" | "datetime-list";

export const FIELD_KINDS: { kind: FieldKind; label: string }[] = [
  { kind: "text", label: "Texte" },
  { kind: "number", label: "Nombre" },
  { kind: "checkbox", label: "Case à cocher" },
  { kind: "select", label: "Sélection" },
  { kind: "datetime", label: "Date/heure" },
  { kind: "datetime-list", label: "Liste de dates/heures" },
];

const KIND_ALIASES: Record<string, FieldKind> = {
  text: "text",
  string: "text",
  texte: "text",
  number: "number",
  nombre: "number",
  checkbox: "checkbox",
  boolean: "checkbox",
  bool: "checkbox",
  select: "select",
  "sélection": "select",
  selection: "select",
  choice: "select",
  datetime: "datetime",
  date: "datetime",
  "date-time": "datetime",
  "date/heure": "datetime",
  "datetime-list": "datetime-list",
  datetimes: "datetime-list",
  dates: "datetime-list",
  "date-list": "datetime-list",
  "list-datetime": "datetime-list",
};

export function normalizeKind(raw: unknown): FieldKind | null {
  if (typeof raw !== "string") return null;
  return KIND_ALIASES[raw.trim().toLowerCase()] ?? null;
}

export interface FieldDef {
  id: string;
  key: string;
  name: string;
  kind: FieldKind;
  options: string[];
  multiple: boolean;
  ownerPath: string;
  token: string;
}

export type RelationMode = "directed" | "bidirectional" | "symmetric";
export type RelationSide = "left" | "right" | "endpoint";

interface RelationSideDecl {
  typePath: string | null;
  typeRaw: unknown;
  key: string | null;
  name: string;
  cardinality: "one" | "many";
}

export interface RelationDecl {
  id: string;
  ownerPath: string;
  ownerToken: string;
  mode: RelationMode;
  left?: RelationSideDecl;
  right?: RelationSideDecl;
  endpoint?: RelationSideDecl;
}

/** Une extrémité de relation vue depuis un type : la clé à remplir et le type des cibles. */
export interface RelationEndpoint {
  token: string;
  relationId: string;
  ownerPath: string;
  side: RelationSide;
  key: string;
  name: string;
  cardinality: "one" | "many";
  mode: RelationMode;
  targetTypePath: string | null;
  targetTypeRaw: unknown;
  /** Clé écrite sur les cibles quand l'inverse est activé ; null sinon. */
  inverseKey: string | null;
}

export interface LayoutItem {
  id: string;
  token: string;
  format: "inline" | "list";
}

export interface LayoutDef {
  header: LayoutItem[];
  raw: Record<string, unknown>;
}

export interface TypeDef {
  path: string;
  id: string | null;
  /** Jeton utilisé dans FieldOrder et Layout : `id` de la note de type, ou son chemin. */
  token: string;
  name: string;
  extendsRaw: unknown;
  extendsPath: string | null;
  fields: FieldDef[];
  fieldOrder: string[];
  layout: LayoutDef | null;
  templateRaw: unknown;
  childTypeRaw: unknown;
  errors: string[];
}

export interface ResolvedType {
  def: TypeDef;
  /** Le type puis ses ancêtres. */
  chain: TypeDef[];
  /** Champs hérités d'abord, puis ceux du type. */
  fields: FieldDef[];
  endpoints: RelationEndpoint[];
  fieldOrder: string[];
  layout: LayoutDef | null;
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

const DEFINITION_KEYS = ["Fields", "Relations", "Extends"];

/** Modèle des types du coffre, construit depuis le frontmatter des notes de type. */
export class TypeModel {
  readonly defs = new Map<string, TypeDef>();
  readonly relations: RelationDecl[] = [];
  private resolved = new Map<string, ResolvedType>();

  constructor(
    inputs: TypeInput[],
    private resolve: Resolver,
    private displayName: (path: string) => string,
  ) {
    const byPath = new Map(inputs.map((i) => [i.path, i]));
    const typePaths = new Set<string>();
    for (const input of inputs) {
      const fm = input.frontmatter;
      if (!fm) continue;
      if (DEFINITION_KEYS.some((k) => Object.prototype.hasOwnProperty.call(fm, k))) typePaths.add(input.path);
      if (fm.Type !== undefined && fm.Type !== null) {
        const t = this.safeResolve(fm.Type, input.path);
        if (t && byPath.has(t)) typePaths.add(t);
      }
    }
    for (const path of typePaths) this.defs.set(path, this.parseDef(byPath.get(path)!));
    for (const path of typePaths) this.parseRelations(byPath.get(path)!);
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
    const id = fm.id === undefined || fm.id === null || fm.id === "" ? null : String(fm.id);
    const token = id ?? input.path;
    const errors: string[] = [];
    const extendsRaw = fm.Extends;
    let extendsPath: string | null = null;
    if (extendsRaw !== undefined && extendsRaw !== null && extendsRaw !== "") {
      extendsPath = this.safeResolve(extendsRaw, input.path);
      if (!extendsPath) errors.push(`Modèle parent introuvable : ${String(extendsRaw)}`);
    }
    const fields: FieldDef[] = [];
    toList(fm.Fields).forEach((raw, index) => {
      if (!raw || typeof raw !== "object") {
        errors.push(`Champ n°${index + 1} illisible.`);
        return;
      }
      const f = raw as Record<string, unknown>;
      const key = typeof f.Key === "string" && f.Key.trim() ? f.Key.trim() : null;
      const name = typeof f.Name === "string" && f.Name.trim() ? f.Name.trim() : key;
      if (!key || !name) {
        errors.push(`Champ n°${index + 1} sans clé (Key).`);
        return;
      }
      let kind = normalizeKind(f.Type);
      if (!kind) {
        errors.push(`Type de champ inconnu « ${String(f.Type)} » pour ${name} : traité comme texte.`);
        kind = "text";
      }
      const options = (f.Options ?? {}) as Record<string, unknown>;
      const fieldId = typeof f.id === "string" && f.id ? f.id : `fld_${key}`;
      fields.push({
        id: fieldId,
        key,
        name,
        kind,
        options: toList(options.Values).map(String),
        multiple: options.Multiple === true,
        ownerPath: input.path,
        token: `${token}:${fieldId}`,
      });
    });
    const layoutRaw = fm.Layout;
    let layout: LayoutDef | null = null;
    if (layoutRaw && typeof layoutRaw === "object" && !Array.isArray(layoutRaw)) {
      const header = toList((layoutRaw as Record<string, unknown>).Header)
        .filter((i): i is Record<string, unknown> => !!i && typeof i === "object")
        .filter((i) => typeof i.Token === "string")
        .map((i, n) => ({
          id: typeof i.id === "string" ? i.id : `block_${n}`,
          token: i.Token as string,
          format: (i.Format === "list" ? "list" : "inline") as "inline" | "list",
        }));
      layout = { header, raw: layoutRaw as Record<string, unknown> };
    }
    const nameRaw = fm.TypeName ?? fm.Name;
    return {
      path: input.path,
      id,
      token,
      name: typeof nameRaw === "string" && nameRaw.trim() ? nameRaw.trim() : this.displayName(input.path),
      extendsRaw,
      extendsPath,
      fields,
      fieldOrder: toList(fm.FieldOrder).map(String),
      layout,
      templateRaw: fm.Template,
      childTypeRaw: fm.ChildType,
      errors,
    };
  }

  private parseSide(raw: unknown, source: string): RelationSideDecl | undefined {
    if (!raw || typeof raw !== "object") return undefined;
    const s = raw as Record<string, unknown>;
    const key = typeof s.Key === "string" && s.Key.trim() ? s.Key.trim() : null;
    return {
      typeRaw: s.Type,
      typePath: s.Type === undefined || s.Type === null ? null : this.safeResolve(s.Type, source),
      key,
      name: typeof s.Name === "string" && s.Name.trim() ? s.Name.trim() : key ?? "",
      cardinality: s.Cardinality === "one" ? "one" : "many",
    };
  }

  private parseRelations(input: TypeInput): void {
    const def = this.defs.get(input.path)!;
    toList(input.frontmatter?.Relations).forEach((raw, index) => {
      if (!raw || typeof raw !== "object") {
        def.errors.push(`Relation n°${index + 1} illisible.`);
        return;
      }
      const r = raw as Record<string, unknown>;
      const modeRaw = typeof r.Mode === "string" ? r.Mode.toLowerCase() : "";
      let mode: RelationMode =
        modeRaw === "symmetric" ? "symmetric" : modeRaw === "bidirectional" || modeRaw === "inverse" ? "bidirectional" : "directed";
      if (r.Inverse === true && mode === "directed") mode = "bidirectional";
      if (r.Inverse === false && mode === "bidirectional") mode = "directed";
      const decl: RelationDecl = {
        id: typeof r.id === "string" && r.id ? r.id : `rel_${index}`,
        ownerPath: input.path,
        ownerToken: def.token,
        mode,
        left: this.parseSide(r.Left, input.path),
        right: this.parseSide(r.Right, input.path),
        endpoint: this.parseSide(r.Endpoint, input.path),
      };
      if (mode === "symmetric" && !decl.endpoint?.key) def.errors.push(`Relation ${decl.id} : extrémité sans clé.`);
      if (mode !== "symmetric" && !decl.left?.key) def.errors.push(`Relation ${decl.id} : côté gauche sans clé.`);
      if (mode === "bidirectional" && !decl.right?.key) {
        def.errors.push(`Relation ${decl.id} : inverse activé sans clé à droite ; traitée comme dirigée.`);
        decl.mode = "directed";
      }
      this.relations.push(decl);
    });
  }

  isType(path: string): boolean {
    return this.defs.has(path);
  }

  /** Type et ancêtres, avec champs hérités, relations, disposition et template. */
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
      if (current !== def) errors.push(...current.errors.filter((e) => e.startsWith("Modèle parent")));
      if (!current.extendsPath) break;
      const next = this.defs.get(current.extendsPath);
      if (!next) {
        errors.push(`Modèle parent « ${this.displayName(current.extendsPath)} » sans définition.`);
        break;
      }
      current = next;
    }
    const fields: FieldDef[] = [];
    const keys = new Set<string>();
    for (const t of [...chain].reverse()) {
      for (const f of t.fields) {
        if (keys.has(f.key)) continue;
        keys.add(f.key);
        fields.push(f);
      }
    }
    const chainPaths = new Set(chain.map((d) => d.path));
    const endpoints = this.endpointsFor(chainPaths).filter((e) => !keys.has(e.key));
    const layoutOwner = chain.find((d) => d.layout) ?? null;
    const templateOwner = chain.find((d) => d.templateRaw !== undefined && d.templateRaw !== null && d.templateRaw !== "") ?? null;
    const orderOwner = chain.find((d) => d.fieldOrder.length > 0);
    const result: ResolvedType = {
      def,
      chain,
      fields,
      endpoints,
      fieldOrder: orderOwner?.fieldOrder ?? [],
      layout: layoutOwner?.layout ?? null,
      layoutOwner,
      templateRaw: templateOwner?.templateRaw,
      templateOwner,
      errors: [...new Set(errors)],
    };
    this.resolved.set(path, result);
    return result;
  }

  private endpointsFor(chain: Set<string>): RelationEndpoint[] {
    const result: RelationEndpoint[] = [];
    const keys = new Set<string>();
    const push = (e: RelationEndpoint) => {
      if (keys.has(e.key)) return;
      keys.add(e.key);
      result.push(e);
    };
    for (const r of this.relations) {
      if (r.mode === "symmetric") {
        const e = r.endpoint;
        if (e?.key && e.typePath && chain.has(e.typePath)) {
          push({
            token: `${r.ownerToken}:${r.id}:endpoint`,
            relationId: r.id,
            ownerPath: r.ownerPath,
            side: "endpoint",
            key: e.key,
            name: e.name,
            cardinality: e.cardinality,
            mode: r.mode,
            targetTypePath: e.typePath,
            targetTypeRaw: e.typeRaw,
            inverseKey: e.key,
          });
        }
        continue;
      }
      const { left, right } = r;
      if (left?.key && left.typePath && chain.has(left.typePath)) {
        push({
          token: `${r.ownerToken}:${r.id}:left`,
          relationId: r.id,
          ownerPath: r.ownerPath,
          side: "left",
          key: left.key,
          name: left.name,
          cardinality: left.cardinality,
          mode: r.mode,
          targetTypePath: right?.typePath ?? null,
          targetTypeRaw: right?.typeRaw,
          inverseKey: r.mode === "bidirectional" ? right?.key ?? null : null,
        });
      }
      if (r.mode === "bidirectional" && right?.key && right.typePath && chain.has(right.typePath) && left?.key) {
        push({
          token: `${r.ownerToken}:${r.id}:right`,
          relationId: r.id,
          ownerPath: r.ownerPath,
          side: "right",
          key: right.key,
          name: right.name,
          cardinality: right.cardinality,
          mode: r.mode,
          targetTypePath: left.typePath,
          targetTypeRaw: left.typeRaw,
          inverseKey: left.key,
        });
      }
    }
    return result;
  }

  /** Vrai si une note du type `typePath` est une cible acceptable pour `targetTypePath`. */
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
  if (raw === undefined || raw === null || raw === "") return { path: null, missing: null };
  const value = Array.isArray(raw) ? raw[0] : raw;
  const path = resolve(value, sourcePath);
  if (path && model.isType(path)) return { path, missing: null };
  return { path: null, missing: String(value) };
}

/** Valeur vide d'un champ, écrite à la création d'une fiche (fiche incomplète permise). */
export function emptyValue(kind: FieldKind, multiple = false): unknown {
  if (kind === "datetime-list") return [];
  if (kind === "select" && multiple) return [];
  if (kind === "checkbox") return false;
  return null;
}

/** Ordonne les éléments selon FieldOrder ; ceux qui n'y figurent pas gardent leur ordre de définition. */
export function orderByTokens<T extends { token: string }>(items: T[], order: string[]): T[] {
  const rank = new Map(order.map((t, i) => [t, i]));
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const ra = rank.get(a.item.token) ?? order.length + a.index;
      const rb = rank.get(b.item.token) ?? order.length + b.index;
      return ra - rb;
    })
    .map((x) => x.item);
}
