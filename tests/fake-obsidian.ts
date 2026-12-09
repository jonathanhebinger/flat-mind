/**
 * Implémentation en mémoire du sous-ensemble de l'API Obsidian utilisé par Flat Mind.
 * Sert aux tests : coffre, cache de métadonnées, frontmatter, renommage avec mise à jour des liens.
 */
import { parse as yamlParse, stringify as yamlStringify } from "yaml";

export type EventRef = { name: string; cb: (...args: any[]) => any; owner: Events };

export class Events {
  private handlers = new Map<string, ((...args: any[]) => any)[]>();
  on(name: string, cb: (...args: any[]) => any): EventRef {
    const list = this.handlers.get(name) ?? [];
    list.push(cb);
    this.handlers.set(name, list);
    return { name, cb, owner: this };
  }
  offref(ref: EventRef): void {
    const list = this.handlers.get(ref.name) ?? [];
    this.handlers.set(ref.name, list.filter((c) => c !== ref.cb));
  }
  trigger(name: string, ...args: any[]): void {
    for (const cb of [...(this.handlers.get(name) ?? [])]) cb(...args);
  }
  listenerCount(name: string): number {
    return (this.handlers.get(name) ?? []).length;
  }
}

export class Component {
  private children: Component[] = [];
  private cleanups: (() => void)[] = [];
  private loaded = false;
  load(): void {
    if (this.loaded) return;
    this.loaded = true;
    this.onload();
    for (const c of this.children) c.load();
  }
  onload(): void {}
  unload(): void {
    if (!this.loaded) return;
    this.loaded = false;
    for (const c of [...this.children]) c.unload();
    this.children = [];
    const cleanups = this.cleanups;
    this.cleanups = [];
    for (const fn of cleanups) fn();
    this.onunload();
  }
  onunload(): void {}
  addChild<T extends Component>(c: T): T {
    this.children.push(c);
    if (this.loaded) c.load();
    return c;
  }
  removeChild<T extends Component>(c: T): T {
    this.children = this.children.filter((x) => x !== c);
    c.unload();
    return c;
  }
  register(cb: () => any): void {
    this.cleanups.push(cb);
  }
  registerEvent(ref: EventRef): void {
    this.register(() => ref.owner.offref(ref));
  }
  registerDomEvent(target: any, type: string, cb: (e: any) => any): void {
    target?.addEventListener?.(type, cb);
    this.register(() => target?.removeEventListener?.(type, cb));
  }
  registerInterval(id: number): number {
    return id;
  }
}

export class TAbstractFile {
  path = "";
  name = "";
  parent: TFolder | null = null;
  vault!: Vault;
}

export class TFolder extends TAbstractFile {
  children: TAbstractFile[] = [];
  isRoot(): boolean {
    return this.path === "/";
  }
}

export class TFile extends TAbstractFile {
  basename = "";
  extension = "";
  stat = { ctime: 0, mtime: 0, size: 0 };
}

export function normalizePath(path: string): string {
  return path.replace(/\\/g, "/").replace(/\/+/g, "/").replace(/^\/|\/$/g, "") || "/";
}

export function parseYaml(text: string): any {
  return yamlParse(text);
}

export function stringifyYaml(obj: any): string {
  return yamlStringify(obj);
}

const FM = /^---\r?\n([\s\S]*?)\r?\n?---[ \t]*(?:\r?\n|$)/;

export function getFrontMatterInfo(content: string) {
  const m = FM.exec(content);
  if (!m) return { exists: false, frontmatter: "", from: 0, to: 0, contentStart: 0 };
  return { exists: true, frontmatter: m[1], from: 4, to: 4 + m[1].length, contentStart: m[0].length };
}

