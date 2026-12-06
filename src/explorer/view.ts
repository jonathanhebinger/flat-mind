import { ItemView, Menu, Notice, TFile, WorkspaceLeaf, setIcon } from "obsidian";
import type { ExplorerModule } from "./module";
import { setHiddenInTree } from "./parents";

export const EXPLORER_VIEW = "flat-mind-explorer";
const DRAG_MIME = "application/x-flat-mind-path";

/**
 * Arborescence multi-parent. Une note apparaît sous chacun de ses parents ; chaque occurrence
 * ouvre le même fichier. Les enfants sont rendus à la demande et une note déjà présente plus
 * haut dans la même branche est affichée comme cycle, sans pouvoir être dépliée.
 */
export class ExplorerView extends ItemView {
  private expanded = new Set<string>();
  private treeEl!: HTMLElement;
  private draggedPath: string | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    private module: ExplorerModule,
  ) {
    super(leaf);
  }

  getViewType(): string {
    return EXPLORER_VIEW;
  }

  getDisplayText(): string {
    return "Flat Mind";
  }

  override getIcon(): string {
    return "network";
  }

  override async onOpen(): Promise<void> {
    const root = this.contentEl;
    root.empty();
    root.addClass("flat-mind-explorer");
    const toolbar = root.createDiv({ cls: "nav-header" }).createDiv({ cls: "nav-buttons-container" });
    this.toolbarButton(toolbar, "chevrons-down-up", "Tout replier", () => {
      this.expanded.clear();
      this.render();
    });
    this.toolbarButton(toolbar, "locate-fixed", "Révéler la note active", () => this.revealActive());
    const hiddenBtn = this.toolbarButton(toolbar, "eye", "Afficher les notes masquées", () => {
      this.module.setShowHidden(!this.module.showHidden);
      this.syncHiddenButton(hiddenBtn);
    });
    hiddenBtn.addClass("flat-mind-show-hidden");
    this.syncHiddenButton(hiddenBtn);
    this.treeEl = root.createDiv({ cls: "flat-mind-tree nav-files-container" });
    // Dépôt à la racine : rien à faire (une note sans parent est déjà à la racine).
    this.registerEvent(this.app.workspace.on("file-open", () => this.markActive()));
    this.render();
  }

  private toolbarButton(parent: HTMLElement, icon: string, label: string, onClick: () => void): HTMLElement {
    const btn = parent.createDiv({ cls: "clickable-icon nav-action-button", attr: { "aria-label": label } });
    setIcon(btn, icon);
    btn.addEventListener("click", onClick);
    return btn;
  }

  private syncHiddenButton(btn: HTMLElement): void {
    const on = this.module.showHidden;
    btn.toggleClass("is-active", on);
    btn.setAttribute("aria-pressed", String(on));
    btn.setAttribute("aria-label", on ? "Masquer à nouveau les notes masquées" : "Afficher les notes masquées");
    setIcon(btn, on ? "eye-off" : "eye");
  }

  /** Redessine l'arbre en conservant les branches dépliées et le défilement. */
  render(): void {
    if (!this.treeEl) return;
    const scroll = this.treeEl.scrollTop;
    this.treeEl.empty();
    const h = this.module.hierarchy;
    if (h.roots.length === 0) {
      const root = this.module.notes.root();
      this.treeEl.createDiv({
        cls: "pane-empty",
        text: root
          ? `Aucune note dans « ${root} ». Déplacez-y vos notes depuis l'explorateur de fichiers d'Obsidian, ou changez le dossier Flat Mind dans les réglages.`
          : "Aucune note.",
      });
      return;
    }
    for (const root of h.roots) this.renderNode(root, [], this.treeEl);
    this.markActive();
    this.treeEl.scrollTop = scroll;
  }

  private key(ancestors: string[], path: string): string {
    return [...ancestors, path].join("\u0000");
  }

  private renderNode(path: string, ancestors: string[], parentEl: HTMLElement): void {
    const h = this.module.hierarchy;
    const file = this.module.notes.fileByPath(path);
    if (!file) return;
    const isCycle = ancestors.includes(path);
    const children = isCycle ? [] : h.treeChildrenOf(path);
    const key = this.key(ancestors, path);
    const open = !isCycle && children.length > 0 && this.expanded.has(key);

    const item = parentEl.createDiv({ cls: "tree-item nav-folder flat-mind-node" });
    if (!open) item.addClass("is-collapsed");
    const self = item.createDiv({
      cls: "tree-item-self nav-folder-title is-clickable flat-mind-row",
      attr: { "data-path": path, draggable: "true" },
    });
    self.style.setProperty("--flat-mind-depth", String(ancestors.length));

    const toggle = self.createDiv({ cls: "tree-item-icon collapse-icon flat-mind-toggle" });
    if (children.length > 0) {
      setIcon(toggle, "right-triangle");
      if (!open) toggle.addClass("is-collapsed");
      toggle.addEventListener("click", (evt) => {
        evt.stopPropagation();
        this.toggle(key);
      });
    } else {
      toggle.addClass("is-leaf");
    }

    self.createDiv({ cls: "tree-item-inner nav-folder-title-content", text: this.module.notes.displayName(file) });
    const flair = self.createDiv({ cls: "tree-item-flair-outer" });
    const parentCount = h.parentsOf(path).length;
    if (h.hidden.has(path)) {
      self.addClass("is-hidden");
      const badge = flair.createSpan({ cls: "flat-mind-badge", attr: { "aria-label": "Note masquée (HiddenInTree)" } });
      setIcon(badge, "eye-off");
    }
    if (isCycle) {
      self.addClass("is-cycle");
      const badge = flair.createSpan({ cls: "flat-mind-badge", attr: { "aria-label": "Cycle : cette note est déjà un ancêtre dans cette branche" } });
      setIcon(badge, "repeat");
    } else if (parentCount > 1) {
      flair.createSpan({
        cls: "tree-item-flair flat-mind-badge",
        text: `×${parentCount}`,
        attr: { "aria-label": `${parentCount} parents` },
      });
    }
    const missing = h.missing.get(path);
    if (missing?.length) {
      const warn = flair.createSpan({ cls: "flat-mind-badge mod-warning", attr: { "aria-label": `Parent introuvable : ${missing.join(", ")}` } });
      setIcon(warn, "alert-triangle");
    }

    self.addEventListener("click", (evt) => {
      void this.module.plugin.openFile(file, evt.ctrlKey || evt.metaKey);
    });
    self.addEventListener("auxclick", (evt) => {
      if (evt.button === 1) void this.module.plugin.openFile(file, true);
    });
    self.addEventListener("contextmenu", (evt) => this.openMenu(evt, file, ancestors));
    this.bindDrag(self, path);

    if (open) {
      const childrenEl = item.createDiv({ cls: "tree-item-children nav-folder-children" });
      for (const child of children) this.renderNode(child, [...ancestors, path], childrenEl);
    }
  }

  private toggle(key: string): void {
    if (this.expanded.has(key)) this.expanded.delete(key);
    else this.expanded.add(key);
    this.render();
  }

  private bindDrag(el: HTMLElement, path: string): void {
    el.addEventListener("dragstart", (evt) => {
      this.draggedPath = path;
      evt.dataTransfer?.setData(DRAG_MIME, path);
      evt.dataTransfer?.setData("text/plain", path);
      if (evt.dataTransfer) evt.dataTransfer.effectAllowed = "link";
    });
    el.addEventListener("dragend", () => {
      this.draggedPath = null;
      this.treeEl.querySelectorAll(".is-drop-target").forEach((n) => n.removeClass("is-drop-target"));
    });
    el.addEventListener("dragover", (evt) => {
      if (!this.draggedSource()) return;
      evt.preventDefault();
      if (evt.dataTransfer) evt.dataTransfer.dropEffect = "link";
      el.addClass("is-drop-target");
    });
    el.addEventListener("dragleave", () => el.removeClass("is-drop-target"));
    el.addEventListener("drop", (evt) => {
      evt.preventDefault();
      el.removeClass("is-drop-target");
      const source = evt.dataTransfer?.getData(DRAG_MIME) || this.draggedSource();
      this.draggedPath = null;
      if (!source) return;
      const child = this.module.notes.fileByPath(source);
      const parent = this.module.notes.fileByPath(path);
      if (child && parent) void this.module.addParentWithNotice(child, parent);
    });
  }

  /** Chemin de la note glissée : depuis cet arbre ou depuis l'explorateur de fichiers d'Obsidian. */
  private draggedSource(): string | null {
    if (this.draggedPath) return this.draggedPath;
    const draggable = (this.app as any).dragManager?.draggable;
    const file = draggable?.file;
    if (file instanceof TFile && file.extension === "md" && this.module.notes.inScope(file.path)) return file.path;
    return null;
  }

  private openMenu(evt: MouseEvent, file: TFile, ancestors: string[]): void {
    const menu = new Menu();
    const parentPath = ancestors[ancestors.length - 1];
    menu.addItem((i) =>
      i
        .setTitle("Ouvrir dans un nouvel onglet")
        .setIcon("file-plus")
        .onClick(() => this.module.plugin.openFile(file, true)),
    );
    menu.addItem((i) =>
      i
        .setTitle("Ajouter un parent…")
        .setIcon("git-branch-plus")
        .onClick(() => this.module.pickParentFor(file)),
    );
    if (parentPath) {
      const parent = this.module.notes.fileByPath(parentPath);
      if (parent) {
        menu.addItem((i) =>
          i
            .setTitle(`Retirer de « ${this.module.notes.displayName(parent)} »`)
            .setIcon("unlink")
            .onClick(async () => {
              const ok = await this.module.parents.removeParent(file, parent);
              new Notice(ok ? "Parent retiré." : "Ce lien de parenté n'a pas été trouvé dans Parents.");
            }),
        );
      }
    }
    const hidden = this.module.hierarchy.hidden.has(file.path);
    menu.addItem((i) =>
      i
        .setTitle(hidden ? "Réafficher dans l'explorateur" : "Masquer dans l'explorateur")
        .setIcon(hidden ? "eye" : "eye-off")
        .onClick(() => setHiddenInTree(this.app, file, !hidden)),
    );
    const types = this.module.plugin.module("types");
    if (types) {
      menu.addItem((i) =>
        i
          .setTitle("Nouvelle note enfant…")
          .setIcon("file-plus-2")
          .onClick(() => types.openCreateModal({ parents: [file] })),
      );
    }
    menu.showAtMouseEvent(evt);
  }

  private markActive(): void {
    const active = this.app.workspace.getActiveFile()?.path;
    this.treeEl?.querySelectorAll<HTMLElement>(".flat-mind-row").forEach((el) => {
      el.toggleClass("is-active", el.dataset.path === active);
    });
  }

  /** Déplie la première branche menant à la note active. */
  revealActive(): void {
    const active = this.app.workspace.getActiveFile();
    if (!active) return;
    const h = this.module.hierarchy;
    // Remonter le premier chemin de parents jusqu'à une racine, sans boucler.
    const chain: string[] = [active.path];
    const seen = new Set(chain);
    let current = active.path;
    if (h.isMasked(active.path)) {
      new Notice("Cette note est masquée dans l'explorateur (HiddenInTree).");
      return;
    }
    while (!h.roots.includes(current)) {
      const next = h.treeParentsOf(current).find((p) => !seen.has(p));
      if (!next) break;
      chain.unshift(next);
      seen.add(next);
      current = next;
    }
    for (let i = 0; i < chain.length - 1; i++) this.expanded.add(this.key(chain.slice(0, i), chain[i]));
    this.render();
    this.treeEl.querySelector(".flat-mind-row.is-active")?.scrollIntoView({ block: "center" });
  }
}
