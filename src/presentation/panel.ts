import { systemLabel } from "../core/i18n";
import { activatable, editingWithin, rememberFocus } from "../ui/a11y";
import { ItemView, Menu, Notice, TFile, WorkspaceLeaf, debounce, setIcon } from "obsidian";
import { toList } from "../core/links";
import { CREATED_KEY, MODIFIED_KEY } from "../timestamps/history";
import type { FieldDef, TypeModel } from "../types/model";
import { CHILDREN_KEY, FIELD_KINDS, TYPE_DEFINITION_KEYS } from "../types/model";
import { chooseNote, prompt } from "../ui/suggest";
import { PropertyCells, looseField } from "./cells";
import { chip, iconButton, renderValue } from "./controls";
import type { PresentationModule } from "./module";

export const PROPERTIES_VIEW = "flat-mind-properties";

const BASE_KEYS = ["Name", "Type", "Parents", "id", CREATED_KEY, MODIFIED_KEY];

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
  private renderSoon = debounce(() => this.render(), 200, true);

  constructor(
    leaf: WorkspaceLeaf,
    private module: PresentationModule,
  ) {
    super(leaf);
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
        if (this.dirty && !editingWithin(this.contentEl)) this.render();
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

  /** Ne pas redessiner pendant une saisie : attendre la sortie du champ. */
  private requestRender(): void {
    if (editingWithin(this.contentEl)) {
      this.dirty = true;
      return;
    }
    this.renderSoon();
  }

  private cells: PropertyCells | null = null;

  private setProperty(key: string, value: unknown): Promise<boolean> {
    return this.cells ? this.cells.set(key, value) : Promise.resolve(false);
  }

  render(): void {
    const restoreFocus = rememberFocus(this.contentEl);
    try {
      this.draw();
    } finally {
      restoreFocus();
    }
  }

  private draw(): void {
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
    this.cells = new PropertyCells(this.module, file);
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
    this.renderBase(this.section(el, "Fiche"), fm);

    if (type && type.fields.length > 0) {
      const section = this.section(el, `Propriétés · ${type.def.name}`);
      // Ordre de `Fields` : champs hérités d'abord.
      for (const field of type.fields) {
        used.add(field.key);
        const cell = this.renderField(section, field);
        this.draggable(cell.parentElement!, field, type.fields);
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

  private renderBase(section: HTMLElement, fm: Record<string, unknown>): void {
    const cells = this.cells!;
    const L = systemLabel;
    cells.name(this.row(section, L("Name"), "Titre affiché ; le modifier renomme le fichier."));
    cells.type(this.row(section, L("Type")), true);
    cells.parents(this.row(section, L("Parents")));
    if (cells.childFiles().length) cells.children(this.row(section, L(CHILDREN_KEY), "Notes dont Parents cite cette note ; calculé, jamais écrit."));
    if (fm.id !== undefined) this.row(section, L("id")).createSpan({ cls: "flat-mind-readonly", text: String(fm.id) });
    if (fm[CREATED_KEY] !== undefined) this.cells!.created(this.row(section, L(CREATED_KEY)));
    if (toList(fm[MODIFIED_KEY]).length) this.cells!.modified(this.row(section, L(MODIFIED_KEY)), true);
  }

  private renderField(section: HTMLElement, field: FieldDef): HTMLElement {
    const hint =
      field.kind === "relation"
        ? field.inverse ? `${field.key} · inverse écrit dans ${field.inverse}` : `${field.key} · sans inverse`
        : `${field.key} · ${field.kind}${field.multiple ? " · liste" : ""}`;
    const cell = this.row(section, field.name, hint);
    this.cells!.field(cell, field);
    return cell;
  }

  /**
   * Glisser-déposer d'une ligne du type : l'ordre est celui de `Fields` du type qui définit le
   * champ. Une ligne ne se dépose que sur un champ du même type propriétaire.
   */
  private draggable(row: HTMLElement, field: FieldDef, fields: FieldDef[]): void {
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
    handle.addEventListener("mouseup", () => (row.draggable = false));
    // Au toucher, ou sans glisser : la poignée ouvre « Monter / Descendre ».
    activatable(handle, "button", `Réordonner « ${field.name} »`);
    handle.addEventListener("click", (evt) => {
      evt.stopPropagation();
      this.openMoveMenu(evt, field, fields);
    });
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

  /** Déplace le champ d'un cran parmi les champs du même type propriétaire. */
  private openMoveMenu(evt: MouseEvent, field: FieldDef, fields: FieldDef[]): void {
    const siblings = fields.filter((f) => f.ownerPath === field.ownerPath);
    const index = siblings.findIndex((f) => f.key === field.key);
    const typeFile = this.module.notes.fileByPath(field.ownerPath);
    if (!typeFile || index < 0) return;
    const menu = new Menu();
    const step = (title: string, icon: string, target: FieldDef | undefined) =>
      menu.addItem((i) => {
        i.setTitle(title).setIcon(icon);
        if (target) i.onClick(() => void this.module.types.moveField(typeFile, field.key, target.key));
        else i.setDisabled(true);
      });
    step("Monter", "arrow-up", siblings[index - 1]);
    step("Descendre", "arrow-down", siblings[index + 1]);
    menu.showAtMouseEvent(evt);
  }

  private renderTypeDefinition(section: HTMLElement, file: TFile): void {
    const types = this.module.types;
    const notes = this.module.notes;
    const def = types.registry.current.defs.get(file.path);
    const resolved = types.registry.current.resolveType(file.path);
    if (!def || !resolved) return;
    const fm = notes.frontmatter(file) ?? {};

    const extCell = this.row(section, systemLabel("Extends"));
    const ext = notes.resolve(fm.Extends, file.path);
    if (fm.Extends) chip(extCell, ext ? types.typeLabel(ext) : String(fm.Extends), ext ? () => this.module.plugin.openFile(ext) : null, () => this.setProperty("Extends", null), !ext);
    iconButton(extCell, "pencil", "Choisir le type parent", async () => {
      const chosen = await chooseNote(this.app, notes, types.registry.typeFiles().filter((f) => f !== file), "Type étendu");
      if (chosen) await this.setProperty("Extends", notes.linkTo(chosen, file.path));
    });

    const tplCell = this.row(section, systemLabel("Template"));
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
        activatable(li, "button");
        li.addEventListener("click", () => types.openFieldModal(file, f));
        li.createSpan({ cls: "flat-mind-def-name", text: f.name });
        li.createSpan({ cls: "flat-mind-def-desc", text: describeField(model, f) });
        if (f.ownerPath !== file.path) {
          li.createSpan({ cls: "flat-mind-hint flat-mind-def-origin", text: `hérité de ${model.defs.get(f.ownerPath)?.name ?? f.ownerPath}` });
        }
      }
    };
    definitionList(systemLabel("Fields"), resolved.fields.filter((f) => f.kind !== "relation"));
    definitionList("Relations", resolved.fields.filter((f) => f.kind === "relation"));
    const actions = section.createDiv({ cls: "flat-mind-row-actions" });
    actions.createEl("button", { text: "Ajouter un champ" }).addEventListener("click", () => types.openFieldModal(file, null, "text"));
    actions.createEl("button", { text: "Ajouter une relation" }).addEventListener("click", () => types.openFieldModal(file, null, "relation"));
    actions.createEl("button", { text: "Disposition des fiches" }).addEventListener("click", () => this.module.openLayoutEditor(file));
  }

  /** Propriété hors type : éditée d'après la forme de sa valeur (booléen, nombre, texte, liste). */
  private renderGeneric(section: HTMLElement, key: string, value: unknown): void {
    // Clé système (aliases, Période, HiddenInTree…) : libellé traduit ; clé personnalisée : telle quelle.
    const cell = this.row(section, systemLabel(key));
    const commit = (v: unknown) => this.setProperty(key, v);
    const scalars = Array.isArray(value) && value.every((v) => v === null || ["string", "number"].includes(typeof v));
    let field: FieldDef | null = null;
    if (typeof value === "boolean") field = looseField(key, "bool");
    else if (typeof value === "number") field = looseField(key, "number");
    else if (value === null || value === undefined || typeof value === "string") field = looseField(key, "text");
    else if (scalars && (value as unknown[]).every((v) => typeof v === "number")) field = looseField(key, "number", true);
    else if (scalars) field = looseField(key, "text", true);
    if (field) return this.cells!.editable(cell, field, value, commit);
    // Objets : lecture seule.
    renderValue(this.app, this.module.notes, cell, value, this.file?.path ?? "");
  }
}
