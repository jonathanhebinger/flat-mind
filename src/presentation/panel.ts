import { ItemView, Notice, TFile, WorkspaceLeaf, debounce, setIcon } from "obsidian";
import { normalizeTimestamp } from "../core/dates";
import { parseLink, toList } from "../core/links";
import { rawParents } from "../explorer/hierarchy";
import { ParentService, describeAddParent } from "../explorer/parents";
import { CREATED_KEY, MODIFIED_KEY } from "../timestamps/history";
import type { FieldDef, RelationEndpoint, ResolvedType } from "../types/model";
import { orderByTokens } from "../types/model";
import { AddFieldModal, AddRelationModal } from "../types/ui";
import { chooseNote, confirm, prompt } from "../ui/suggest";
import {
  checkboxControl,
  chip,
  datetimeInput,
  datetimeListControl,
  iconButton,
  numberControl,
  renderValue,
  selectControl,
  textControl,
} from "./controls";
import type { PresentationModule } from "./module";

export const PROPERTIES_VIEW = "flat-mind-properties";

const BASE_KEYS = ["Name", "Type", "Parents", "id", CREATED_KEY, MODIFIED_KEY];
const TYPE_DEFINITION_KEYS = ["Extends", "Fields", "Relations", "FieldOrder", "Layout", "Template", "TypeName", "ChildType"];

/**
 * Panneau latéral : toutes les propriétés de la note active, éditables avec un contrôle adapté.
 * Chaque enregistrement ne modifie que la clé concernée et préserve le reste du frontmatter.
 */
export class PropertiesView extends ItemView {
  private file: TFile | null = null;
  private dirty = false;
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

