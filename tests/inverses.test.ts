// @vitest-environment jsdom
import { Modal } from "obsidian";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { installDomHelpers } from "./dom";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

beforeAll(() => installDomHelpers());
beforeEach(() => {
  (Modal as any).opened = [];
});

const ON = { rootFolder: "", modules: { explorer: true, types: true } };
const rel = (key: string, name: string, target: string, extra = "") =>
  `  - { Key: ${key}, Name: ${name}, Type: relation, Target: "[[${target}]]"${extra} }`;
const SEED: Record<string, string> = {
  // Une citation a plusieurs auteurs ; une personne a une seule « œuvre phare » (inverse simple).
  "Citations · 52.md": note(`id: "52"\nName: Citations\nTemplate: "[[Modèle citation]]"\nFields:
${rel("citations_auteurs", "Auteurs", "Personnes · 4", ", Multiple: true, Inverse: personnes_phare")}
${rel("citations_sources", "Sources", "Sources · 3")}`),
  "Personnes · 4.md": note(`id: "4"\nName: Personnes\nFields:\n${rel("personnes_phare", "Citation phare", "Citations · 52", ", Inverse: citations_auteurs")}`),
  "Livres · L.md": note(`id: L\nName: Livres\nFields:\n${rel("livres_auteurs", "Auteurs du livre", "Personnes · 4", ", Multiple: true, Inverse: personnes_livres")}`),
  // Inverse déclaré d'un seul côté : personnes_livres n'a pas d'Inverse en retour.
  "Personnes2 · 4B.md": note(`id: 4B\nName: Lecteurs\nExtends: "[[Personnes · 4]]"\nFields:\n${rel("personnes_livres", "Livres", "Livres · L", ", Multiple: true")}`),
  "Sources · 3.md": note(`id: "3"\nName: Sources\nFields: []`),
  "Idées · S.md": note(`id: S\nName: Idées\nFields:\n${rel("idees_idees", "Idées liées", "Idées · S", ", Multiple: true, Inverse: idees_idees")}`),
  "Modèle citation.md": note(`citations_auteurs: ["[[Mao · 56]]"]\nhumeur: sereine`, "Citation de {{title}}.\n"),
  "Mao · 56.md": note(`id: "56"\nName: Mao\nType: "[[Personnes · 4]]"\npersonnes_phare: []`),
  "Ray · 54.md": note(`id: "54"\nName: Ray\nType: "[[Personnes · 4]]"\npersonnes_phare: ["[[Chat · 55]]"]`),
  "Chat · 55.md": note(`id: "55"\nName: Chat\nType: "[[Citations · 52]]"\ncitations_auteurs: ["[[Ray · 54]]"]`),
  "Empire · 53.md": note(`id: "53"\nName: Empire\nType: "[[Citations · 52]]"\ncitations_auteurs: []`),
  "Ce cours · 4Z.md": note(`id: 4Z\nName: Ce cours\nType: "[[Sources · 3]]"`),
  "Dune · D1.md": note(`id: D1\nName: Dune\nType: "[[Livres · L]]"\nlivres_auteurs: ["[[Ada · A1]]"]`),
  "Ada · A1.md": note(`id: A1\nName: Ada\nType: "[[Personnes2 · 4B]]"\npersonnes_livres: ["[[Dune · D1]]", "[[Fondation · F1]]"]`),
  "Fondation · F1.md": note(`id: F1\nName: Fondation\nType: "[[Livres · L]]"\nlivres_auteurs: []`),
  "Entropie · 5G.md": note(`id: 5G\nName: Entropie\nType: "[[Idées · S]]"\nidees_idees: []`),
  "Multivers · 5D.md": note(`id: 5D\nName: Multivers\nType: "[[Idées · S]]"\nidees_idees: []`),
};

async function start() {
  const ctx = await startPlugin(SEED, ON);
  const types = ctx.plugin.module("types")!;
  const fm = (path: string) => ctx.app.metadataCache.getFileCache(ctx.file(path)).frontmatter as Record<string, any>;
  const set = async (path: string, key: string, value: unknown) => {
    await ctx.app.fileManager.processFrontMatter(ctx.file(path), (x: any) => {
      x[key] = value;
    });
    await settle(40);
  };
  const lastModal = () => (Modal as any).opened.at(-1) as Modal;
  const click = async (text: string) => {
    [...lastModal().contentEl.querySelectorAll("button")].find((b) => b.textContent === text)!.click();
    await settle(40);
  };
  return { ...ctx, types, fm, set, lastModal, click };
}

const linked = (value: unknown) => (Array.isArray(value) ? value : value ? [value] : []).map((v: any) => String(v).replace(/^\[\[|(\|.*)?\]\]$/g, ""));

