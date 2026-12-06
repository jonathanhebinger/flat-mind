// @vitest-environment jsdom
import { Notice } from "obsidian";
import { beforeAll, describe, expect, it } from "vitest";
import { PropertiesView } from "../src/presentation/panel";
import { installDomHelpers } from "./dom";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";
import { hasRealVault, loadVault, REAL_VAULT } from "./vault-loader";

beforeAll(() => installDomHelpers());

const ON = { rootFolder: "", modules: { explorer: true, types: true, presentation: true } };
const rel = (key: string, name: string, target: string, extra = "") =>
  `  - { Key: ${key}, Name: ${name}, Type: relation, Multiple: true, Target: "[[${target}]]"${extra} }`;
const SEED: Record<string, string> = {
  "Sources · 3.md": note(`id: "3"\nName: Sources\nFields:\n${rel("sources_auteurs", "Auteurs", "Personnes · 4", ", Inverse: personnes_oeuvres")}`),
  "Podcasts · P.md": note(`id: P\nName: Podcasts\nExtends: "[[Sources · 3]]"\nFields: []`),
  "Personnes · 4.md": note(`id: "4"\nName: Personnes\nFields:\n${rel("personnes_oeuvres", "Oeuvres", "Sources · 3", ", Inverse: sources_auteurs")}`),
  "Citations · 52.md": note(`id: "52"\nName: Citations\nFields:\n${rel("citations_sources", "Sources", "Sources · 3")}`),
  "Idées · S.md": note(`id: S\nName: Idées\nFields:\n${rel("idees_idees", "Idées liées", "Idées · S", ", Inverse: idees_idees")}`),
  "Ce cours · 4Z.md": note(`id: 4Z\nName: Ce cours\nType: "[[Sources · 3]]"\nsources_auteurs: []`),
  "Huberman Lab · 1J.md": note(`id: 1J\nName: Huberman Lab\nType: "[[Podcasts · P]]"\nsources_auteurs: []`),
  "Mao · 56.md": note(`id: "56"\nName: Mao\nType: "[[Personnes · 4]]"\npersonnes_oeuvres: []`),
  "Ray · 54.md": note(`id: "54"\nName: Ray\nType: "[[Personnes · 4]]"\npersonnes_oeuvres: []`),
  "Chat · 55.md": note(`id: "55"\nName: Chat\nType: "[[Citations · 52]]"\ncitations_sources: []`),
  "Empire · 53.md": note(`id: "53"\nName: Empire\nType: "[[Citations · 52]]"\ncitations_sources: []`),
  "Entropie · 5G.md": note(`id: 5G\nName: Entropie\nType: "[[Idées · S]]"\nidees_idees: []`),
  "Multivers · 5D.md": note(`id: 5D\nName: Multivers\nType: "[[Idées · S]]"\nidees_idees: []`),
};

async function start(seed = SEED) {
  const ctx = await startPlugin(seed, ON);
  const types = ctx.plugin.module("types")!;
  const field = (type: string, key: string) => types.registry.current.resolveType(type)!.fields.find((f) => f.key === key)!;
  const fm = (path: string) => ctx.app.metadataCache.getFileCache(ctx.file(path)).frontmatter;
  const add = async (path: string, type: string, key: string, target: string) => {
    const changed = await types.relations.addTarget(ctx.file(path), field(type, key), ctx.file(target));
    await settle();
    return changed;
  };
  return { ...ctx, types, field, fm, add };
}

