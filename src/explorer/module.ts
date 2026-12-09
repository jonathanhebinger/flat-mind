import { perf } from "../core/perf";
import { Notice, TFile, debounce } from "obsidian";
import { FeatureModule } from "../core/module";
import { chooseNote } from "../ui/suggest";
import { Hierarchy } from "./hierarchy";
import { ParentService, describeAddParent } from "./parents";
import { EXPLORER_VIEW, ExplorerView } from "./view";

export class ExplorerModule extends FeatureModule {
  parents!: ParentService;
  hierarchy: Hierarchy = new Hierarchy([]);
  /** Affichage temporaire des notes masquées (non enregistré). */
  showHidden = false;
  private signature = "";
  private rebuildSoon = debounce(() => this.rebuild(), 250, true);

  override onload(): void {
    this.parents = new ParentService(this.app, this.notes);
    this.registerView(EXPLORER_VIEW, (leaf) => new ExplorerView(leaf, this));
    this.addRibbonIcon("network", "Flat Mind : explorateur", () => this.openView());
    this.addCommand({ id: "explorer-open", name: "Ouvrir l'explorateur", callback: () => this.openView() });
    this.addCommand({
      id: "explorer-add-parent",
      name: "Ajouter un parent à la note active",
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension !== "md" || !this.notes.inScope(file.path)) return false;
        if (!checking) void this.pickParentFor(file);
        return true;
      },
    });
    this.addCommand({
      id: "explorer-reveal",
      name: "Révéler la note active dans l'explorateur",
      callback: async () => {
        const view = await this.openView();
        view?.revealActive();
      },
    });
    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        if (this.notes.inScope(file.path)) this.rebuildSoon();
      }),
    );
    this.registerEvent(this.app.vault.on("create", () => this.rebuildSoon()));
    this.registerEvent(this.app.vault.on("delete", () => this.rebuildSoon()));
    this.registerEvent(this.app.vault.on("rename", () => this.rebuildSoon()));
    this.registerEvent(this.app.metadataCache.on("resolved", () => this.rebuildSoon()));
    this.rebuild();
  }

  /** Reconstruit le graphe ; l'arbre n'est redessiné que si la structure ou un titre a changé. */
  rebuild(force = false): void {
    const h = perf.time("Arbre : reconstruction du graphe (calcul)", () => this.parents.build({ showHidden: this.showHidden }));
    const signature = h.signature((p) => {
      const f = this.notes.fileByPath(p);
      return f ? this.notes.displayName(f) : p;
    });
    this.hierarchy = h;
    if (!force && signature === this.signature) return;
    this.signature = signature;
    for (const view of this.views()) view.render();
  }

  refresh(): void {
    this.rebuild(true);
  }

  setShowHidden(show: boolean): void {
    this.showHidden = show;
    this.rebuild(true);
  }

  private views(): ExplorerView[] {
    return this.app.workspace
      .getLeavesOfType(EXPLORER_VIEW)
      .map((l) => l.view)
      .filter((v): v is ExplorerView => v instanceof ExplorerView);
  }

  async openView(): Promise<ExplorerView | null> {
    const ws = this.app.workspace;
    let leaf = ws.getLeavesOfType(EXPLORER_VIEW)[0];
    if (!leaf) {
      const created = ws.getLeftLeaf(false);
      if (!created) return null;
      await created.setViewState({ type: EXPLORER_VIEW, active: true });
      leaf = created;
    }
    await ws.revealLeaf(leaf);
    return leaf.view instanceof ExplorerView ? leaf.view : null;
  }

  async pickParentFor(file: TFile): Promise<void> {
    this.rebuild();
    const h = this.hierarchy;
    const current = new Set(h.parentsOf(file.path));
    const candidates = this.notes
      .markdownFiles()
      .filter((f) => f.path !== file.path && !current.has(f.path) && !h.isSelfOrDescendant(f.path, file.path));
    const parent = await chooseNote(this.app, this.notes, candidates, `Nouveau parent pour « ${this.notes.displayName(file)} »`);
    if (parent) await this.addParentWithNotice(file, parent);
  }

  async addParentWithNotice(child: TFile, parent: TFile): Promise<void> {
    this.rebuild();
    try {
      const result = await this.parents.addParent(child, parent, this.hierarchy);
      new Notice(describeAddParent(result, this.notes.displayName(child), this.notes.displayName(parent)));
    } catch (error) {
      console.error(error);
      new Notice(`Échec de l'écriture de Parents dans « ${child.path} ».`);
    }
  }
}