export class Vault extends Events {
  getName(): string {
    return "Test";
  }
  files = new Map<string, { file: TFile; content: string }>();
  folders = new Set<string>(["/"]);
  failWrites = new Set<string>();
  clock = 1_700_000_000_000;
  constructor(public app: App) {
    super();
  }
  private makeFile(path: string): TFile {
    const f = new TFile();
    this.setPath(f, path);
    f.vault = this;
    f.stat = { ctime: this.clock, mtime: this.clock, size: 0 };
    return f;
  }
  setPath(f: TFile, path: string): void {
    f.path = path;
    f.name = path.split("/").pop()!;
    const dot = f.name.lastIndexOf(".");
    f.basename = dot > 0 ? f.name.slice(0, dot) : f.name;
    f.extension = dot > 0 ? f.name.slice(dot + 1) : "";
    const folder = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "/";
    const parent = new TFolder();
    parent.path = folder;
    f.parent = parent;
  }
  /** Ajoute un fichier sans événement (état initial du coffre). */
  seed(path: string, content: string): TFile {
    const f = this.makeFile(path);
    this.files.set(path, { file: f, content });
    this.app.metadataCache.index(f, content);
    return f;
  }
  getMarkdownFiles(): TFile[] {
    return [...this.files.values()].map((e) => e.file).filter((f) => f.extension === "md");
  }
  /** Fichiers et dossiers (créés ou impliqués par un chemin de fichier). */
  getAllLoadedFiles(): TAbstractFile[] {
    const folders = new Set(this.folders);
    for (const p of this.files.keys()) {
      const parts = p.split("/");
      for (let i = 1; i < parts.length; i++) folders.add(parts.slice(0, i).join("/"));
    }
    return [...[...folders].map((p) => this.getAbstractFileByPath(p)!).filter(Boolean), ...[...this.files.values()].map((e) => e.file)];
  }
  getAbstractFileByPath(path: string): TAbstractFile | null {
    const e = this.files.get(path);
    if (e) return e.file;
    const implied = [...this.files.keys()].some((p) => p.startsWith(path + "/"));
    if (this.folders.has(path) || implied) {
      const f = new TFolder();
      f.path = path;
      return f;
    }
    return null;
  }
  async create(path: string, content: string): Promise<TFile> {
    if (this.files.has(path)) throw new Error("File already exists.");
    const f = this.makeFile(path);
    this.files.set(path, { file: f, content });
    this.trigger("create", f);
    this.app.metadataCache.update(f, content);
    return f;
  }
  async createFolder(path: string): Promise<void> {
    this.folders.add(path);
  }
  async read(f: TFile): Promise<string> {
    return this.files.get(f.path)!.content;
  }
  cachedRead(f: TFile): Promise<string> {
    return this.read(f);
  }
  async modify(f: TFile, content: string): Promise<void> {
    if (this.failWrites.has(f.path)) throw new Error("Écriture refusée (test).");
    const e = this.files.get(f.path)!;
    if (e.content === content) return;
    e.content = content;
    this.clock += 60_000;
    f.stat.mtime = this.clock;
    this.trigger("modify", f);
    this.app.metadataCache.update(f, content);
  }
  async rename(f: TFile, newPath: string): Promise<void> {
    const e = this.files.get(f.path)!;
    const old = f.path;
    this.files.delete(old);
    this.setPath(f, newPath);
    this.files.set(newPath, e);
    this.app.metadataCache.move(old, newPath);
    this.trigger("rename", f, old);
  }
  async delete(f: TFile): Promise<void> {
    this.files.delete(f.path);
    this.app.metadataCache.forget(f.path);
    this.trigger("delete", f);
  }
  content(path: string): string {
    return this.files.get(path)!.content;
  }
}

interface CacheEntry {
  frontmatter?: Record<string, unknown>;
  links: string[];
  /** Liens du corps (hors frontmatter), comme `links` / `embeds` d'Obsidian. */
  body: { link: string; embed: boolean }[];
}

