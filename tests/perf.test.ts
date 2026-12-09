// @vitest-environment jsdom
import { Modal } from "obsidian";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { perf, PerfProbe } from "../src/core/perf";
import { perfContext } from "../src/core/perf-commands";
import { ExplorerView } from "../src/explorer/view";
import { PropertyCells } from "../src/presentation/cells";
import { installDomHelpers } from "./dom";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

beforeAll(() => installDomHelpers());
afterEach(() => {
  perf.enabled = false;
  perf.reset();
});

/**
 * Coffre synthétique : `n` fiches réparties sous des domaines, avec plusieurs parents, trois types
 * reliés et des notes de journal. Il vérifie que chaque parcours est mesuré ; les délais du runtime
 * simulé (résolution de liens en O(n)) ne valent pas pour Obsidian : la mesure se fait sur l'appareil.
 */
function syntheticVault(n: number): Record<string, string> {
  const F = "Flat Mind";
  const vault: Record<string, string> = {
    [`${F}/Sources · 3.md`]: note(`id: "3"\nName: Sources\nFields:\n  - { Key: sources_nature, Name: Nature, Type: select, Values: [Livre, Vidéo] }\n  - { Key: sources_auteurs, Name: Auteurs, Type: relation, Multiple: true, Target: "[[Personnes · 4]]", Inverse: personnes_oeuvres }\nLayout:\n  Header: [Name, sources_nature, sources_auteurs]`),
    [`${F}/Personnes · 4.md`]: note(`id: "4"\nName: Personnes\nFields:\n  - { Key: personnes_oeuvres, Name: Œuvres, Type: relation, Multiple: true, Target: "[[Sources · 3]]", Inverse: sources_auteurs }`),
    [`${F}/Idées · S.md`]: note(`id: S\nName: Idées\nFields:\n  - { Key: idees_idees, Name: Idées liées, Type: relation, Multiple: true, Target: "[[Idées · S]]", Inverse: idees_idees }`),
  };
  const domains = 20;
  for (let d = 0; d < domains; d++) vault[`${F}/Domaine ${d} · D${d}.md`] = note(`id: D${d}\nName: Domaine ${d}`);
  for (let i = 0; i < n; i++) {
    const kind = i % 3;
    const parents = [`"[[Domaine ${i % domains} · D${i % domains}]]"`];
    if (i % 7 === 0) parents.push(`"[[Domaine ${(i + 3) % domains} · D${(i + 3) % domains}]]"`);
    if (i > 50 && i % 5 === 0) parents.push(`"[[Fiche ${i - 50} · N${i - 50}]]"`);
    const type = ["Sources · 3", "Personnes · 4", "Idées · S"][kind];
    let fm = `id: N${i}\nName: Fiche ${i}\naliases: [Alias ${i}]\nType: "[[${type}]]"\nParents: [${parents.join(", ")}]`;
    if (kind === 0) fm += `\nsources_nature: Livre\nsources_auteurs: ["[[Fiche ${i + 1} · N${i + 1}]]"]`;
    if (kind === 1 && i > 0) fm += `\npersonnes_oeuvres: ["[[Fiche ${i - 1} · N${i - 1}]]"]`;
    vault[`${F}/Fiches/Fiche ${i} · N${i}.md`] = note(fm, `Corps de la fiche ${i}.\n`);
  }
  for (let j = 1; j <= 60; j++) {
    const date = new Date(Date.UTC(2026, 0, j)).toISOString().slice(0, 10);
    vault[`${F}/☀️ Journal/${date} · J${j}.md`] = note(`id: J${j}\nName: "${date}"\nPériode: Jour\nDébut: ${date}\nFin: ${date}`);
  }
  return vault;
}

