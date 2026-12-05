import { Notice, TFile } from "obsidian";
import { FeatureModule } from "../core/module";
import { ParentService } from "../explorer/parents";
import type { TypesModule } from "../types/module";
import { renderHeader, resolveHeader } from "./header";
import { LayoutModal } from "./layout-modal";
import { PROPERTIES_VIEW, PropertiesView } from "./panel";

/** Panneau latéral des propriétés et en-tête des fiches selon la disposition de leur type. */
export class PresentationModule extends FeatureModule {
  get types(): TypesModule {
    const types = this.plugin.module("types");
    if (!types) throw new Error("Le module Types et relations doit être actif.");
    return types;
  }

  override onload(): void {
    this.registerView(PROPERTIES_VIEW, (leaf) => new PropertiesView(leaf, this));
    this.addRibbonIcon("list-tree", "Flat Mind : propriétés", () => void this.openPanel());
    this.addCommand({ id: "panel-open", name: "Ouvrir le panneau des propriétés", callback: () => void this.openPanel() });
    this.addCommand({
      id: "layout-edit",
      name: "Disposition de l'en-tête du type…",
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || !this.plugin.module("types")) return false;
        const target = this.types.registry.isType(file) ? file : this.types.registry.typeOf(file).type?.def.path;
        if (!target) return false;
        if (!checking) {
          const typeFile = typeof target === "string" ? this.notes.fileByPath(target) : target;
          if (typeFile) this.openLayoutEditor(typeFile);
        }
        return true;
      },
    });
    const parents = new ParentService(this.app, this.notes);
    const unregister = this.plugin.decorations.addProvider("header", {
      order: 10,
      render: (file, el) => {
        const types = this.plugin.module("types");
        if (!types) return;
        const { type } = types.registry.typeOf(file);
        if (!type?.layout) return;
        const entries = resolveHeader(type.layout.header, type);
        let children: TFile[] | null = null;
        renderHeader(
          this.app,
          this.notes,
          el,
          file,
          entries,
          () => {
            if (!children) {
              const h = parents.build();
              children = h.childrenOf(file.path).map((p) => this.notes.fileByPath(p)).filter((f): f is TFile => !!f);
            }
            return children;
          },
          () => void this.openPanel(),
        );
      },
    });
    this.register(unregister);
  }

  async openPanel(): Promise<void> {
    const ws = this.app.workspace;
    let leaf = ws.getLeavesOfType(PROPERTIES_VIEW)[0];
    if (!leaf) {
      const created = ws.getRightLeaf(false);
      if (!created) return;
      await created.setViewState({ type: PROPERTIES_VIEW, active: false });
      leaf = created;
    }
    await ws.revealLeaf(leaf);
  }

  openLayoutEditor(typeFile: TFile): void {
    const type = this.types.registry.current.resolveType(typeFile.path);
    if (!type) {
      new Notice("Cette note n'est pas un type.");
      return;
    }
    new LayoutModal(this.app, typeFile, type, type.def.name).open();
  }
}
