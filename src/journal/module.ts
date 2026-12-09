import { resolveJournalParent } from "./settings";
import { activatable } from "../ui/a11y";
import { Notice, TFile, normalizePath, setIcon } from "obsidian";
import { formatDate, formatDay, today } from "../core/dates";
import { composeBasename } from "../core/links";
import { FeatureModule } from "../core/module";
import { composeNote, fillTemplate, splitTemplate, templateVars } from "../types/creation";
import {
  PERIOD_LABELS,
  Period,
  PeriodKind,
  children,
  daysOf,
  enclosing,
  periodFromFrontmatter,
  periodFrontmatter,
  periodKey,
  periodOf,
  shiftPeriod,
} from "./period";

/**
 * Journal à plat : une note par jour, semaine ISO, mois et année, toutes directement dans le
 * dossier du journal. Une note est identifiée par son frontmatter (`Période`, `Début`), pas par
 * son nom de fichier : elle le reste après un renommage. Fonctionne sans les autres modules.
 */
export class JournalModule extends FeatureModule {
  private inflight = new Map<string, Promise<TFile>>();
  /** Notes créées dont le cache de métadonnées n'est peut-être pas encore à jour. */
  private created = new Map<string, string>();
  /** Agrégats dont la liste des jours est dépliée (par chemin), conservé entre deux rendus. */
  private daysOpen = new Set<string>();

  override onload(): void {
    this.addRibbonIcon("sun", "Journal : aujourd'hui", () => void this.openToday());
    this.addCommand({ id: "journal-today", name: "Journal : aujourd'hui", callback: () => void this.openToday() });
    this.addCommand({ id: "journal-previous", name: "Journal : précédent", callback: () => void this.navigate(-1) });
    this.addCommand({ id: "journal-next", name: "Journal : suivant", callback: () => void this.navigate(1) });
    this.addCommand({ id: "journal-this-week", name: "Journal : cette semaine", callback: () => void this.openCurrent("week") });
    this.addCommand({ id: "journal-this-month", name: "Journal : ce mois", callback: () => void this.openCurrent("month") });
    this.addCommand({ id: "journal-this-year", name: "Journal : cette année", callback: () => void this.openCurrent("year") });
    this.register(
      this.plugin.decorations.addProvider("journal", {
        order: 0,
        render: (file, el) => this.renderBar(file, el),
      }),
    );
  }

  openToday(): Promise<TFile | null> {
    return this.openCurrent("day");
  }

  openCurrent(kind: PeriodKind): Promise<TFile | null> {
    return this.open(periodOf(kind, today()));
  }

  /** Période de la note active, si c'en est une. */
  activePeriod(): Period | null {
    const file = this.app.workspace.getActiveFile();
    return file ? periodFromFrontmatter(this.notes.frontmatter(file)) : null;
  }

  /** Précédent / Suivant : période voisine de la note active (jour par défaut). */
  navigate(delta: number): Promise<TFile | null> {
    const base = this.activePeriod() ?? periodOf("day", today());
    return this.open(shiftPeriod(base, delta));
  }

  async open(period: Period, newLeaf = false): Promise<TFile | null> {
    try {
      const file = await this.findOrCreate(period);
      await this.plugin.openFile(file, newLeaf);
      return file;
    } catch (error) {
      console.error(error);
      new Notice(`Journal : impossible d'ouvrir ${period.title} (${(error as Error).message}).`);
      return null;
    }
  }

  /** Index des notes de période du coffre, par clé `type:début`. */
  index(): Map<string, TFile[]> {
    const map = new Map<string, TFile[]>();
    for (const file of this.notes.markdownFiles()) {
      const p = periodFromFrontmatter(this.notes.frontmatter(file));
      if (!p) continue;
      const key = periodKey(p.kind, p.start);
      const list = map.get(key) ?? [];
      list.push(file);
      map.set(key, list);
    }
    for (const [key, path] of [...this.created.entries()]) {
      const file = this.notes.fileByPath(path);
      if (!file) {
        this.created.delete(key);
        continue;
      }
      const list = map.get(key) ?? [];
      if (list.includes(file)) this.created.delete(key);
      else list.push(file);
      map.set(key, list);
    }
    for (const list of map.values()) list.sort((a, b) => a.path.localeCompare(b.path));
    return map;
  }

  /** Notes qui revendiquent la période (normalement une seule). */
  find(period: Period, index = this.index()): TFile[] {
    return index.get(periodKey(period.kind, period.start)) ?? [];
  }

  /** Ouvre toujours la même note pour une même période ; la crée une seule fois sinon. */
  findOrCreate(period: Period): Promise<TFile> {
    const key = periodKey(period.kind, period.start);
    const existing = this.find(period);
    if (existing.length > 1) {
      new Notice(`Journal : plusieurs notes revendiquent ${period.title} :\n${existing.map((f) => f.path).join("\n")}`, 8000);
    }
    if (existing.length) return Promise.resolve(existing[0]);
    const running = this.inflight.get(key);
    if (running) return running;
    const promise = this.create(period).finally(() => this.inflight.delete(key));
    this.inflight.set(key, promise);
    return promise;
  }