export class MetadataCache extends Events {
  private cache = new Map<string, CacheEntry>();
  resolvedLinks: Record<string, Record<string, number>> = {};
  constructor(public app: App) {
    super();
  }
  index(f: TFile, content: string): CacheEntry {
    const m = FM.exec(content);
    let frontmatter: Record<string, unknown> | undefined;
    if (m) {
      try {
        frontmatter = (yamlParse(m[1]) ?? {}) as Record<string, unknown>;
      } catch {
        frontmatter = undefined;
      }
    }
    const links = [...content.matchAll(/\[\[([^\]|#]+)/g)].map((x) => x[1].trim());
    const bodyText = m ? content.slice(m[0].length) : content;
    const body = [...bodyText.matchAll(/(!?)\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)].map((x) => ({ link: x[2].trim(), embed: x[1] === "!" }));
    const entry = { frontmatter, links, body };
    this.cache.set(f.path, entry);
    return entry;
  }
  update(f: TFile, content: string): void {
    const entry = this.index(f, content);
    this.recomputeLinks();
    this.trigger("changed", f, content, { frontmatter: entry.frontmatter });
  }
  forget(path: string): void {
    this.cache.delete(path);
    this.recomputeLinks();
  }
  move(oldPath: string, newPath: string): void {
    const e = this.cache.get(oldPath);
    this.cache.delete(oldPath);
    if (e) this.cache.set(newPath, e);
    this.recomputeLinks();
  }
  recomputeLinks(): void {
    const result: Record<string, Record<string, number>> = {};
    for (const [path, entry] of this.cache) {
      const links: Record<string, number> = {};
      for (const l of entry.links) {
        const dest = this.getFirstLinkpathDest(l, path);
        if (dest) links[dest.path] = (links[dest.path] ?? 0) + 1;
      }
      result[path] = links;
    }
    this.resolvedLinks = result;
  }
  getFileCache(f: TFile): { frontmatter?: Record<string, unknown>; links?: { link: string }[]; embeds?: { link: string }[] } | null {
    const e = this.cache.get(f.path);
    if (!e) return null;
    const links = e.body.filter((b) => !b.embed).map((b) => ({ link: b.link }));
    const embeds = e.body.filter((b) => b.embed).map((b) => ({ link: b.link }));
    return { frontmatter: e.frontmatter, ...(links.length ? { links } : {}), ...(embeds.length ? { embeds } : {}) };
  }
  getFirstLinkpathDest(linkpath: string, _source: string): TFile | null {
    const files = this.app.vault.getMarkdownFiles();
    const lp = linkpath.replace(/\.md$/i, "").toLowerCase();
    return (
      files.find((f) => f.path.replace(/\.md$/i, "").toLowerCase() === lp) ??
      files
        .filter((f) => f.basename.toLowerCase() === lp.split("/").pop())
        .sort((a, b) => a.path.length - b.path.length)[0] ??
      null
    );
  }
  fileToLinktext(f: TFile, _source: string, _omit = true): string {
    const same = this.app.vault.getMarkdownFiles().filter((x) => x.basename === f.basename);
    return same.length > 1 ? f.path.replace(/\.md$/, "") : f.basename;
  }
}

export class FileManager {
  constructor(public app: App) {}
  /** Mise à la corbeille : suppression du fichier et événement « delete ». */
  async trashFile(f: TFile): Promise<void> {
    await this.app.vault.delete(f);
  }
  async processFrontMatter(f: TFile, fn: (fm: any) => void): Promise<void> {
    const content = await this.app.vault.read(f);
    const m = FM.exec(content);
    const fm = m ? ((yamlParse(m[1]) ?? {}) as Record<string, unknown>) : {};
    fn(fm);
    const body = m ? content.slice(m[0].length) : content;
    await this.app.vault.modify(f, `---\n${yamlStringify(fm)}---\n${body}`);
  }
  async renameFile(f: TFile, newPath: string): Promise<void> {
    const oldBase = f.basename;
    await this.app.vault.rename(f, newPath);
    const newBase = f.basename;
    if (oldBase === newBase) return;
    for (const other of this.app.vault.getMarkdownFiles()) {
      const content = await this.app.vault.read(other);
      const escaped = oldBase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const next = content.replace(new RegExp(`\\[\\[${escaped}(?=[\\]|#])`, "g"), `[[${newBase}`);
      if (next !== content) await this.app.vault.modify(other, next);
    }
  }
}

export class Workspace extends Events {
  active: TFile | null = null;
  opened: string[] = [];
  getActiveFile(): TFile | null {
    return this.active;
  }
  getLeaf() {
    return {
      openFile: async (f: TFile) => {
        this.active = f;
        this.opened.push(f.path);
      },
    };
  }
  onLayoutReady(cb: () => void): void {
    cb();
  }
  /** Volets ouverts simulés : `{ view }` par volet. */
  leaves: { view: unknown }[] = [];
  iterateAllLeaves(cb: (leaf: { view: unknown }) => void): void {
    this.leaves.forEach(cb);
  }
  getLeavesOfType(): any[] {
    return [];
  }
  detachLeavesOfType(type: string): void {
    this.detached.push(type);
  }
  detached: string[] = [];
}

export class App {
  /** Stockage local de l'appareil, partagé entre « redémarrages » dans un même test. */
  static localStorage = new Map<string, unknown>();
  loadLocalStorage(key: string): unknown {
    return App.localStorage.has(key) ? JSON.parse(JSON.stringify(App.localStorage.get(key))) : null;
  }
  saveLocalStorage(key: string, data: unknown): void {
    if (data === null) App.localStorage.delete(key);
    else App.localStorage.set(key, JSON.parse(JSON.stringify(data)));
  }
  vault: Vault;
  metadataCache: MetadataCache;
  fileManager: FileManager;
  workspace = new Workspace();
  viewRegistry = {
    views: new Set<string>(),
    unregisterView: (type: string) => this.viewRegistry.views.delete(type),
  };
  constructor() {
    this.metadataCache = new MetadataCache(this);
    this.vault = new Vault(this);
    this.fileManager = new FileManager(this);
  }
}

export class Notice {
  static messages: string[] = [];
  constructor(message: string) {
    Notice.messages.push(message);
  }
}

export class Plugin extends Component {
  commands = new Map<string, any>();
  ribbon: { title: string; removed: boolean }[] = [];
  data: any = null;
  constructor(
    public app: App,
    public manifest: { id: string },
  ) {
    super();
  }
  addCommand(cmd: any) {
    this.commands.set(cmd.id, cmd);
    return { ...cmd, id: `${this.manifest.id}:${cmd.id}` };
  }
  removeCommand(id: string) {
    this.commands.delete(id);
  }
  registerView(type: string) {
    this.app.viewRegistry.views.add(type);
  }
  addRibbonIcon(_icon: string, title: string) {
    const entry = { title, removed: false };
    this.ribbon.push(entry);
    return { remove: () => (entry.removed = true) } as any;
  }
  addSettingTab() {}
  async loadData() {
    return this.data;
  }
  async saveData(d: any) {
    this.data = JSON.parse(JSON.stringify(d));
  }
}

export const apiVersion = "1.7.7";
/** Langue d'Obsidian simulée (1.8.7+) : français par défaut, comme le coffre de référence. */
let fakeLanguage = "fr";
export function getLanguage(): string {
  return fakeLanguage;
}
export function setFakeLanguage(lang: string): void {
  fakeLanguage = lang;
}
export const Platform = { isMobile: false, isDesktopApp: true, isAndroidApp: false, isIosApp: false, isPhone: false, isTablet: false };

export function debounce<T extends unknown[]>(cb: (...args: T) => unknown) {
  const fn = (...args: T) => {
    cb(...args);
  };
  return Object.assign(fn, { cancel: () => fn, run: () => undefined });
}

// Éléments d'interface : non utilisés par les tests, présents pour l'import des modules.
class Dummy {
  constructor(..._args: any[]) {}
}
export class ItemView extends Component {
  app: any;
  containerEl: HTMLElement;
  contentEl: HTMLElement;
  constructor(public leaf: any) {
    super();
    this.app = leaf.app;
    this.containerEl = document.createElement("div");
    this.contentEl = this.containerEl.appendChild(document.createElement("div"));
  }
  async onOpen(): Promise<void> {}
}
export class MarkdownView extends Dummy {}
export class WorkspaceLeaf extends Dummy {}
export class MenuItem {
  title = "";
  icon = "";
  handler: (() => any) | null = null;
  setTitle(title: string) {
    this.title = title;
    return this;
  }
  setIcon(icon: string) {
    this.icon = icon;
    return this;
  }
  setSection() {
    return this;
  }
  disabled = false;
  setDisabled(d: boolean) {
    this.disabled = d;
    return this;
  }
  warning = false;
  setWarning(w: boolean) {
    this.warning = w;
    return this;
  }
  onClick(cb: () => any) {
    this.handler = cb;
    return this;
  }
}
/** Menu contextuel : enregistre ses entrées ; le dernier menu affiché est dans `Menu.last`. */
export class Menu {
  static last: Menu | null = null;
  items: MenuItem[] = [];
  addItem(cb: (item: MenuItem) => any) {
    const item = new MenuItem();
    cb(item);
    this.items.push(item);
    return this;
  }
  addSeparator() {
    return this;
  }
  showAtMouseEvent() {
    Menu.last = this;
  }
  showAtPosition() {
    Menu.last = this;
  }
}
export class PluginSettingTab extends Dummy {}
export function setIcon(): void {}

export type Command = any;
export type IconName = string;
export type View = any;
export type FuzzyMatch<T> = { item: T };

/** Composants d'interface minimaux, rendus dans le DOM (tests sous jsdom). */
type Cb<T> = ((value: T) => any) | null;
const el = (tag: string, parent?: HTMLElement, cls?: string): any => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  parent?.appendChild(e);
  return e;
};
export class Modal {
  static opened: Modal[] = [];
  containerEl: HTMLElement;
  modalEl: HTMLElement;
  titleEl: HTMLElement;
  contentEl: HTMLElement;
  constructor(public app: any) {
    this.containerEl = el("div", undefined, "modal-container");
    this.modalEl = el("div", this.containerEl, "modal");
    this.titleEl = el("div", this.modalEl, "modal-title");
    this.contentEl = el("div", this.modalEl, "modal-content");
  }
  open(): void {
    Modal.opened.push(this);
    this.onOpen();
  }
  close(): void {
    Modal.opened = Modal.opened.filter((m) => m !== this);
    this.onClose();
  }
  onOpen(): void {}
  onClose(): void {}
}
export class FuzzySuggestModal<T> extends Modal {
  placeholder = "";
  setPlaceholder(p: string): void {
    this.placeholder = p;
  }
  getItems(): T[] {
    return [];
  }
  instructions: { command: string; purpose: string }[] = [];
  setInstructions(i: { command: string; purpose: string }[]): void {
    this.instructions = i;
  }
  /** Recherche simplifiée : le texte de l'élément contient la requête, sans tenir compte de la casse. */
  getSuggestions(query: string): { item: T; match: { score: number; matches: number[][] } }[] {
    const q = query.trim().toLowerCase();
    return this.getItems()
      .filter((item) => (this as any).getItemText(item).toLowerCase().includes(q))
      .map((item) => ({ item, match: { score: 0, matches: [] } }));
  }
  /** Choix simulé d'un élément, comme un clic dans la liste. */
  choose(item: T): void {
    (this as any).onChooseItem(item, new MouseEvent("click"));
    this.close();
  }
}
abstract class ValueComponent<T> {
  protected cb: Cb<T> = null;
  onChange(cb: (value: T) => any): this {
    this.cb = cb;
    return this;
  }
}
export class TextComponent extends ValueComponent<string> {
  inputEl: HTMLInputElement;
  constructor(containerEl: HTMLElement, tag = "input") {
    super();
    this.inputEl = el(tag, containerEl);
    this.inputEl.addEventListener("input", () => this.cb?.(this.inputEl.value));
  }
  setValue(v: string): this {
    this.inputEl.value = v;
    return this;
  }
  getValue(): string {
    return this.inputEl.value;
  }
  setPlaceholder(p: string): this {
    this.inputEl.placeholder = p;
    return this;
  }
  setDisabled(d: boolean): this {
    this.inputEl.disabled = d;
    return this;
  }
}
export class TextAreaComponent extends TextComponent {
  constructor(containerEl: HTMLElement) {
    super(containerEl, "textarea");
  }
}
export class DropdownComponent extends ValueComponent<string> {
  selectEl: HTMLSelectElement;
  constructor(containerEl: HTMLElement) {
    super();
    this.selectEl = el("select", containerEl, "dropdown");
    this.selectEl.addEventListener("change", () => this.cb?.(this.selectEl.value));
  }
  addOption(value: string, label: string): this {
    const o = el("option", this.selectEl);
    o.value = value;
    o.textContent = label;
    return this;
  }
  addOptions(options: Record<string, string>): this {
    for (const [v, l] of Object.entries(options)) this.addOption(v, l);
    return this;
  }
  setValue(v: string): this {
    this.selectEl.value = v;
    return this;
  }
  getValue(): string {
    return this.selectEl.value;
  }
  setDisabled(d: boolean): this {
    this.selectEl.disabled = d;
    return this;
  }
}
export class ToggleComponent extends ValueComponent<boolean> {
  toggleEl: HTMLElement;
  private value = false;
  constructor(containerEl: HTMLElement) {
    super();
    this.toggleEl = el("div", containerEl, "checkbox-container");
    this.toggleEl.addEventListener("click", () => {
      this.setValue(!this.value);
      this.cb?.(this.value);
    });
  }
  setValue(v: boolean): this {
    this.value = v;
    this.toggleEl.classList.toggle("is-enabled", v);
    return this;
  }
  getValue(): boolean {
    return this.value;
  }
  setTooltip(t: string): this {
    this.toggleEl.setAttribute("aria-label", t);
    return this;
  }
  setDisabled(d: boolean): this {
    this.toggleEl.toggleAttribute("disabled", d);
    return this;
  }
}
export class ButtonComponent {
  buttonEl: HTMLButtonElement;
  constructor(containerEl: HTMLElement) {
    this.buttonEl = el("button", containerEl);
  }
  setButtonText(t: string): this {
    this.buttonEl.textContent = t;
    return this;
  }
  setCta(): this {
    this.buttonEl.classList.add("mod-cta");
    return this;
  }
  setWarning(): this {
    this.buttonEl.classList.add("mod-warning");
    return this;
  }
  setIcon(): this {
    return this;
  }
  setTooltip(t: string): this {
    this.buttonEl.setAttribute("aria-label", t);
    return this;
  }
  setDisabled(d: boolean): this {
    this.buttonEl.disabled = d;
    return this;
  }
  onClick(cb: (evt: MouseEvent) => any): this {
    this.buttonEl.addEventListener("click", (e) => cb(e));
    return this;
  }
}
export class ExtraButtonComponent extends ButtonComponent {}
export class Setting {
  settingEl: HTMLElement;
  infoEl: HTMLElement;
  nameEl: HTMLElement;
  descEl: HTMLElement;
  controlEl: HTMLElement;
  constructor(containerEl: HTMLElement) {
    this.settingEl = el("div", containerEl, "setting-item");
    this.infoEl = el("div", this.settingEl, "setting-item-info");
    this.nameEl = el("div", this.infoEl, "setting-item-name");
    this.descEl = el("div", this.infoEl, "setting-item-description");
    this.controlEl = el("div", this.settingEl, "setting-item-control");
  }
  setName(n: string): this {
    this.nameEl.textContent = n;
    return this;
  }
  setDesc(d: string): this {
    this.descEl.textContent = d;
    return this;
  }
  setHeading(): this {
    this.settingEl.classList.add("setting-item-heading");
    return this;
  }
  setClass(c: string): this {
    this.settingEl.classList.add(c);
    return this;
  }
  setDisabled(): this {
    return this;
  }
  private add<C>(C: new (el: HTMLElement) => C, cb: (c: C) => any): this {
    cb(new C(this.controlEl));
    return this;
  }
  addText(cb: (c: TextComponent) => any): this {
    return this.add(TextComponent, cb);
  }
  addTextArea(cb: (c: TextAreaComponent) => any): this {
    return this.add(TextAreaComponent, cb);
  }
  addDropdown(cb: (c: DropdownComponent) => any): this {
    return this.add(DropdownComponent, cb);
  }
  addToggle(cb: (c: ToggleComponent) => any): this {
    return this.add(ToggleComponent, cb);
  }
  addButton(cb: (c: ButtonComponent) => any): this {
    return this.add(ButtonComponent, cb);
  }
  addExtraButton(cb: (c: ExtraButtonComponent) => any): this {
    return this.add(ExtraButtonComponent, cb);
  }
}