describe("TASK-33 relations inverses : création, changement de type, inverse simple", () => {
  it("une fiche créée depuis un template qui préremplit une relation écrit l'inverse et garde le template", async () => {
    const { types, fm, file, app } = await start();
    const created = await types.creator.create({ name: "Pensée", type: file("Citations · 52.md"), parents: [], folder: "", stampCreation: false });
    await settle(40);
    expect(linked(fm(created.path).citations_auteurs)).toEqual(["Mao · 56"]);
    expect(fm(created.path).humeur).toBe("sereine");
    expect(await app.vault.read(created)).toContain("Citation de Pensée.");
    expect(linked(fm("Mao · 56.md").personnes_phare)).toEqual([created.basename]);
  });

  it("changer Type retire les inverses de l'ancienne relation, écrit ceux de la nouvelle ; les valeurs restent", async () => {
    const { fm, set } = await start();
    // Chat (citation de Ray) devient un livre : sa valeur citations_auteurs reste lisible, l'inverse part.
    await set("Chat · 55.md", "Type", "[[Livres · L]]");
    expect(linked(fm("Ray · 54.md").personnes_phare)).toEqual([]);
    expect(linked(fm("Chat · 55.md").citations_auteurs)).toEqual(["Ray · 54"]);
    // Une valeur déjà présente pour la nouvelle relation reçoit son inverse.
    await set("Ce cours · 4Z.md", "livres_auteurs", ["[[Ada · A1]]"]);
    await set("Ce cours · 4Z.md", "Type", "[[Livres · L]]");
    expect(linked(fm("Ada · A1.md").personnes_livres)).toContain("Ce cours · 4Z");
  });

  it("inverse simple occupé : le conflit est montré avant toute écriture ; Annuler préserve les fiches liées", async () => {
    const { fm, set, lastModal, click } = await start();
    const done = set("Empire · 53.md", "citations_auteurs", ["[[Ray · 54]]"]);
    await settle(40);
    const text = lastModal().contentEl.textContent!;
    expect(text).toContain("« Ray » a déjà « Chat » dans Citation phare, qui n'accepte qu'une valeur.");
    // Rien n'est encore écrit chez Ray ni chez Chat.
    expect(linked(fm("Ray · 54.md").personnes_phare)).toEqual(["Chat · 55"]);
    await click("Annuler");
    await done;
    expect(linked(fm("Ray · 54.md").personnes_phare)).toEqual(["Chat · 55"]);
    expect(linked(fm("Chat · 55.md").citations_auteurs)).toEqual(["Ray · 54"]);
    expect(linked(fm("Empire · 53.md").citations_auteurs)).toEqual([]);
  });

  it("inverse simple occupé : Remplacer rend tous les côtés cohérents", async () => {
    const { fm, set, click } = await start();
    const done = set("Empire · 53.md", "citations_auteurs", ["[[Ray · 54]]"]);
    await settle(40);
    await click("Remplacer");
    await done;
    await settle(40);
    expect(linked(fm("Ray · 54.md").personnes_phare)).toEqual(["Empire · 53"]);
    expect(linked(fm("Empire · 53.md").citations_auteurs)).toEqual(["Ray · 54"]);
    expect(linked(fm("Chat · 55.md").citations_auteurs)).toEqual([]);
  });

  it("la réparation signale conflits de cardinalité et inverses orphelins sans retirer de lien, et ajoute les inverses sans ambiguïté", async () => {
    const seed = start;
    const { types, fm, app, file } = await seed();
    // Écrits hors plugin (sans synchronisation) : un conflit et un inverse manquant.
    const raw = async (path: string, key: string, value: unknown) => {
      const vault = app.vault as any;
      const content = (await vault.read(file(path))).replace(new RegExp(`${key}: .*`), `${key}: ${JSON.stringify(value)}`);
      vault.files.get(path).content = content;
      app.metadataCache.index(file(path), content);
    };
    await raw("Empire · 53.md", "citations_auteurs", ["[[Ray · 54]]", "[[Mao · 56]]"]);
    const report = await types.relations.repair();
    expect(report.failures.some((f) => f.startsWith("Conflit : « Ray » › Citation phare"))).toBe(true);
    expect(report.failures).toContain("Inverse orphelin : « Ada » › Livres cite « Fondation », qui ne la cite pas dans Auteurs du livre.");
    // Mao recevait sans ambiguïté ; Ray et Chat sont intacts ; Ada garde Fondation.
    expect(linked(fm("Mao · 56.md").personnes_phare)).toEqual(["Empire · 53"]);
    expect(linked(fm("Ray · 54.md").personnes_phare)).toEqual(["Chat · 55"]);
    expect(linked(fm("Ada · A1.md").personnes_livres)).toEqual(["Dune · D1", "Fondation · F1"]);
  });

  it("parcours inchangés : n-m, symétrique et sans inverse", async () => {
    const { fm, set } = await start();
    await set("Dune · D1.md", "livres_auteurs", ["[[Ada · A1]]", "[[Mao · 56]]"]);
    // Mao n'est pas un Lecteur : pas de champ personnes_livres, rien d'écrit de travers.
    expect(fm("Mao · 56.md").personnes_livres).toBeUndefined();
    await set("Entropie · 5G.md", "idees_idees", ["[[Multivers · 5D]]"]);
    expect(linked(fm("Multivers · 5D.md").idees_idees)).toEqual(["Entropie · 5G"]);
    await set("Empire · 53.md", "citations_sources", ["[[Ce cours · 4Z]]"]);
    expect(fm("Ce cours · 4Z.md").citations_sources).toBeUndefined();
  });
});
