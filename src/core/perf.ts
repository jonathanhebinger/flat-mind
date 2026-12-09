/**
 * Mesures de réactivité, pour comparer les appareils (TASK-47). Inactives par défaut ; une commande
 * les lance pour la session. Rien n'est écrit dans le coffre : le rapport s'affiche pour être copié.
 *
 * Deux sortes de délais :
 * - « calcul » : temps du code Flat Mind (synchrone), mesuré autour de l'appel ;
 * - « affiché » : jusqu'à l'image suivante, après la mise en page du navigateur, donc ce que l'on
 *   voit à l'écran.
 */
export class PerfProbe {
  enabled = false;
  private samples = new Map<string, number[]>();
  private pending = new Map<string, number>();

  private now(): number {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
  }

  record(label: string, ms: number): void {
    if (!this.enabled) return;
    const list = this.samples.get(label) ?? [];
    list.push(ms);
    this.samples.set(label, list);
  }

  /** Mesure le calcul de `fn` ; avec `painted`, aussi le délai jusqu'à l'affichage. */
  time<T>(label: string, fn: () => T, painted?: string): T {
    if (!this.enabled) return fn();
    const t0 = this.now();
    try {
      return fn();
    } finally {
      this.record(label, this.now() - t0);
      if (painted) this.untilPaint(painted, t0);
    }
  }

  /** Enregistre, à l'image suivante, le délai écoulé depuis `t0`. */
  untilPaint(label: string, t0 = this.now()): void {
    if (!this.enabled) return;
    const done = () => setTimeout(() => this.record(label, this.now() - t0), 0);
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(done);
    else done();
  }

  /** Début d'un parcours terminé ailleurs (`end`) : une édition jusqu'aux bandeaux à jour, par exemple. */
  begin(label: string): void {
    if (this.enabled) this.pending.set(label, this.now());
  }

  end(label: string): void {
    const t0 = this.pending.get(label);
    if (t0 === undefined) return;
    this.pending.delete(label);
    this.untilPaint(label, t0);
  }

  reset(): void {
    this.samples.clear();
    this.pending.clear();
  }

  summary(): { label: string; count: number; median: number; max: number }[] {
    return [...this.samples.entries()]
      .map(([label, list]) => {
        const sorted = [...list].sort((a, b) => a - b);
        return { label, count: list.length, median: sorted[Math.floor((sorted.length - 1) / 2)], max: sorted[sorted.length - 1] };
      })
      .sort((a, b) => a.label.localeCompare(b.label));
  }

  /** Rapport Markdown, à coller dans le ticket : contexte puis une ligne par mesure. */
  report(context: Record<string, string | number>): string {
    const lines = Object.entries(context).map(([k, v]) => `- ${k} : ${v}`);
    lines.push("", "| Mesure | Nombre | Médiane (ms) | Max (ms) |", "| --- | ---: | ---: | ---: |");
    for (const s of this.summary()) lines.push(`| ${s.label} | ${s.count} | ${s.median.toFixed(1)} | ${s.max.toFixed(1)} |`);
    if (this.samples.size === 0) lines.push("| (aucune mesure : utiliser l'arbre, un sélecteur ou modifier une valeur) | | | |");
    return lines.join("\n");
  }
}

/** Sonde partagée par les modules. */
export const perf = new PerfProbe();
