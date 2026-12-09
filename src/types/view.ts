import { activatable } from "../ui/a11y";
import { ItemView, Menu, TFile, WorkspaceLeaf, debounce, setIcon } from "obsidian";
import { parseLink } from "../core/links";
import { sortByName } from "../core/notes";
import type { TypesModule } from "./module";
import { NewTypeModal } from "./ui";

export const TYPES_VIEW = "flat-mind-types";

/** Identifiant réservé aux notes de type système (`File · 0`, `Type · 0`). */
export const SYSTEM_TYPE_ID = "0";

/**
 * Onglet des types : les types d'usage courant du coffre, leur type étendu et leur nombre de fiches.
 * Les types système (identifiant `0`) restent dans le registre mais n'ont pas de ligne. Un type
 * ouvre sa définition ; chaque ligne crée une fiche de ce type ; déplié, il liste ses fiches.
 */
export class TypesView extends ItemView {
  private expanded = new Set<string>();
  private renderSoon = debounce(() => this.render(), 200, true);

  constructor(
    leaf: WorkspaceLeaf,
    private module: TypesModule,
  ) {
    super(leaf);
  }

  getViewType(): string {
    return TYPES_VIEW;
  }

  getDisplayText(): string {
    return "Types Flat Mind";
  }

  override getIcon(): string {
    return "shapes";
  }

  override async onOpen(): Promise<void> {
    this.contentEl.addClass("flat-mind-types-view");
    const refresh = () => this.renderSoon();
    this.registerEvent(this.app.metadataCache.on("changed", refresh));
    this.registerEvent(this.app.vault.on("create", refresh));
    this.registerEvent(this.app.vault.on("delete", refresh));
    this.registerEvent(this.app.vault.on("rename", refresh));
    this.render();
  }

  /** Fiches par chemin de type : notes dont `Type` désigne ce type. */
  private fichesByType(): Map<string, TFile[]> {
    const registry = this.module.registry;
    const result = new Map<string, TFile[]>();
    for (const file of this.module.notes.markdownFiles()) {
      const type = registry.typeOf(file).type;
      if (!type) continue;
      const list = result.get(type.def.path) ?? [];
      list.push(file);
      result.set(type.def.path, list);
    }
    return result;
  }

  render(): void {
    const el = this.contentEl;
    el.empty();
    const { registry, notes } = this.module;
    const model = registry.current;
    const toolbar = el.createDiv({ cls: "nav-header flat-mind-types-toolbar" }).createDiv({ cls: "nav-buttons-container" });
    const create = activatable(toolbar.createDiv({ cls: "clickable-icon nav-action-button flat-mind-type-create", attr: { "aria-label": "Créer un type" } }), "button");
    setIcon(create, "plus");
    create.addEventListener("click", () => new NewTypeModal(this.app, this.module).open());
    // Types système (identifiant réservé, pas le nom) : sans ligne, toujours résolus ailleurs.
    const types = sortByName(
      registry.typeFiles().filter((f) => notes.existingId(f) !== SYSTEM_TYPE_ID),
      (f) => this.module.typeLabel(f),
    );
    if (types.length === 0) {
      el.createDiv({ cls: "pane-empty", text: "Aucun type. Une note de type se reconnaît à `Fields`. Le bouton + en crée un." });
      return;
    }
    const fiches = this.fichesByType();
    const list = el.createDiv({ cls: "flat-mind-types-list" });
    for (const typeFile of types) {
      const def = model.defs.get(typeFile.path)!;
      const resolved = model.resolveType(typeFile.path);
      const own = sortByName(fiches.get(typeFile.path) ?? [], (f) => notes.displayName(f));
      const open = this.expanded.has(typeFile.path);
      const item = list.createDiv({ cls: "flat-mind-type-item", attr: { "data-path": typeFile.path } });
      const row = item.createDiv({ cls: "flat-mind-type-row" });
      const toggle = row.createDiv({ cls: "clickable-icon flat-mind-type-toggle", attr: { "aria-label": open ? "Replier" : "Déplier" } });
      setIcon(toggle, open ? "chevron-down" : "chevron-right");
      activatable(toggle, "button");
      toggle.setAttribute("aria-expanded", String(open));
      toggle.addEventListener("click", () => {
        if (open) this.expanded.delete(typeFile.path);
        else this.expanded.add(typeFile.path);
        this.render();
      });
      const name = row.createSpan({ cls: "flat-mind-type-name is-link", text: this.module.typeLabel(typeFile), attr: { "aria-label": "Ouvrir la définition du type" } });
      activatable(name, "link");
      name.addEventListener("click", () => void this.module.plugin.openFile(typeFile));
      if (def.extendsRaw !== undefined && def.extendsRaw !== null && def.extendsRaw !== "") {
        const link = parseLink(def.extendsRaw);
        const parent = (def.extendsPath && model.defs.get(def.extendsPath)?.name) ?? link?.display ?? link?.linkpath ?? String(def.extendsRaw);
        row.createSpan({ cls: "flat-mind-type-extends", text: `étend ${parent}` });
      }
      row.createSpan({ cls: "flat-mind-type-count", text: String(own.length), attr: { "aria-label": `${own.length} fiche(s) de ce type` } });
      const label = this.module.typeLabel(typeFile);
      const newFiche = () => this.module.openCreateModal({ type: typeFile });
      // Un seul raccourci visible, utilisable ligne repliée ; il ne replie ni n'ouvre le type.
      const add = activatable(row.createDiv({ cls: "clickable-icon flat-mind-type-new", attr: { "aria-label": `Nouvelle fiche « ${label} »` } }), "button");
      setIcon(add, "file-plus");
      add.addEventListener("click", (evt) => {
        evt.stopPropagation();
        newFiche();
      });
      row.addEventListener("contextmenu", (evt) => {
        evt.preventDefault();
        const menu = new Menu();
        menu.addItem((i) => i.setTitle("Nouvelle fiche").setIcon("file-plus").onClick(newFiche));
        menu.addItem((i) => i.setTitle("Ouvrir la définition").setIcon("file-text").onClick(() => void this.module.plugin.openFile(typeFile)));
        menu.showAtMouseEvent(evt);
      });
      const errors = resolved?.errors ?? def.errors;
      if (errors.length) {
        item.addClass("has-errors");
        const warn = row.createSpan({ cls: "flat-mind-type-error", attr: { "aria-label": errors.join("\n") } });
        setIcon(warn, "alert-triangle");
        item.createDiv({ cls: "flat-mind-type-errors mod-warning", text: errors.join(" · ") });
      }
      if (!open) continue;
      const body = item.createDiv({ cls: "flat-mind-type-fiches" });
      if (own.length === 0) body.createDiv({ cls: "flat-mind-empty", text: "Aucune fiche." });
      for (const f of own) {
        const link = body.createDiv({ cls: "flat-mind-type-fiche is-link", text: notes.displayName(f), attr: { "data-path": f.path } });
        activatable(link, "link", `Ouvrir ${notes.displayName(f)}`);
        link.addEventListener("click", () => void this.module.plugin.openFile(f));
      }
    }
  }
}