  /** Note parente configurée dans les réglages (aucune devinée d'après le nom du dossier). */
  private journalParent(): TFile | null {
    return resolveJournalParent(this.notes, this.plugin.settings.journal.parent);
  }

  private async create(period: Period): Promise<TFile> {
    const folder = this.notes.scopedPath(this.plugin.settings.journal.folder);
    if (!this.app.vault.getAbstractFileByPath(folder)) await this.app.vault.createFolder(folder);
    const id = this.notes.nextId();
    const path = normalizePath(`${folder}/${composeBasename(period.title, id)}.md`);
    const fm: Record<string, unknown> = { id, Name: period.title, ...periodFrontmatter(period), aliases: [period.title] };
    const parent = this.journalParent();
    if (parent) fm.Parents = [this.notes.linkTo(parent, path)];
    if (this.plugin.isEnabled("timestamps")) fm["Créé le"] = formatDay();
    let body = "";
    const templatePath = this.plugin.settings.journal.templates[period.kind];
    if (templatePath) {
      const template = this.notes.resolveSetting(templatePath);
      if (template) {
        const parsed = splitTemplate(await this.app.vault.read(template));
        for (const [k, v] of Object.entries(parsed.frontmatter)) if (!(k in fm)) fm[k] = v;
        body = fillTemplate(parsed.body, { ...templateVars(period.title), date: formatDate(period.start), period: PERIOD_LABELS[period.kind] });
      } else {
        new Notice(`Journal : template introuvable « ${templatePath} », note créée vide.`);
      }
    }
    const file = await this.app.vault.create(path, composeNote(fm, body));
    this.created.set(periodKey(period.kind, period.start), file.path);
    return file;
  }

  /** Bandeau de navigation et liens calculés de l'agrégat (rien n'est écrit dans la note). */
  private renderBar(file: TFile, el: HTMLElement): void {
    const period = periodFromFrontmatter(this.notes.frontmatter(file));
    if (!period) return;
    const index = this.index();
    const bar = el.createDiv({ cls: "flat-mind-journal" });
    const nav = bar.createDiv({ cls: "flat-mind-journal-nav" });
    this.navButton(nav, "chevron-left", shiftPeriod(period, -1));
    nav.createSpan({ cls: "flat-mind-journal-title", text: `${PERIOD_LABELS[period.kind]} ${period.title}` });
    this.navButton(nav, "chevron-right", shiftPeriod(period, 1));
    const up = nav.createSpan({ cls: "flat-mind-journal-up" });
    for (const p of enclosing(period)) this.periodLink(up, p, index);

    const subs = children(period);
    if (subs.length) {
      const list = bar.createDiv({ cls: "flat-mind-journal-children" });
      for (const p of subs) this.periodLink(list, p, index);
    }
    if (period.kind === "month" || period.kind === "year") {
      const days = daysOf(period).map((d) => periodOf("day", d));
      const existing = days.map((p) => ({ p, file: this.find(p, index)[0] })).filter((x) => x.file);
      if (existing.length) {
        // Repliée par défaut : sur une année, la liste ne repousse pas le contenu de la note.
        const details = bar.createEl("details", { cls: "flat-mind-journal-days-section" });
        details.open = this.daysOpen.has(file.path);
        details.createEl("summary", { cls: "flat-mind-hint", text: `Jours (${existing.length})` });
        details.addEventListener("toggle", () => {
          if (details.open) this.daysOpen.add(file.path);
          else this.daysOpen.delete(file.path);
        });
        const list = details.createDiv({ cls: "flat-mind-journal-days" });
        for (const { p } of existing) this.periodLink(list, p, index);
      }
    }
  }

  private navButton(parent: HTMLElement, icon: string, target: Period): void {
    const btn = activatable(parent.createDiv({ cls: "clickable-icon", attr: { "aria-label": `${icon === "chevron-left" ? "Précédent" : "Suivant"} : ${target.title}` } }), "button");
    setIcon(btn, icon);
    btn.addEventListener("click", (e) => void this.open(target, e.ctrlKey || e.metaKey));
  }

  private periodLink(parent: HTMLElement, p: Period, index: Map<string, TFile[]>): void {
    const file = this.find(p, index)[0];
    const label = p.kind === "day" ? p.title.slice(5) : p.title;
    const a = activatable(
      parent.createEl("a", { cls: file ? "internal-link" : "flat-mind-missing", text: label, attr: { "aria-label": file ? p.title : `${p.title} (à créer)` } }),
      "link",
    );
    a.addEventListener("click", (e) => {
      e.preventDefault();
      void this.open(p, e.ctrlKey || e.metaKey);
    });
  }
}
