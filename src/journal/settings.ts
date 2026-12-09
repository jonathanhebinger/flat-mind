import { App, FuzzySuggestModal, Setting, TFile, TFolder } from "obsidian";
import type { NoteService } from "../core/notes";
import type FlatMindPlugin from "../main";
import { chooseNote } from "../ui/suggest";

/** Note parente du journal : son `id` (stable au renommage, distinct entre homonymes) et son chemin. */
export interface JournalParentRef {
  id: string;
  path: string;
}

/**
 * Note parente configurée : d'abord par `id` (renommage, homonymes), sinon par le chemin enregistré
 * (note sans identifiant). Null si rien n'est configuré ou si la note a disparu.
 */
export function resolveJournalParent(notes: NoteService, ref: JournalParentRef | null | undefined): TFile | null {
  if (!ref || (!ref.id && !ref.path)) return null;
  if (ref.id) {
    const byId = notes.markdownFiles().filter((f) => notes.existingId(f) === ref.id);
    if (byId.length) return byId.find((f) => f.path === ref.path) ?? byId[0];
  }
  return ref.path ? notes.fileByPath(ref.path) : null;
}

export function journalParentRef(notes: NoteService, file: TFile): JournalParentRef {
  return { id: notes.existingId(file) ?? "", path: file.path };
}

/** Choix d'un dossier du périmètre Flat Mind, par son chemin relatif. */
class FolderSuggestModal extends FuzzySuggestModal<string> {
  constructor(
    app: App,
    private folders: string[],
    private onChoose: (relative: string) => void,
  ) {
    super(app);
    this.setPlaceholder("Choisir le dossier du journal…");
  }
  getItems(): string[] {
    return this.folders;
  }
  getItemText(item: string): string {
    return item;
  }
  onChooseItem(item: string): void {
    this.onChoose(item);
  }
}

/** Dossiers du périmètre, en chemins relatifs au dossier Flat Mind. */
function scopedFolders(app: App, notes: NoteService): string[] {
  const out = new Set<string>();
  for (const f of app.vault.getAllLoadedFiles()) {
    if (!(f instanceof TFolder) || f.path === "/" || !notes.folderInScope(f.path)) continue;
    const rel = notes.relativePath(f.path);
    if (rel) out.add(rel);
  }
  return [...out].sort((a, b) => a.localeCompare(b));
}

/**
 * Réglages du journal : dossier relatif au dossier Flat Mind et note parente, deux choix distincts.
 * Rien n'est déplacé : le dossier et le parent ne servent qu'aux notes de période créées ensuite.
 */
export function renderJournalSettings(containerEl: HTMLElement, plugin: FlatMindPlugin, redraw: () => void): void {
  const s = plugin.settings.journal;
  const app = plugin.app;
  const notes = plugin.notes;
  new Setting(containerEl).setName("Journal").setHeading();

  const folderStatus = () => {
    const exists = app.vault.getAbstractFileByPath(notes.scopedPath(s.folder)) instanceof TFolder;
    return exists ? `Dossier existant : ${notes.scopedPath(s.folder)}.` : `Dossier absent : ${notes.scopedPath(s.folder)} sera créé à la première note de période.`;
  };
  const folder = new Setting(containerEl)
    .setName("Dossier du journal")
    .setDesc(`Relatif au dossier Flat Mind. Les notes de période y sont créées. ${folderStatus()}`)
    .addText((t) =>
      t.setValue(s.folder).onChange(async (v) => {
        s.folder = v.trim().replace(/^\/+|\/+$/g, "") || "☀️ Journal";
        await plugin.saveSettings();
        folder.setDesc(`Relatif au dossier Flat Mind. Les notes de période y sont créées. ${folderStatus()}`);
      }),
    )
    .addButton((b) =>
      b.setButtonText("Choisir…").onClick(() =>
        new FolderSuggestModal(app, scopedFolders(app, notes), async (rel) => {
          s.folder = rel;
          await plugin.saveSettings();
          redraw();
        }).open(),
      ),
    );

  const parent = resolveJournalParent(notes, s.parent);
  const parentDesc = parent
    ? `${notes.displayName(parent)} (${parent.path}). Les nouvelles notes de période reçoivent ce parent.`
    : s.parent?.path || s.parent?.id
      ? `Note parente introuvable (${s.parent.path || s.parent.id}) : les nouvelles notes de période sont créées sans parent.`
      : "Aucune : les notes de période sont créées sans parent.";
  const parentSetting = new Setting(containerEl)
    .setName("Note parente du journal")
    .setDesc(parentDesc)
    .addButton((b) =>
      b.setButtonText("Choisir…").onClick(async () => {
        const chosen = await chooseNote(app, notes, notes.markdownFiles(), "Note parente des notes de période");
        if (!chosen) return;
        s.parent = journalParentRef(notes, chosen);
        await plugin.saveSettings();
        redraw();
      }),
    );
  if (!parent && !s.parent?.path && !s.parent?.id) {
    // Suggestion : une note qui porte le nom du dossier (sans l'appliquer d'office).
    const name = s.folder.split("/").pop() ?? "";
    const match = notes.markdownFiles().filter((f) => notes.displayName(f) === name);
    if (match.length === 1) {
      parentSetting.addButton((b) =>
        b.setButtonText(`Utiliser « ${name} »`).onClick(async () => {
          s.parent = journalParentRef(notes, match[0]);
          await plugin.saveSettings();
          redraw();
        }),
      );
    }
  }
  if (s.parent?.path || s.parent?.id) {
    parentSetting.addButton((b) =>
      b.setButtonText("Retirer").onClick(async () => {
        s.parent = null;
        await plugin.saveSettings();
        redraw();
      }),
    );
  }

  const labels = { day: "Template du jour", week: "Template de la semaine", month: "Template du mois", year: "Template de l'année" } as const;
  for (const kind of ["day", "week", "month", "year"] as const) {
    new Setting(containerEl)
      .setName(labels[kind])
      .setDesc("Chemin de la note template, relatif au dossier Flat Mind (vide : note vide).")
      .addText((t) =>
        t
          .setPlaceholder("Système/Templates/Journal quotidien")
          .setValue(s.templates[kind])
          .onChange(async (v) => {
            s.templates[kind] = v.trim();
            await plugin.saveSettings();
          }),
      );
  }
}
