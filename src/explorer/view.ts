import { perf } from "../core/perf";
import { ItemView, Menu, Notice, TFile, WorkspaceLeaf, setIcon } from "obsidian";
import type { ExplorerModule } from "./module";
import { setHiddenInTree } from "./parents";
import { activatable } from "../ui/a11y";

export const EXPLORER_VIEW = "flat-mind-explorer";
const DRAG_MIME = "application/x-flat-mind-path";
/** Préfixe des clés de dépliage des dossiers physiques (les clés de notes sont des chemins de branche). */
const FOLDER_KEY = "dir:";

/** Dossier physique regroupant les notes sans parent visible qu'il contient. */
interface FolderGroup {
  /** Chemin relatif au dossier Flat Mind. */
  path: string;
  name: string;
  folders: FolderGroup[];
  notes: string[];
}

/** Dossier d'un chemin relatif ("" pour le dossier Flat Mind lui-même). */
function folderOf(relative: string): string {
  const i = relative.lastIndexOf("/");
  return i < 0 ? "" : relative.slice(0, i);
}

const collator = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });

/**
 * Arborescence multi-parent. Une note apparaît sous chacun de ses parents ; chaque occurrence
 * ouvre le même fichier. Les notes sans parent visible rangées dans un sous-dossier sont
 * regroupées sous ce dossier physique. Les enfants sont rendus à la demande ; une note déjà
 * présente plus haut dans la même branche est affichée comme cycle, sans pouvoir être dépliée.
 */
