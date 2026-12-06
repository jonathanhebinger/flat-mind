import { Component, MarkdownView, TFile, debounce } from "obsidian";
import type FlatMindPlugin from "../main";

export interface DecorationProvider {
  /** Ordre d'affichage (croissant). */
  order: number;
  /** Remplit `el` pour la note `file`. Laisser `el` vide pour ne rien afficher. */
  render(file: TFile, el: HTMLElement, view: MarkdownView): void;
}

const CONTAINER_CLASS = "flat-mind-decorations";

/**
 * Bandeau en tête des notes ouvertes, alimenté par les modules (en-tête de fiche, navigation du journal).
 * Rien n'est écrit dans les fichiers : le bandeau est recalculé à l'affichage.
 */
export class DecorationService extends Component {
  private providers = new Map<string, DecorationProvider>();
  private refreshSoon = debounce(() => this.refreshAll(), 150, true);

  constructor(private plugin: FlatMindPlugin) {
    super();
  }

  override onload(): void {
    const ws = this.plugin.app.workspace;
    this.registerEvent(ws.on("file-open", () => this.refreshSoon()));
    this.registerEvent(ws.on("layout-change", () => this.refreshSoon()));
    this.registerEvent(ws.on("active-leaf-change", () => this.refreshSoon()));
    this.registerEvent(this.plugin.app.metadataCache.on("changed", () => this.refreshSoon()));
    this.registerEvent(this.plugin.app.vault.on("rename", () => this.refreshSoon()));
  }

  override onunload(): void {
    document.querySelectorAll(`.${CONTAINER_CLASS}`).forEach((el) => el.remove());
  }

  /** Enregistre un fournisseur ; la fonction renvoyée le retire. */
  addProvider(id: string, provider: DecorationProvider): () => void {
    this.providers.set(id, provider);
    this.refreshSoon();
    return () => {
      this.providers.delete(id);
      document.querySelectorAll(`.${CONTAINER_CLASS} [data-provider="${id}"]`).forEach((el) => el.remove());
      this.refreshSoon();
    };
  }

  refresh(): void {
    this.refreshSoon();
  }

  refreshAll(): void {
    this.plugin.app.workspace.iterateAllLeaves((leaf) => {
      if (leaf.view instanceof MarkdownView) this.decorate(leaf.view);
    });
  }

  private decorate(view: MarkdownView): void {
    const file = view.file;
    const hosts = this.hosts(view);
    for (const host of hosts) {
      let container = host.parent.querySelector<HTMLElement>(`:scope > .${CONTAINER_CLASS}`);
      // Hors du dossier Flat Mind : aucun bandeau.
      if (!file || this.providers.size === 0 || !this.plugin.notes.inScope(file.path)) {
        container?.remove();
        continue;
      }
      if (!container) {
        container = createDiv({ cls: CONTAINER_CLASS });
        host.parent.insertBefore(container, host.before);
      }
      container.empty();
      const sorted = [...this.providers.entries()].sort((a, b) => a[1].order - b[1].order);
      for (const [id, provider] of sorted) {
        const section = container.createDiv({ cls: "flat-mind-decoration", attr: { "data-provider": id } });
        try {
          provider.render(file, section, view);
        } catch (error) {
          console.error(`Flat Mind: échec du rendu ${id}`, error);
        }
        if (!section.hasChildNodes()) section.remove();
      }
      container.toggleClass("is-empty", !container.hasChildNodes());
    }
  }

  /** Points d'insertion : sous le titre en mode édition et en mode lecture. */
  private hosts(view: MarkdownView): { parent: HTMLElement; before: Node | null }[] {
    const result: { parent: HTMLElement; before: Node | null }[] = [];
    const sizer = view.containerEl.querySelector<HTMLElement>(".markdown-source-view .cm-sizer");
    if (sizer) {
      const content = sizer.querySelector(":scope > .cm-contentContainer");
      result.push({ parent: sizer, before: content });
    }
    const header = view.containerEl.querySelector<HTMLElement>(".markdown-reading-view .mod-header");
    if (header) result.push({ parent: header, before: null });
    if (result.length === 0) result.push({ parent: view.contentEl, before: view.contentEl.firstChild });
    return result;
  }
}