describe("TASK-8 relations plusieurs-à-plusieurs avec inverse optionnel", () => {
  it("plusieurs cibles compatibles (sous-types compris) ; une cible liée depuis plusieurs fiches", async () => {
    const { types, fm, add } = await start();
    expect(types.registry.compatibleNotes("Sources · 3.md").map((f) => f.path).sort()).toEqual(["Ce cours · 4Z.md", "Huberman Lab · 1J.md"]);
    await add("Chat · 55.md", "Citations · 52.md", "citations_sources", "Ce cours · 4Z.md");
    await add("Chat · 55.md", "Citations · 52.md", "citations_sources", "Huberman Lab · 1J.md");
    await add("Empire · 53.md", "Citations · 52.md", "citations_sources", "Ce cours · 4Z.md");
    expect(fm("Chat · 55.md").citations_sources).toEqual(["[[Ce cours · 4Z|Ce cours]]", "[[Huberman Lab · 1J|Huberman Lab]]"]);
    expect(fm("Empire · 53.md").citations_sources).toEqual(["[[Ce cours · 4Z|Ce cours]]"]);
  });

  it("avec inverse : chaque ajout et retrait, par le plugin ou dans le YAML, met à jour la cible", async () => {
    const { app, file, fm, add, types, field } = await start();
    await add("Ce cours · 4Z.md", "Sources · 3.md", "sources_auteurs", "Mao · 56.md");
    await add("Ce cours · 4Z.md", "Sources · 3.md", "sources_auteurs", "Ray · 54.md");
    expect(fm("Mao · 56.md").personnes_oeuvres).toEqual(["[[Ce cours · 4Z|Ce cours]]"]);
    expect(fm("Ray · 54.md").personnes_oeuvres).toEqual(["[[Ce cours · 4Z|Ce cours]]"]);
    await types.relations.removeTarget(file("Ce cours · 4Z.md"), field("Sources · 3.md", "sources_auteurs"), "[[Ray · 54|Ray]]");
    await settle();
    expect(fm("Ray · 54.md").personnes_oeuvres).toEqual([]);
    // Édition directe du frontmatter côté Personne : l'inverse suit côté Source.
    await app.fileManager.processFrontMatter(file("Ray · 54.md"), (d: any) => {
      d.personnes_oeuvres = ["[[Huberman Lab · 1J|Huberman Lab]]"];
    });
    await settle();
    expect(fm("Huberman Lab · 1J.md").sources_auteurs).toEqual(["[[Ray · 54|Ray]]"]);
    // Relation symétrique : le lien s'écrit des deux côtés, et se retire des deux côtés.
    await add("Entropie · 5G.md", "Idées · S.md", "idees_idees", "Multivers · 5D.md");
    expect(fm("Multivers · 5D.md").idees_idees).toEqual(["[[Entropie · 5G|Entropie]]"]);
    await types.relations.removeTarget(file("Multivers · 5D.md"), field("Idées · S.md", "idees_idees"), "[[Entropie · 5G|Entropie]]");
    await settle();
    expect(fm("Entropie · 5G.md").idees_idees).toEqual([]);
  });

  it("sans inverse : rien n'est écrit sur la cible", async () => {
    const { app, file, add } = await start();
    const before = await app.vault.read(file("Ce cours · 4Z.md"));
    await add("Chat · 55.md", "Citations · 52.md", "citations_sources", "Ce cours · 4Z.md");
    expect(await app.vault.read(file("Ce cours · 4Z.md"))).toBe(before);
  });

  it("pas de doublon ; cible absente et échec d'écriture signalés ; « Réparer » reprend l'opération", async () => {
    const { app, file, fm, add, types } = await start();
    expect(await add("Ce cours · 4Z.md", "Sources · 3.md", "sources_auteurs", "Mao · 56.md")).toBe(true);
    expect(await add("Ce cours · 4Z.md", "Sources · 3.md", "sources_auteurs", "Mao · 56.md")).toBe(false);
    expect(fm("Ce cours · 4Z.md").sources_auteurs).toEqual(["[[Mao · 56|Mao]]"]);
    expect(fm("Mao · 56.md").personnes_oeuvres).toEqual(["[[Ce cours · 4Z|Ce cours]]"]);
    // Cible absente écrite à la main.
    Notice.messages = [];
    await app.fileManager.processFrontMatter(file("Ce cours · 4Z.md"), (d: any) => {
      d.sources_auteurs = [...d.sources_auteurs, "[[Inconnu · 99]]"];
    });
    await settle();
    expect(Notice.messages.join("\n")).toContain("Auteurs : cible introuvable « [[Inconnu · 99]] ».");
    // Échec d'écriture sur la cible : signalé, puis repris par la commande de réparation.
    const original = app.fileManager.processFrontMatter.bind(app.fileManager);
    app.fileManager.processFrontMatter = async (f: any, fn: any) => {
      if (f.path === "Ray · 54.md") throw new Error("disque plein");
      return original(f, fn);
    };
    Notice.messages = [];
    await add("Ce cours · 4Z.md", "Sources · 3.md", "sources_auteurs", "Ray · 54.md");
    expect(Notice.messages.join("\n")).toContain("Écriture du lien inverse impossible sur « Ray · 54.md ». Lancez « Réparer les relations inverses »");
    expect(fm("Ray · 54.md").personnes_oeuvres).toEqual([]);
    app.fileManager.processFrontMatter = original;
    const report = await types.relations.repair();
    await settle();
    expect(report.failures).toEqual([]);
    expect(fm("Ray · 54.md").personnes_oeuvres).toEqual(["[[Ce cours · 4Z|Ce cours]]"]);
  });

  it("la définition d'un type liste ses relations : libellé, type cible, cardinalité, inverse", async () => {
    const { app, plugin, file } = await start();
    const view = new PropertiesView({ app } as any, plugin.module("presentation")!);
    view.load();
    const relations = async (path: string) => {
      app.workspace.active = file(path);
      await view.onOpen();
      view.render();
      const cell = [...view.contentEl.querySelectorAll(".flat-mind-prop")].find((r) => r.querySelector(".flat-mind-prop-label")?.textContent === "Relations")!;
      return [...cell.querySelectorAll(".flat-mind-def-row")].map((li) => `${li.querySelector(".flat-mind-def-name")!.textContent} ${li.querySelector(".flat-mind-def-desc")!.textContent}`);
    };
    expect(await relations("Citations · 52.md")).toEqual(["Sources → Sources · plusieurs · sans inverse · citations_sources"]);
    expect(await relations("Sources · 3.md")).toEqual(["Auteurs → Personnes · plusieurs · inverse : Oeuvres (personnes_oeuvres) · sources_auteurs"]);
    expect(await relations("Personnes · 4.md")).toEqual(["Oeuvres → Sources · plusieurs · inverse : Auteurs (sources_auteurs) · personnes_oeuvres"]);
    expect(await relations("Idées · S.md")).toEqual(["Idées liées → Idées · plusieurs · symétrique · idees_idees"]);
    // Relation héritée : visible sur le sous-type avec son origine.
    const podcast = await relations("Podcasts · P.md");
    expect(podcast).toEqual(["Auteurs → Personnes · plusieurs · inverse : Oeuvres (personnes_oeuvres) · sources_auteurs"]);
    expect(view.contentEl.querySelector(".flat-mind-def-origin")!.textContent).toBe("hérité de Sources");
  });

  it.skipIf(!hasRealVault)("coffre réel : relations directes, inverses et symétriques des types existants", async () => {
    const vault = loadVault(REAL_VAULT);
    const { app, plugin, file } = await startPlugin(vault, { rootFolder: "Flat Mind", modules: { explorer: true, types: true, presentation: true } });
    const view = new PropertiesView({ app } as any, plugin.module("presentation")!);
    view.load();
    const relations = async (name: string) => {
      app.workspace.active = file(`Flat Mind/${name}.md`);
      await view.onOpen();
      view.render();
      const cell = [...view.contentEl.querySelectorAll(".flat-mind-prop")].find((r) => r.querySelector(".flat-mind-prop-label")?.textContent === "Relations")!;
      return [...cell.querySelectorAll(".flat-mind-def-desc")].map((d) => d.textContent);
    };
    expect(await relations("Citations · 52")).toContain("→ 📚 Sources · plusieurs · sans inverse · citations_sources");
    expect(await relations("Sources · 3")).toContain("→ 😎 Personnes · plusieurs · inverse : Oeuvres (personnes_oeuvres) · sources_auteurs");
    expect(await relations("Personnes · 4")).toContain("→ 📚 Sources · plusieurs · inverse : Auteurs (sources_auteurs) · personnes_oeuvres");
    expect(await relations("Idées · S")).toContain("→ 💡 Idées · plusieurs · symétrique · idees_idees");
    expect(await relations("Notes · 4P")).toContain("→ 📁 Concepts · une seule · sans inverse · notes_concepts");
  });
});