export class ExplorerView extends ItemView {
  private expanded = new Set<string>();
  private treeEl!: HTMLElement;
  private draggedPath: string | null = null;
  /** Clé de la ligne qui a le focus clavier, rétablie après chaque rendu. */
  private focusKey: string | null = null;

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
    perf.untilPaint("Arbre : ouverture de la vue (affiché)");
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
    // Filtre rapide : liste à plat des notes dont le titre, le nom de fichier ou un alias contient le texte.
    const search = root.createDiv({ cls: "search-input-container flat-mind-filter" });
    this.filterEl = search.createEl("input", { type: "search", attr: { placeholder: "Filtrer par titre ou alias…", "aria-label": "Filtrer les notes" } });
    this.filterEl.addEventListener("input", () => this.setFilter(this.filterEl!.value));
    this.filterEl.addEventListener("keydown", (evt) => {
      if (evt.key === "Escape") this.setFilter("");
    });
    const clear = activatable(search.createDiv({ cls: "search-input-clear-button", attr: { "aria-label": "Effacer le filtre" } }), "button");
    clear.addEventListener("click", () => this.setFilter(""));
    this.treeEl = root.createDiv({ cls: "flat-mind-tree nav-files-container", attr: { role: "tree", "aria-label": "Arborescence Flat Mind" } });
    this.treeEl.addEventListener("keydown", (evt) => this.onKeyDown(evt));
    this.treeEl.addEventListener("focusin", (evt) => {
      const row = (evt.target as HTMLElement).closest<HTMLElement>(".flat-mind-row, .flat-mind-folder-row");
      if (row?.dataset.key) {
        this.focusKey = row.dataset.key;
        this.syncTabStop();
      }
    });
    this.registerEvent(this.app.workspace.on("file-open", () => this.markActive()));
    this.render();
  }

  private toolbarButton(parent: HTMLElement, icon: string, label: string, onClick: () => void): HTMLElement {
    const btn = parent.createDiv({ cls: "clickable-icon nav-action-button", attr: { "aria-label": label } });
    setIcon(btn, icon);
    activatable(btn, "button");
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

  /** Racines affichées : dossiers physiques des notes sans parent visible, puis notes du niveau supérieur. */
  private layout(): FolderGroup {
    const h = this.module.hierarchy;
    const notes = this.module.notes;
    const top: FolderGroup = { path: "", name: "", folders: [], notes: [] };
    const groups = new Map<string, FolderGroup>([["", top]]);
    const groupFor = (path: string): FolderGroup => {
      let group = groups.get(path);
      if (group) return group;
      const parent = groupFor(folderOf(path));
      group = { path, name: path.slice(path.lastIndexOf("/") + 1), folders: [], notes: [] };
      parent.folders.push(group);
      groups.set(path, group);
      return group;
    };
    for (const root of h.roots) {
      // Une note épinglée (ShowAtRoot) reste au niveau supérieur, quel que soit son dossier.
      const folder = h.pinned.has(root) ? "" : folderOf(notes.relativePath(root));
      groupFor(folder).notes.push(root);
    }
    const sort = (group: FolderGroup) => {
      group.folders.sort((a, b) => collator.compare(a.name, b.name) || a.path.localeCompare(b.path));
      group.folders.forEach(sort);
    };
    sort(top);
    return top;
  }

  /** Redessine l'arbre en conservant les branches dépliées, le focus et le défilement. */
  private filter = "";
  private filterEl: HTMLInputElement | null = null;

  /** Applique ou efface le filtre ; un filtre vide rend l'arbre. */
  setFilter(text: string): void {
    this.filter = text.trim();
    if (this.filterEl && this.filterEl.value !== text) this.filterEl.value = text;
    this.render();
  }

  render(): void {
    perf.time("Arbre : rendu (calcul)", () => this.renderNow());
  }

  private renderNow(): void {
    if (!this.treeEl) return;
    const scroll = this.treeEl.scrollTop;
    this.treeEl.empty();
    if (this.filter) {
      this.renderFiltered();
      this.markActive();
      this.syncTabStop();
      return;
    }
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
    this.renderGroupContent(this.layout(), this.treeEl);
    this.markActive();
    this.restoreFocus();
    this.syncTabStop();
    this.treeEl.scrollTop = scroll;
  }

  /**
   * Résultats du filtre : chaque note une seule fois (même sous plusieurs parents), avec son chemin.
   * Les notes masquées n'y figurent que si leur affichage est demandé.
   */
  private renderFiltered(): void {
    const h = this.module.hierarchy;
    const notes = this.module.notes;
    const fold = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("fr");
    const query = fold(this.filter);
    const matches = h.paths
      .filter((p) => !h.isMasked(p))
      .map((p) => notes.fileByPath(p))
      .filter((f): f is TFile => !!f && fold(notes.searchText(f)).includes(query))
      .sort((a, b) => collator.compare(notes.displayName(a), notes.displayName(b)) || collator.compare(a.path, b.path));
    if (!matches.length) {
      this.treeEl.createDiv({ cls: "pane-empty", text: `Aucune note ne correspond à « ${this.filter} ».` });
      return;
    }
    for (const file of matches) {
      const title = notes.displayName(file);
      const relative = notes.relativePath(file.path);
      const self = this.treeEl.createDiv({ cls: "tree-item nav-file" }).createDiv({
        cls: "tree-item-self nav-file-title is-clickable flat-mind-row flat-mind-filter-row",
        attr: { "data-path": file.path, "data-key": `filter:${file.path}`, role: "treeitem", tabindex: "-1", "aria-label": `${title} — ${relative}` },
      });
      if (h.hidden.has(file.path)) self.addClass("is-hidden");
      const inner = self.createDiv({ cls: "tree-item-inner nav-file-title-content" });
      inner.createSpan({ cls: "tree-item-inner-text", text: title });
      inner.createSpan({ cls: "tree-item-inner-subtext flat-mind-subtext", text: ` ${relative}` });
      const aliases = notes.aliases(file).filter((a) => fold(a).includes(query) && !fold(title).includes(query));
      if (aliases.length) inner.createSpan({ cls: "flat-mind-filter-alias", text: ` (${aliases.join(", ")})` });
      const flair = self.createDiv({ cls: "tree-item-flair-outer" });
      const parentCount = h.parentsOf(file.path).length;
      if (parentCount > 1) flair.createSpan({ cls: "tree-item-flair flat-mind-badge", text: `×${parentCount}`, attr: { "aria-label": `${parentCount} parents` } });
      this.menuButton(flair, `Actions de ${title}`, (evt) => this.openMenu(evt, file, []));
      self.addEventListener("click", (evt) => void this.module.plugin.openFile(file, evt.ctrlKey || evt.metaKey));
      self.addEventListener("contextmenu", (evt) => this.openMenu(evt, file, []));
    }
  }

  private renderGroupContent(group: FolderGroup, parentEl: HTMLElement): void {
    for (const folder of group.folders) this.renderFolder(folder, parentEl);
    this.renderNotes(group.notes, [], parentEl);
  }

  private renderFolder(group: FolderGroup, parentEl: HTMLElement): void {
    const key = FOLDER_KEY + group.path;
    const open = this.expanded.has(key);
    const item = parentEl.createDiv({ cls: "tree-item nav-folder flat-mind-folder" });
    if (!open) item.addClass("is-collapsed");
    const self = item.createDiv({
      cls: "tree-item-self nav-folder-title is-clickable mod-collapsible flat-mind-folder-row",
      attr: {
        "data-folder": group.path,
        "data-key": key,
        role: "treeitem",
        "aria-expanded": String(open),
        "aria-label": `Dossier ${this.module.notes.scopedPath(group.path)}`,
        "data-tooltip-position": "right",
        tabindex: "-1",
      },
    });
    const toggle = self.createDiv({ cls: "tree-item-icon collapse-icon" });
    setIcon(toggle, "right-triangle");
    if (!open) toggle.addClass("is-collapsed");
    const icon = self.createSpan({ cls: "flat-mind-folder-icon" });
    setIcon(icon, open ? "folder-open" : "folder");
    self.createDiv({ cls: "tree-item-inner nav-folder-title-content", text: group.name });
    self.addEventListener("click", () => {
      this.focusKey = key;
      this.toggle(key);
    });
    self.addEventListener("contextmenu", (evt) => this.openFolderMenu(evt, group.path));
    if (this.module.plugin.module("types")) this.menuButton(self, `Actions du dossier ${group.name}`, (evt) => this.openFolderMenu(evt, group.path));
    if (open) {
      const childrenEl = item.createDiv({ cls: "tree-item-children nav-folder-children", attr: { role: "group" } });
      this.renderGroupContent(group, childrenEl);
    }
  }

  /** Notes sœurs ; un titre partagé par deux voisines est complété par le dossier de chacune. */
  private renderNotes(paths: string[], ancestors: string[], parentEl: HTMLElement): void {
    const notes = this.module.notes;
    const names = new Map<string, number>();
    const titles = paths.map((p) => {
      const file = notes.fileByPath(p);
      const title = file ? notes.displayName(file) : p;
      const k = title.toLocaleLowerCase("fr");
      names.set(k, (names.get(k) ?? 0) + 1);
      return title;
    });
    paths.forEach((path, i) => {
      const duplicate = (names.get(titles[i].toLocaleLowerCase("fr")) ?? 0) > 1;
      this.renderNode(path, ancestors, parentEl, duplicate);
    });
  }

  private key(ancestors: string[], path: string): string {
    return [...ancestors, path].join("\u0000");
  }

  private renderNode(path: string, ancestors: string[], parentEl: HTMLElement, showFolder: boolean): void {
    const h = this.module.hierarchy;
    const notes = this.module.notes;
    const file = notes.fileByPath(path);
    if (!file) return;
    const isCycle = ancestors.includes(path);
    const children = isCycle ? [] : h.treeChildrenOf(path);
    const key = this.key(ancestors, path);
    const open = !isCycle && children.length > 0 && this.expanded.has(key);
    const relative = notes.relativePath(path);
    const title = notes.displayName(file);

    const item = parentEl.createDiv({ cls: "tree-item nav-file flat-mind-node" });
    if (!open) item.addClass("is-collapsed");
    const self = item.createDiv({
      cls: "tree-item-self nav-file-title is-clickable flat-mind-row",
      attr: {
        "data-path": path,
        "data-key": key,
        draggable: "true",
        role: "treeitem",
        "aria-label": `${title} — ${relative}`,
        "data-tooltip-position": "right",
        tabindex: "-1",
      },
    });

    // Chevron distinct du titre : il déplie la note ; le titre ouvre le fichier.
    const toggle = self.createDiv({ cls: "tree-item-icon collapse-icon flat-mind-toggle" });
    if (children.length > 0) {
      self.addClass("mod-collapsible");
      self.setAttribute("aria-expanded", String(open));
      setIcon(toggle, "right-triangle");
      if (!open) toggle.addClass("is-collapsed");
      toggle.setAttribute("aria-label", open ? "Replier" : "Déplier");
      toggle.addEventListener("click", (evt) => {
        evt.stopPropagation();
        this.focusKey = key;
        this.toggle(key);
      });
    } else {
      toggle.addClass("is-leaf");
    }

    const inner = self.createDiv({ cls: "tree-item-inner nav-file-title-content" });
    inner.createSpan({ cls: "tree-item-inner-text", text: title });
    if (showFolder) {
      const folder = folderOf(relative);
      inner.createSpan({ cls: "tree-item-inner-subtext flat-mind-subtext", text: ` ${folder || "/"}` });
    }
    const flair = self.createDiv({ cls: "tree-item-flair-outer" });
    const parentCount = h.parentsOf(path).length;
    if (h.hidden.has(path)) {
      self.addClass("is-hidden");
      this.badge(flair, "eye-off", "Note masquée (HiddenInTree)");
    }
    if (isCycle) {
      self.addClass("is-cycle");
      this.badge(flair, "repeat", "Cycle : cette note est déjà un ancêtre dans cette branche");
    } else if (parentCount > 1) {
      flair.createSpan({
        cls: "tree-item-flair flat-mind-badge",
        text: `×${parentCount}`,
        attr: { "aria-label": `${parentCount} parents`, role: "img" },
      });
    }
    const missing = h.missing.get(path);
    if (missing?.length) this.badge(flair, "alert-triangle", `Parent introuvable : ${missing.join(", ")}`, "mod-warning");

    self.addEventListener("click", (evt) => {
      this.focusKey = key;
      void this.module.plugin.openFile(file, evt.ctrlKey || evt.metaKey);
    });
    self.addEventListener("auxclick", (evt) => {
      if (evt.button === 1) void this.module.plugin.openFile(file, true);
    });
    self.addEventListener("contextmenu", (evt) => this.openMenu(evt, file, ancestors));
    this.menuButton(flair, `Actions de ${title}`, (evt) => this.openMenu(evt, file, ancestors));
    this.bindDrag(self, path);

    if (open) {
      const childrenEl = item.createDiv({ cls: "tree-item-children nav-folder-children", attr: { role: "group" } });
      this.renderNotes(children, [...ancestors, path], childrenEl);
    }
  }

  private badge(parent: HTMLElement, icon: string, label: string, cls = ""): void {
    const badge = parent.createSpan({ cls: `flat-mind-badge ${cls}`.trim(), attr: { "aria-label": label, role: "img" } });
    setIcon(badge, icon);
  }

  private toggle(key: string): void {
    const opening = !this.expanded.has(key);
    if (opening) this.expanded.add(key);
    else this.expanded.delete(key);
    perf.untilPaint(opening ? "Arbre : dépliage (affiché)" : "Arbre : repli (affiché)");
    this.render();
  }

  // Clavier : flèches haut/bas pour passer d'une ligne à l'autre, droite/gauche pour déplier ou
  // replier, Entrée pour ouvrir la note ou plier le dossier.
  private rowsInOrder(): HTMLElement[] {
    return [...this.treeEl.querySelectorAll<HTMLElement>(".flat-mind-row, .flat-mind-folder-row")];
  }

  /**
   * Un seul arrêt de tabulation dans l'arbre : la ligne courante (sinon la première). Tab y entre,
   * Maj+Tab en sort ; les flèches déplacent la ligne courante.
   */
  private syncTabStop(): void {
    const rows = this.rowsInOrder();
    const current = rows.find((r) => r.dataset.key === this.focusKey) ?? rows[0];
    for (const r of rows) r.tabIndex = r === current ? 0 : -1;
  }

  private focusRow(row: HTMLElement | undefined): void {
    if (!row) return;
    this.treeEl.querySelectorAll(".has-focus").forEach((el) => el.removeClass("has-focus"));
    row.addClass("has-focus");
    this.focusKey = row.dataset.key ?? null;
    this.syncTabStop();
    row.focus();
  }

  private restoreFocus(): void {
    if (!this.focusKey) return;
    const row = this.rowsInOrder().find((r) => r.dataset.key === this.focusKey);
    if (row) row.addClass("has-focus");
    if (row && this.treeEl.contains(document.activeElement)) row.focus();
  }

  private onKeyDown(evt: KeyboardEvent): void {
    const rows = this.rowsInOrder();
    if (!rows.length) return;
    const index = rows.findIndex((r) => r.dataset.key === this.focusKey);
    const row = rows[index];
    const key = row?.dataset.key;
    const collapsible = row?.hasClass("mod-collapsible") && !row.hasClass("is-cycle");
    switch (evt.key) {
      case "ArrowDown":
        this.focusRow(rows[Math.min(index + 1, rows.length - 1)]);
        break;
      case "ArrowUp":
        this.focusRow(rows[Math.max(index - 1, 0)]);
        break;
      case "ArrowRight":
        if (key && collapsible && !this.expanded.has(key)) this.toggle(key);
        else this.focusRow(rows[index + 1]);
        break;
      case "ArrowLeft":
        if (key && this.expanded.has(key)) this.toggle(key);
        break;
      case "Enter":
        row?.click();
        break;
      case "ContextMenu":
      case "F10": {
        if (evt.key === "F10" && !evt.shiftKey) return;
        if (!row) return;
        const r = row.getBoundingClientRect();
        row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.left, clientY: r.bottom }));
        break;
      }
      default:
        return;
    }
    evt.preventDefault();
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
      this.treeEl.querySelectorAll(".is-being-dragged-over").forEach((n) => n.removeClass("is-being-dragged-over"));
    });
    el.addEventListener("dragover", (evt) => {
      if (!this.draggedSource()) return;
      evt.preventDefault();
      if (evt.dataTransfer) evt.dataTransfer.dropEffect = "link";
      el.addClass("is-being-dragged-over");
    });
    el.addEventListener("dragleave", () => el.removeClass("is-being-dragged-over"));
    el.addEventListener("drop", (evt) => {
      evt.preventDefault();
      el.removeClass("is-being-dragged-over");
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

  /**
   * Bouton « ⋯ » d'une ligne : le même menu que le clic droit, au toucher (iOS ne déclenche pas
   * de clic droit par appui long). Toujours visible sur mobile, au survol sur ordinateur.
   */
  private menuButton(parent: HTMLElement, label: string, open: (evt: MouseEvent) => void): void {
    // Hors de l'ordre de tabulation : dans l'arbre, la touche Menu (ou Maj+F10) ouvre le même menu.
    const btn = parent.createDiv({ cls: "clickable-icon flat-mind-row-menu", attr: { "aria-label": label, role: "button", tabindex: "-1" } });
    setIcon(btn, "more-horizontal");
    btn.addEventListener("click", (evt) => {
      evt.stopPropagation();
      evt.preventDefault();
      open(evt);
    });
  }

  private openFolderMenu(evt: MouseEvent, folder: string): void {
    const types = this.module.plugin.module("types");
    if (!types) return;
    evt.preventDefault();
    const menu = new Menu();
    menu.addItem((i) =>
      i
        .setTitle("Nouvelle fiche dans ce dossier…")
        .setIcon("file-plus-2")
        .onClick(() => types.openCreateModal({ folder })),
    );
    menu.showAtMouseEvent(evt);
  }

  private openMenu(evt: MouseEvent, file: TFile, ancestors: string[]): void {
    evt.preventDefault();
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
    menu.addSeparator();
    menu.addItem((i) =>
      i
        .setTitle("Supprimer la note…")
        .setIcon("trash-2")
        .setWarning(true)
        .onClick(() => this.module.plugin.references.deleteWithConfirmation(file)),
    );
    menu.showAtMouseEvent(evt);
  }

  private markActive(): void {
    const active = this.app.workspace.getActiveFile()?.path;
    this.treeEl?.querySelectorAll<HTMLElement>(".flat-mind-row").forEach((el) => {
      el.toggleClass("is-active", el.dataset.path === active);
    });
  }

  /** Déplie les dossiers et la première branche visible menant à la note active. */
  revealActive(): void {
    const active = this.app.workspace.getActiveFile();
    if (!active) return;
    const h = this.module.hierarchy;
    if (!this.module.notes.inScope(active.path)) {
      new Notice("Cette note est hors du dossier Flat Mind.");
      return;
    }
    if (h.isMasked(active.path)) {
      new Notice("Cette note est masquée dans l'explorateur (HiddenInTree).");
      return;
    }
    // Remonter le premier chemin de parents visibles jusqu'à une racine, sans boucler.
    const chain: string[] = [active.path];
    const seen = new Set(chain);
    let current = active.path;
    while (!h.roots.includes(current)) {
      const next = h.treeParentsOf(current).find((p) => !seen.has(p));
      if (!next) break;
      chain.unshift(next);
      seen.add(next);
      current = next;
    }
    // La racine de la branche est peut-être regroupée sous un dossier physique.
    if (!h.pinned.has(chain[0])) {
      const folder = folderOf(this.module.notes.relativePath(chain[0]));
      const parts = folder ? folder.split("/") : [];
      for (let i = 1; i <= parts.length; i++) this.expanded.add(FOLDER_KEY + parts.slice(0, i).join("/"));
    }
    for (let i = 0; i < chain.length - 1; i++) this.expanded.add(this.key(chain.slice(0, i), chain[i]));
    this.focusKey = this.key(chain.slice(0, -1), active.path);
    this.render();
    this.treeEl.querySelector(".flat-mind-row.is-active")?.scrollIntoView({ block: "center" });
  }
}