describe("TASK-47 mesures de réactivité", () => {
  it("la sonde ne mesure rien tant qu'elle est arrêtée, puis résume ses mesures en Markdown", async () => {
    const probe = new PerfProbe();
    expect(probe.time("x", () => 42)).toBe(42);
    expect(probe.summary()).toEqual([]);
    probe.enabled = true;
    probe.record("Arbre", 10);
    probe.record("Arbre", 30);
    probe.record("Arbre", 20);
    expect(probe.summary()).toEqual([{ label: "Arbre", count: 3, median: 20, max: 30 }]);
    probe.begin("Édition");
    probe.end("Édition");
    await new Promise((r) => setTimeout(r, 30));
    expect(probe.summary().map((s) => s.label)).toEqual(["Arbre", "Édition"]);
    const report = probe.report({ Appareil: "test", Fiches: 3 });
    expect(report).toContain("- Appareil : test");
    expect(report).toContain("| Arbre | 3 | 20.0 | 30.0 |");
  });

  it("coffre synthétique : chaque parcours est mesuré (arbre, dépliage, sélecteur, édition) et le rapport donne le contexte", async () => {
    const t0 = Date.now();
    const ctx = await startPlugin(syntheticVault(300), { rootFolder: "Flat Mind", modules: { explorer: true, identity: true, types: true, presentation: true } });
    const { plugin, app, file } = ctx;
    if (process.env.FLAT_MIND_BENCH) console.log(`démarrage du runtime simulé : ${Date.now() - t0} ms`);
    perf.enabled = true;
    const since = Date.now();
    // Arbre : ouverture puis dépliage de deux domaines.
    const view = new ExplorerView({ app } as any, plugin.module("explorer")!);
    view.load();
    document.body.appendChild(view.contentEl);
    await view.onOpen();
    for (const key of ["Flat Mind/Domaine 1 · D1.md", "Flat Mind/Domaine 2 · D2.md"]) {
      view.contentEl.querySelector<HTMLElement>(`.flat-mind-row[data-key$="${key}"] .flat-mind-toggle, .flat-mind-row[data-path="${key}"] .flat-mind-toggle`)?.click();
    }
    view.contentEl.querySelector<HTMLElement>(".flat-mind-row.mod-collapsible .flat-mind-toggle")!.click();
    // Registre des types reconstruit après une modification de métadonnées.
    const types = plugin.module("types")!;
    types.registry.invalidate();
    void types.registry.current;
    // Sélecteur de relation : candidats compatibles, puis recherche par alias.
    const f0 = file("Flat Mind/Fiches/Fiche 0 · N0.md");
    const field = types.registry.current.resolveType("Flat Mind/Sources · 3.md")!.fields.find((f) => f.key === "sources_auteurs")!;
    const cell = document.body.createDiv();
    new PropertyCells(plugin.module("presentation")!, f0).field(cell, field);
    cell.querySelector<HTMLElement>('[aria-label="Ajouter une cible"]')!.click();
    await settle(5);
    const modal = (Modal as any).opened.at(-1);
    modal.getSuggestions("Alias 19");
    modal.close();
    // Édition d'une valeur, jusqu'aux bandeaux à jour.
    await new PropertyCells(plugin.module("presentation")!, f0).set("sources_nature", "Vidéo");
    plugin.decorations.refreshAll();
    await settle(30);

    const labels = perf.summary().map((s) => s.label);
    for (const expected of [
      "Arbre : ouverture de la vue (affiché)",
      "Arbre : reconstruction du graphe (calcul)",
      "Arbre : rendu (calcul)",
      "Arbre : dépliage (affiché)",
      "Types : reconstruction du registre (calcul)",
      "Sélecteur de relation : ouverture (affiché)",
      "Sélecteur : recherche (calcul)",
      "Bandeaux : rafraîchissement de tous les volets (calcul)",
      "Édition : jusqu'aux bandeaux à jour (affiché)",
    ]) {
      expect(labels).toContain(expected);
    }
    const context = perfContext(plugin, since);
    expect(context["Fiches dans le dossier Flat Mind"]).toBe(383);
    expect(context.Types).toBe(3);
    const report = perf.report(context);
    if (process.env.FLAT_MIND_BENCH) console.log(report);
    expect(report).toContain("| Arbre : rendu (calcul) |");
    view.contentEl.remove();
    cell.remove();
  }, 30_000);
});