  private async setProperty(key: string, value: unknown): Promise<void> {
    const file = this.file;
    if (!file) return;
    try {
      await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
        fm[key] = value === "" ? null : value;
      });
    } catch (error) {
      console.error(error);
      new Notice(`Enregistrement impossible de « ${key} ».`);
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

    if (type && type.fields.length + type.endpoints.length > 0) {
      const section = this.section(el, `Propriétés · ${type.def.name}`);
      const items = orderByTokens<{ token: string; field?: FieldDef; endpoint?: RelationEndpoint }>(
        [...type.fields.map((f) => ({ token: f.token, field: f })), ...type.endpoints.map((e) => ({ token: e.token, endpoint: e }))],
        type.fieldOrder,
      );
      for (const item of items) {
        if (item.field) {
          used.add(item.field.key);
          this.renderField(section, file, item.field, fm[item.field.key]);
        } else if (item.endpoint) {
          used.add(item.endpoint.key);
          this.renderRelation(section, file, item.endpoint);
        }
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
    textControl(this.row(section, "Name", "Titre affiché ; le modifier renomme le fichier."), fm.Name ?? "", (v) =>
      this.setProperty("Name", String(v).trim() || null),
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
      this.row(section, CREATED_KEY).createSpan({ cls: "flat-mind-readonly", text: normalizeTimestamp(fm[CREATED_KEY]) ?? String(fm[CREATED_KEY]) });
    }
    const history = toList(fm[MODIFIED_KEY]);
    if (history.length) {
      const cell = this.row(section, MODIFIED_KEY);
      const details = cell.createEl("details");
      details.createEl("summary", {
        text: `${normalizeTimestamp(history[history.length - 1]) ?? String(history[history.length - 1])} (${history.length})`,
      });
      const ul = details.createEl("ul", { cls: "flat-mind-value-list" });
      for (const h of [...history].reverse()) ul.createEl("li", { text: normalizeTimestamp(h) ?? String(h) });
    }
  }

  private renderField(section: HTMLElement, file: TFile, field: FieldDef, value: unknown): void {
    const cell = this.row(section, field.name, `${field.key} · ${field.kind}`);
    const commit = (v: unknown) => this.setProperty(field.key, v);
    switch (field.kind) {
      case "number":
        return numberControl(cell, value, commit);
      case "checkbox":
        return checkboxControl(cell, value, commit);
      case "select":
        return selectControl(cell, field, value, commit);
      case "datetime":
        datetimeInput(cell, value, commit);
        return;
      case "datetime-list":
        return datetimeListControl(cell, value, commit);
      default:
        textControl(cell, Array.isArray(value) ? value.join(", ") : value, commit);
    }
  }

  private renderRelation(section: HTMLElement, file: TFile, e: RelationEndpoint): void {
    const notes = this.module.notes;
    const sync = this.module.types.relations;
    const hint = e.inverseKey ? `${e.key} · inverse écrit dans ${e.inverseKey}` : `${e.key} · sans inverse`;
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
    if (e.inverseKey) chips.createSpan({ cls: "flat-mind-hint", text: "⇄" });
    iconButton(cell, "plus", "Ajouter une cible", async () => {
      const existing = new Set(sync.values(file, e).map((v) => v.file?.path));
      const candidates = this.module.types.registry
        .compatibleNotes(e.targetTypePath)
        .filter((f) => f !== file && !existing.has(f.path));
      const target = await chooseNote(this.app, notes, candidates, e.name);
      if (target) await sync.addTarget(file, e, target);
    });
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

    const childCell = this.row(section, "ChildType", "Type proposé aux enfants de cette note");
    renderValue(this.app, notes, childCell, fm.ChildType, file.path);

    const fieldsCell = this.row(section, "Champs");
    const list = fieldsCell.createEl("ul", { cls: "flat-mind-value-list" });
    for (const f of resolved.fields) {
      const li = list.createEl("li");
      li.appendText(`${f.name} · ${f.kind}`);
      if (f.ownerPath !== file.path) li.createSpan({ cls: "flat-mind-hint", text: ` (hérité de ${types.registry.current.defs.get(f.ownerPath)?.name})` });
      else
        iconButton(li, "trash", "Supprimer la définition", async () => {
          const ok = await confirm(this.app, "Supprimer le champ", `Retirer « ${f.name} » de la définition ? Les valeurs déjà saisies dans les fiches sont conservées.`);
          if (!ok) return;
          await this.app.fileManager.processFrontMatter(file, (data: Record<string, unknown>) => {
            data.Fields = toList(data.Fields).filter((x) => (x as Record<string, unknown>)?.Key !== f.key);
          });
        });
    }
    const relCell = this.row(section, "Relations");
    const rels = relCell.createEl("ul", { cls: "flat-mind-value-list" });
    for (const e of resolved.endpoints) {
      const target = e.targetTypePath ? types.registry.current.defs.get(e.targetTypePath)?.name : "—";
      rels.createEl("li", { text: `${e.name} → ${target}${e.inverseKey ? " ⇄" : ""}` });
    }
    const actions = section.createDiv({ cls: "flat-mind-row-actions" });
    actions.createEl("button", { text: "Ajouter un champ" }).addEventListener("click", () => new AddFieldModal(this.app, types, file).open());
    actions.createEl("button", { text: "Ajouter une relation" }).addEventListener("click", () => new AddRelationModal(this.app, types, file).open());
    actions.createEl("button", { text: "Disposition de l'en-tête" }).addEventListener("click", () => this.module.openLayoutEditor(file));
  }

  private renderGeneric(section: HTMLElement, key: string, value: unknown): void {
    const cell = this.row(section, key);
    const commit = (v: unknown) => this.setProperty(key, v);
    if (typeof value === "boolean") return checkboxControl(cell, value, commit);
    if (typeof value === "number") return numberControl(cell, value, commit);
    if (value === null || value === undefined || typeof value === "string") {
      textControl(cell, value ?? "", commit);
      return;
    }
    if (Array.isArray(value) && value.every((v) => v === null || ["string", "number"].includes(typeof v))) {
      const list = value.map((v) => (v === null ? "" : String(v)));
      const chips = cell.createDiv({ cls: "flat-mind-chips" });
      list.forEach((v, i) => {
        const target = parseLink(v)?.explicit && this.file ? this.module.notes.resolve(v, this.file.path) : null;
        chip(
          chips,
          target ? this.module.notes.displayName(target) : parseLink(v)?.display ?? v,
          target ? () => this.module.plugin.openFile(target) : null,
          () => commit(list.filter((_, j) => j !== i)),
        );
      });
      iconButton(cell, "plus", "Ajouter une valeur", async () => {
        const v = await prompt(this.app, `Ajouter à « ${key} »`);
        if (v !== null && v.trim()) await commit([...list, v.trim()]);
      });
      return;
    }
    // Objets (ex. Layout d'une ancienne définition) : lecture seule.
    renderValue(this.app, this.module.notes, cell, value, this.file?.path ?? "");
  }
}
