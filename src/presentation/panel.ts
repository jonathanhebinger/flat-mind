import { ItemView, Notice, TFile, WorkspaceLeaf, debounce, setIcon } from "obsidian";
import { normalizeInstant } from "../core/dates";
import { parseLink, toList } from "../core/links";
import { rawParents } from "../explorer/hierarchy";
import { ParentService, describeAddParent } from "../explorer/parents";
import { CREATED_KEY, MODIFIED_KEY } from "../timestamps/history";
import type { FieldDef, ResolvedType, TypeModel } from "../types/model";
import { FIELD_KINDS, TYPE_DEFINITION_KEYS } from "../types/model";
import { readValue } from "../types/values";
import { chooseNote, confirm, prompt } from "../ui/suggest";
import { chip, iconButton, renderValue } from "./controls";
import { valueEditor } from "./inline-edit";
import type { PresentationModule } from "./module";

export const PROPERTIES_VIEW = "flat-mind-properties";

const BASE_KEYS = ["Name", "Type", "Parents", "id", CREATED_KEY, MODIFIED_KEY];

/** Définition implicite d'une propriété hors type (Name, autres propriétés), pour l'éditer comme un champ. */
function looseField(key: string, kind: FieldDef["kind"], multiple = false): FieldDef {
  return { key, token: key, name: key, kind, multiple, multiline: false, url: false, options: [], targetRaw: undefined, targetPath: null, inverse: null, ownerPath: "" };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Panneau latéral : toutes les propriétés de la note active, éditables avec un contrôle adapté.
 * Chaque enregistrement ne modifie que la clé concernée et préserve le reste du frontmatter.
 */
/**
 * Résumé d'une définition de champ. Relation : type cible, cardinalité et champ inverse
 * (« symétrique » quand la relation vise son propre type et sa propre clé).
 */
export function describeField(model: TypeModel, f: FieldDef): string {
  const label = FIELD_KINDS.find((k) => k.kind === f.kind)?.label ?? f.kind;
  if (f.kind !== "relation") {
    const options = f.kind === "select" ? ` (${f.options.join(", ")})` : f.multiline ? " multiligne" : f.url ? " URL" : "";
    return `${label}${options}${f.multiple ? " · plusieurs valeurs" : ""} · ${f.key}`;
  }
  const target = f.targetPath ? model.defs.get(f.targetPath)?.name ?? f.targetPath : "cible manquante";
  const cardinality = f.multiple ? "plusieurs" : "une seule";
  let inverse = "sans inverse";
  if (f.inverse && f.inverse === f.key && f.targetPath === f.ownerPath) inverse = "symétrique";
  else if (f.inverse) {
    const back = f.targetPath ? model.resolveType(f.targetPath)?.fields.find((x) => x.key === f.inverse) : undefined;
    inverse = `inverse : ${back ? `${back.name} (${f.inverse})` : `${f.inverse}, absent`}`;
  }
  return `→ ${target} · ${cardinality} · ${inverse} · ${f.key}`;
}

export class PropertiesView extends ItemView {
  private file: TFile | null = null;
  private dirty = false;
  /** Champ en cours de glisser-déposer dans la section du type. */
  private dragged: FieldDef | null = null;
  private parents: ParentService;
  private renderSoon = debounce(() => this.render(), 200, true);

  constructor(
    leaf: WorkspaceLeaf,
    private module: PresentationModule,
  ) {
    super(leaf);
    this.parents = new ParentService(this.app, module.notes);
  }

  getViewType(): string {
    return PROPERTIES_VIEW;
  }

  getDisplayText(): string {
    return "Propriétés Flat Mind";
  }

  override getIcon(): string {
    return "list-tree";
  }

  override async onOpen(): Promise<void> {
    this.contentEl.addClass("flat-mind-panel");
    this.registerEvent(this.app.workspace.on("file-open", () => this.follow()));
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => this.follow()));
    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        if (file === this.file || this.file) this.requestRender();
      }),
    );
    this.registerEvent(
      this.app.vault.on("rename", () => {
        if (this.file) this.requestRender();
      }),
    );
    this.registerDomEvent(this.contentEl, "focusout", () => {
      window.setTimeout(() => {
        if (this.dirty && !this.contentEl.contains(document.activeElement)) this.render();
      }, 50);
    });
    this.follow();
  }

  private follow(): void {
    const active = this.app.workspace.getActiveFile();
    if (active && active.extension === "md" && active !== this.file) {
      this.file = active;
      this.render();
    } else if (!this.file) {
      this.render();
    }
  }

  /** Ne pas redessiner pendant une saisie : attendre la sortie du panneau. */
  private requestRender(): void {
    if (this.contentEl.contains(document.activeElement)) {
      this.dirty = true;
      return;
    }
    this.renderSoon();
  }

  private async setProperty(key: string, value: unknown): Promise<boolean> {
    const file = this.file;
    if (!file) return false;
    try {
      await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
        fm[key] = value === "" ? null : value;
      });
      return true;
    } catch (error) {
      console.error(error);
      new Notice(`Enregistrement impossible de « ${key} ».`);
      return false;
    }
  }

  render(): void {
    this.dirty = false;
    const el = this.contentEl;
    el.empty();
    const file = this.file && this.module.notes.fileByPath(this.file.path);
    if (!file) {
      el.createDiv({ cls: "pane-empty", text: "Aucune note active." });
      return;
    }
    if (!this.module.notes.inScope(file.path)) {
      el.createDiv({ cls: "pane-empty", text: `« ${file.path} » est hors du dossier Flat Mind.` });
      return;
    }
    this.file = file;
    const notes = this.module.notes;
    const fm = notes.frontmatter(file) ?? {};
    const types = this.module.types;
    const { type, missing } = types.registry.typeOf(file);
    const isTypeNote = types.registry.isType(file);

    const head = el.createDiv({ cls: "flat-mind-panel-head" });
    head.createDiv({ cls: "flat-mind-panel-title", text: notes.displayName(file) });
    head.createDiv({ cls: "flat-mind-panel-path", text: file.path });
    if (missing) this.warning(el, `Type introuvable : ${missing}`);
    for (const e of type?.errors ?? []) this.warning(el, e);

    const used = new Set<string>(BASE_KEYS);
    this.renderBase(this.section(el, "Fiche"), file, fm, type);

    if (type && type.fields.length > 0) {
      const section = this.section(el, `Propriétés · ${type.def.name}`);
      // Ordre de `Fields` : champs hérités d'abord.
      for (const field of type.fields) {
        used.add(field.key);
        const cell = field.kind === "relation" ? this.renderRelation(section, file, field) : this.renderField(section, field, fm[field.key]);
        this.draggable(cell.parentElement!, field);
      }
    }

    if (isTypeNote) {
      TYPE_DEFINITION_KEYS.forEach((k) => used.add(k));
      this.renderTypeDefinition(this.section(el, "Définition du type"), file);
    }

    const others = Object.keys(fm).filter((k) => !used.has(k) && k !== "position");
    const otherSection = this.section(el, "Autres propriétés", others.length === 0);
    for (const key of others) this.renderGeneric(otherSection, key, fm[key]);
    const add = otherSection.createDiv({ cls: "flat-mind-row-actions" });
    add.createEl("button", { text: "Ajouter une propriété" }).addEventListener("click", async () => {
      const key = (await prompt(this.app, "Nom de la propriété"))?.trim();
      if (!key) return;
      if (Object.prototype.hasOwnProperty.call(fm, key)) return new Notice(`« ${key} » existe déjà.`);
      await this.setProperty(key, null);
    });
  }

  private section(parent: HTMLElement, title: string, collapsed = false): HTMLElement {
    const details = parent.createEl("details", { cls: "flat-mind-section" });
    details.open = !collapsed;
    details.createEl("summary", { text: title });
    return details.createDiv({ cls: "flat-mind-section-body" });
  }

  private warning(parent: HTMLElement, text: string): void {
    const w = parent.createDiv({ cls: "flat-mind-warning" });
    setIcon(w.createSpan(), "alert-triangle");
    w.createSpan({ text });
  }

  private row(parent: HTMLElement, label: string, hint?: string): HTMLElement {
    const row = parent.createDiv({ cls: "flat-mind-prop" });
    const l = row.createDiv({ cls: "flat-mind-prop-label", text: label });
    if (hint) l.setAttr("aria-label", hint);
    return row.createDiv({ cls: "flat-mind-prop-value" });
  }

  private renderBase(section: HTMLElement, file: TFile, fm: Record<string, unknown>, type: ResolvedType | null): void {
    const notes = this.module.notes;
    this.editable(this.row(section, "Name", "Titre affiché ; le modifier renomme le fichier."), looseField("Name", "text"), fm.Name, (v) =>
      this.setProperty("Name", v),
    );

    const typeCell = this.row(section, "Type");
    const typeFile = notes.resolve(fm.Type, file.path);
    if (fm.Type !== undefined && fm.Type !== null && fm.Type !== "") {
      chip(
        typeCell,
        type ? type.def.name : typeFile ? notes.displayName(typeFile) : String(fm.Type),
        typeFile ? () => this.module.plugin.openFile(typeFile) : null,
        () => this.setProperty("Type", null),
        !type,
      );
    }
    iconButton(typeCell, "pencil", "Choisir le type", async () => {
      const chosen = await chooseNote(this.app, notes, this.module.types.registry.typeFiles(), "Type de la note");
      if (chosen) await this.setProperty("Type", notes.linkTo(chosen, file.path));
    });

    const parentsCell = this.row(section, "Parents");
    const values = rawParents(fm);
    const chips = parentsCell.createDiv({ cls: "flat-mind-chips" });
    for (const raw of values) {
      const target = notes.resolve(raw, file.path);
      chip(
        chips,
        target ? notes.displayName(target) : parseLink(raw)?.display ?? String(raw),
        target ? () => this.module.plugin.openFile(target) : null,
        target ? () => this.parents.removeParent(file, target) : null,
        !target,
      );
    }
    iconButton(parentsCell, "plus", "Ajouter un parent", async () => {
      const h = this.parents.build();
      const current = new Set(h.parentsOf(file.path));
      const candidates = notes
        .markdownFiles()
        .filter((f) => f !== file && !current.has(f.path) && !h.isSelfOrDescendant(f.path, file.path));
      const parent = await chooseNote(this.app, notes, candidates, "Nouveau parent");
      if (!parent) return;
      const result = await this.parents.addParent(file, parent, h);
      new Notice(describeAddParent(result, notes.displayName(file), notes.displayName(parent)));
    });

    if (fm.id !== undefined) this.row(section, "id").createSpan({ cls: "flat-mind-readonly", text: String(fm.id) });
    if (fm[CREATED_KEY] !== undefined) {
      this.row(section, CREATED_KEY).createSpan({ cls: "flat-mind-readonly", text: normalizeInstant(fm[CREATED_KEY]) ?? String(fm[CREATED_KEY]) });
    }
    const history = toList(fm[MODIFIED_KEY]);
    if (history.length) {
      const cell = this.row(section, MODIFIED_KEY);
      const details = cell.createEl("details");
      details.createEl("summary", {
        text: `${normalizeInstant(history[history.length - 1]) ?? String(history[history.length - 1])} (${history.length})`,
      });
      const ul = details.createEl("ul", { cls: "flat-mind-value-list" });
      for (const h of [...history].reverse()) ul.createEl("li", { text: normalizeInstant(h) ?? String(h) });
    }
  }

  private renderField(section: HTMLElement, field: FieldDef, value: unknown): HTMLElement {
    const cell = this.row(section, field.name, `${field.key} · ${field.kind}${field.multiple ? " · liste" : ""}`);
    this.editable(cell, field, value, (v) => this.setProperty(field.key, v));
    return cell;
  }

  /**
   * Valeur en lecture ; un clic la passe en édition sur place avec le contrôle du champ. Entrée
   * ou ✓ enregistre, Échap ou Annuler rend la valeur enregistrée. Une saisie refusée par la
   * définition du champ s'affiche en erreur dans la ligne et rien n'est écrit.
   */
  private editable(cell: HTMLElement, field: FieldDef, stored: unknown, commit: (v: unknown) => Promise<boolean>): void {
    const show = () => {
      cell.empty();
      cell.removeClass("is-editing");
      const read = readValue(field, stored);
      if (read.state === "invalid") cell.createDiv({ cls: "flat-mind-warning", text: `Valeur conservée mais invalide : ${read.reason}.` });
      const display = cell.createDiv({ cls: "flat-mind-prop-display is-clickable", attr: { tabindex: "0", "aria-label": "Modifier" } });
      this.displayValue(display, field, stored);
      display.addEventListener("click", (e) => {
        if (!(e.target as HTMLElement).closest("a")) edit();
      });
      display.addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        edit();
      });
    };
    const edit = () => {
      cell.empty();
      cell.addClass("is-editing");
      const editor = valueEditor(cell, field, stored);
      const error = cell.createDiv({ cls: "flat-mind-prop-error mod-warning" });
      error.toggle(false);
      const actions = cell.createDiv({ cls: "flat-mind-edit-actions" });
      const save = async () => {
        const parsed = editor.read();
        if (!parsed.ok) {
          error.setText(parsed.error);
          error.toggle(true);
          return;
        }
        if (!same(parsed.value, stored) && (await commit(parsed.value))) stored = parsed.value;
        show();
      };
      iconButton(actions, "check", "Enregistrer", save).addClass("flat-mind-edit-save");
      iconButton(actions, "x", "Annuler", show).addClass("flat-mind-edit-cancel");
      editor.el.addEventListener("keydown", (e) => {
        const multiline = (e.target as HTMLElement).tagName === "TEXTAREA";
        if (e.key === "Enter" && (!multiline || e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          void save();
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          show();
        }
      });
      editor.focus();
    };
    show();
  }

  private displayValue(el: HTMLElement, field: FieldDef, value: unknown): void {
    if (value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0)) {
      el.createSpan({ cls: "flat-mind-empty", text: "—" });
      return;
    }
    if (field.kind === "text" && field.url && typeof value === "string") {
      el.createEl("a", { cls: "external-link", text: value, attr: { href: value, target: "_blank", rel: "noopener" } });
      return;
    }
    if (field.kind === "text" && field.multiline && typeof value === "string") {
      el.createDiv({ cls: "flat-mind-multiline", text: value });
      return;
    }
    renderValue(this.app, this.module.notes, el, value, this.file?.path ?? "");
  }

  /**
   * Glisser-déposer d'une ligne du type : l'ordre est celui de `Fields` du type qui définit le
   * champ. Une ligne ne se dépose que sur un champ du même type propriétaire.
   */
  private draggable(row: HTMLElement, field: FieldDef): void {
    const types = this.module.types;
    const owner = types.registry.current.defs.get(field.ownerPath)?.name ?? field.ownerPath;
    row.addClass("is-draggable");
    row.setAttr("data-key", field.key);
    const label = row.querySelector<HTMLElement>(".flat-mind-prop-label")!;
    const handle = label.createSpan({ cls: "flat-mind-drag-handle", attr: { "aria-label": `Glisser pour réordonner les champs de « ${owner} »` } });
    setIcon(handle, "grip-vertical");
    label.prepend(handle);
    // Rendre la ligne déplaçable seulement depuis la poignée : la sélection dans les saisies reste libre.
    handle.addEventListener("mousedown", () => (row.draggable = true));
    const accepts = () => !!this.dragged && this.dragged.key !== field.key && this.dragged.ownerPath === field.ownerPath;
    row.addEventListener("dragstart", (e) => {
      this.dragged = field;
      e.dataTransfer?.setData("text/plain", field.key);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
      row.addClass("is-dragging");
    });
    row.addEventListener("dragend", () => {
      row.draggable = false;
      row.removeClass("is-dragging");
      this.dragged = null;
    });
    row.addEventListener("dragover", (e) => {
      if (!accepts()) return;
      e.preventDefault();
      row.addClass("is-drop-target");
    });
    row.addEventListener("dragleave", () => row.removeClass("is-drop-target"));
    row.addEventListener("drop", (e) => {
      row.removeClass("is-drop-target");
      if (!accepts()) return;
      e.preventDefault();
      const moved = this.dragged!;
      this.dragged = null;
      const typeFile = this.module.notes.fileByPath(field.ownerPath);
      if (typeFile) void types.moveField(typeFile, moved.key, field.key);
    });
  }

  private renderRelation(section: HTMLElement, file: TFile, e: FieldDef): HTMLElement {
    const notes = this.module.notes;
    const sync = this.module.types.relations;
    const hint = e.inverse ? `${e.key} · inverse écrit dans ${e.inverse}` : `${e.key} · sans inverse`;
    const cell = this.row(section, e.name, hint);
    const chips = cell.createDiv({ cls: "flat-mind-chips" });
    for (const { raw, file: target } of sync.values(file, e)) {
      chip(
        chips,
        target ? notes.displayName(target) : parseLink(raw)?.display ?? String(raw),
        target ? () => this.module.plugin.openFile(target) : null,
        () => sync.removeTarget(file, e, raw),
        !target,
      );
    }
    if (e.inverse) chips.createSpan({ cls: "flat-mind-hint", text: "⇄" });
    iconButton(cell, "plus", "Ajouter une cible", async () => {
      const existing = new Set(sync.values(file, e).map((v) => v.file?.path));
      const candidates = this.module.types.registry
        .compatibleNotes(e.targetPath)
        .filter((f) => f !== file && !existing.has(f.path));
      const target = await chooseNote(this.app, notes, candidates, e.name);
      if (target) await sync.addTarget(file, e, target);
    });
    return cell;
  }

  private renderTypeDefinition(section: HTMLElement, file: TFile): void {
    const types = this.module.types;
    const notes = this.module.notes;
    const def = types.registry.current.defs.get(file.path);
    const resolved = types.registry.current.resolveType(file.path);
    if (!def || !resolved) return;
    const fm = notes.frontmatter(file) ?? {};

    const extCell = this.row(section, "Étend");
    const ext = notes.resolve(fm.Extends, file.path);
    if (fm.Extends) chip(extCell, ext ? types.typeLabel(ext) : String(fm.Extends), ext ? () => this.module.plugin.openFile(ext) : null, () => this.setProperty("Extends", null), !ext);
    iconButton(extCell, "pencil", "Choisir le type parent", async () => {
      const chosen = await chooseNote(this.app, notes, types.registry.typeFiles().filter((f) => f !== file), "Type étendu");
      if (chosen) await this.setProperty("Extends", notes.linkTo(chosen, file.path));
    });

    const tplCell = this.row(section, "Template");
    const tpl = notes.resolve(fm.Template, file.path);
    if (fm.Template) chip(tplCell, tpl ? tpl.basename : String(fm.Template), tpl ? () => this.module.plugin.openFile(tpl) : null, () => this.setProperty("Template", null), !tpl);
    iconButton(tplCell, "pencil", "Choisir le template", async () => {
      const chosen = await chooseNote(this.app, notes, notes.markdownFiles(), "Template des nouvelles fiches");
      if (chosen) await this.setProperty("Template", notes.linkTo(chosen, file.path));
    });

    const model = types.registry.current;
    const definitionList = (title: string, fields: FieldDef[]) => {
      const cell = this.row(section, title);
      const list = cell.createEl("ul", { cls: "flat-mind-value-list flat-mind-def-list" });
      if (fields.length === 0) list.createEl("li", { cls: "flat-mind-empty", text: "—" });
      for (const f of fields) {
        const li = list.createEl("li", {
          cls: "flat-mind-def-row is-clickable",
          attr: { "data-key": f.key, "aria-label": f.ownerPath === file.path ? "Modifier la définition" : "Modifier dans le type d'origine" },
        });
        li.addEventListener("click", () => types.openFieldModal(file, f));
        li.createSpan({ cls: "flat-mind-def-name", text: f.name });
        li.createSpan({ cls: "flat-mind-def-desc", text: describeField(model, f) });
        if (f.ownerPath !== file.path) {
          li.createSpan({ cls: "flat-mind-hint flat-mind-def-origin", text: `hérité de ${model.defs.get(f.ownerPath)?.name ?? f.ownerPath}` });
          continue;
        }
        iconButton(li, "trash", "Supprimer la définition", async () => {
          const ok = await confirm(this.app, "Supprimer le champ", `Retirer « ${f.name} » de la définition ? Les valeurs déjà saisies dans les fiches sont conservées.`);
          if (!ok) return;
          await this.app.fileManager.processFrontMatter(file, (data: Record<string, unknown>) => {
            data.Fields = toList(data.Fields).filter((x) => (x as Record<string, unknown>)?.Key !== f.key);
          });
        });
      }
    };
    definitionList("Champs", resolved.fields.filter((f) => f.kind !== "relation"));
    definitionList("Relations", resolved.fields.filter((f) => f.kind === "relation"));
    const actions = section.createDiv({ cls: "flat-mind-row-actions" });
    actions.createEl("button", { text: "Ajouter un champ" }).addEventListener("click", () => types.openFieldModal(file, null, "text"));
    actions.createEl("button", { text: "Ajouter une relation" }).addEventListener("click", () => types.openFieldModal(file, null, "relation"));
    actions.createEl("button", { text: "Disposition de l'en-tête" }).addEventListener("click", () => this.module.openLayoutEditor(file));
  }

  /** Propriété hors type : éditée d'après la forme de sa valeur (booléen, nombre, texte, liste). */
  private renderGeneric(section: HTMLElement, key: string, value: unknown): void {
    const cell = this.row(section, key);
    const commit = (v: unknown) => this.setProperty(key, v);
    const scalars = Array.isArray(value) && value.every((v) => v === null || ["string", "number"].includes(typeof v));
    let field: FieldDef | null = null;
    if (typeof value === "boolean") field = looseField(key, "bool");
    else if (typeof value === "number") field = looseField(key, "number");
    else if (value === null || value === undefined || typeof value === "string") field = looseField(key, "text");
    else if (scalars && (value as unknown[]).every((v) => typeof v === "number")) field = looseField(key, "number", true);
    else if (scalars) field = looseField(key, "text", true);
    if (field) return this.editable(cell, field, value, commit);
    // Objets : lecture seule.
    renderValue(this.app, this.module.notes, cell, value, this.file?.path ?? "");
  }
}
