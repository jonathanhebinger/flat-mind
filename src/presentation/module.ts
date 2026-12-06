import { Notice, TFile } from "obsidian";
import { FeatureModule } from "../core/module";
import type { TypesModule } from "../types/module";
import { renderZone } from "./layout-view";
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
      name: "Disposition des fiches du type…",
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
    // Disposition du type : en-tête au-dessus du corps, pied de note en dessous.
    for (const zone of ["header", "footer"] as const) {
      const unregister = this.plugin.decorations.addProvider(`layout-${zone}`, {
        order: 10,
        position: zone === "header" ? "top" : "bottom",
        render: (file, el) => {
          const types = this.plugin.module("types");
          if (!types) return;
          const { type } = types.registry.typeOf(file);
          if (type) renderZone(this, type, file, el, zone, () => void this.openPanel());
        },
      });
      this.register(unregister);
    }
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
