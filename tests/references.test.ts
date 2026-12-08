// @vitest-environment jsdom
import { Modal, Notice } from "obsidian";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { installDomHelpers } from "./dom";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

beforeAll(() => installDomHelpers());
beforeEach(() => {
  (Modal as any).opened = [];
});

const ON = { rootFolder: "", modules: { explorer: true, types: true } };
const SEED: Record<string, string> = {
  "Citations · 52.md": note(`id: "52"
Name: Citations
Fields:
  - { Key: citations_auteurs, Name: Auteurs, Type: relation, Multiple: true, Target: "[[Personnes · 4]]", Inverse: personnes_citations }`),
  "Personnes · 4.md": note(`id: "4"
Name: Personnes
Fields:
  - { Key: personnes_citations, Name: Citations, Type: relation, Multiple: true, Target: "[[Citations · 52]]", Inverse: citations_auteurs }`),
  "Idées · S.md": note(`id: S
Name: Idées
Fields:
  - { Key: idees_idees, Name: Idées liées, Type: relation, Multiple: true, Target: "[[Idées · S]]", Inverse: idees_idees }`),
  "Racine · R.md": note(`id: R\nName: Racine`),
  "Mao · 56.md": note(`id: "56"\nName: Mao\nType: "[[Personnes · 4]]"\npersonnes_citations: ["[[Chat · 55|Chat]]"]`),
  "Ray · 54.md": note(`id: "54"\nName: Ray\nType: "[[Personnes · 4]]"\npersonnes_citations: ["[[Chat · 55|Chat]]"]`),
  "Chat · 55.md": note(
    `id: "55"\nName: Chat\nType: "[[Citations · 52]]"\nParents: ["[[Mao · 56]]", "[[Racine · R]]"]\ncitations_auteurs: ["[[Mao · 56|Mao]]", "[[Ray · 54]]"]\nautre: "[[Mao · 56]]"`,
    "Voir [[Mao · 56]].\n",
  ),
  "Entropie · 5G.md": note(`id: 5G\nName: Entropie\nType: "[[Idées · S]]"\nidees_idees: ["[[Multivers · 5D|Multivers]]"]`),
  "Multivers · 5D.md": note(`id: 5D\nName: Multivers\nType: "[[Idées · S]]"\nidees_idees: ["[[Entropie · 5G|Entropie]]"]`),
  "A/Doublon · D1.md": note(`id: D1\nName: Doublon`),
  "B/Doublon · D1.md": note(`id: D2\nName: Doublon`),
  "Ref · X.md": note(`id: X\nName: Ref\nParents: ["[[A/Doublon · D1|Doublon]]", "[[B/Doublon · D1|Doublon]]"]`),
};

async function start() {
  const ctx = await startPlugin(SEED, ON);
  const fm = (p: string) => ctx.app.metadataCache.getFileCache(ctx.file(p))?.frontmatter as Record<string, any>;
  const refs = ctx.plugin.references;
  const lastModal = () => (Modal as any).opened.at(-1) as Modal;
  const click = async (m: Modal, text: string) => {
    [...m.contentEl.querySelectorAll("button")].find((b) => b.textContent === text)!.click();
    await settle(40);
  };
  return { ...ctx, fm, refs, lastModal, click };
}

describe("TASK-29 suppression d'une note et nettoyage de ses liens", () => {
  it("la confirmation nomme la note et les fiches et champs touchés ; Annuler ne change rien", async () => {
    const { refs, file, lastModal, click, app } = await start();
    const before = await app.vault.read(file("Chat · 55.md"));
    const done = refs.deleteWithConfirmation(file("Mao · 56.md"));
    const m = lastModal();
    const text = m.contentEl.textContent!;
    expect(text).toContain("Supprimer « Mao » ?");
    expect(text).toContain("Chat : Parents, Auteurs");
    expect(text).not.toContain("Ray");
    await click(m, "Annuler");
    expect(await done).toBe(false);
    expect(file("Mao · 56.md")).toBeTruthy();
    expect(await app.vault.read(file("Chat · 55.md"))).toBe(before);
  });

  it("confirmer met la note à la corbeille et ne retire que les liens qui la visaient", async () => {
    const { refs, file, fm, lastModal, click, app } = await start();
    const done = refs.deleteWithConfirmation(file("Mao · 56.md"));
    await click(lastModal(), "Supprimer");
    expect(await done).toBe(true);
    expect(file("Mao · 56.md")).toBeNull();
    expect(fm("Chat · 55.md")).toMatchObject({
      Parents: ["[[Racine · R]]"],
      citations_auteurs: ["[[Ray · 54]]"],
      autre: "[[Mao · 56]]",
    });
    expect((await app.vault.read(file("Chat · 55.md"))).endsWith("Voir [[Mao · 56]].\n")).toBe(true);
    expect(fm("Ray · 54.md").personnes_citations).toEqual(["[[Chat · 55|Chat]]"]);
    expect(Notice.messages.some((n: string) => n.includes("Liens vers « Mao » retirés de 1 note(s)"))).toBe(true);
  });

  it("une suppression depuis l'explorateur natif est nettoyée : relation symétrique et homonymes", async () => {
    const { file, fm, app } = await start();
    await app.vault.delete(file("Multivers · 5D.md"));
    await settle(40);
    expect(fm("Entropie · 5G.md").idees_idees).toEqual([]);
    await app.vault.delete(file("A/Doublon · D1.md"));
    await settle(40);
    expect(fm("Ref · X.md").Parents).toEqual(["[[B/Doublon · D1|Doublon]]"]);
  });

  it("une mise à la corbeille en échec ne retire aucun lien", async () => {
    const { refs, file, fm, lastModal, click, app } = await start();
    (app.fileManager as any).trashFile = async () => {
      throw new Error("verrouillé");
    };
    const done = refs.deleteWithConfirmation(file("Mao · 56.md"));
    await click(lastModal(), "Supprimer");
    expect(await done).toBe(false);
    expect(fm("Chat · 55.md").citations_auteurs).toEqual(["[[Mao · 56|Mao]]", "[[Ray · 54]]"]);
    expect(Notice.messages.at(-1)).toContain("aucun lien n'a été retiré");
  });

  it("une écriture du nettoyage en échec est signalée ; la relance ne touche que les liens encore orphelins", async () => {
    const { refs, file, fm, app } = await start();
    const vault = app.vault as any;
    vault.failWrites.add("Chat · 55.md");
    await app.vault.delete(file("Mao · 56.md"));
    await settle(40);
    await app.vault.delete(file("Ray · 54.md"));
    await settle(40);
    expect(Notice.messages.at(-1)).toContain("non retirés dans :\nChat");
    expect(refs.pendingCount).toBe(3);
    // Mao revient au même chemin : ses liens ne sont plus orphelins.
    await app.vault.create("Mao · 56.md", note(`id: "56"\nName: Mao\nType: "[[Personnes · 4]]"`));
    await settle(40);
    vault.failWrites.clear();
    await refs.retry();
    await settle(40);
    expect(fm("Chat · 55.md")).toMatchObject({ Parents: ["[[Mao · 56]]", "[[Racine · R]]"], citations_auteurs: ["[[Mao · 56|Mao]]"] });
    expect(refs.pendingCount).toBe(0);
  });

  it("l'explorateur Flat Mind propose la suppression avec confirmation", async () => {
    const { plugin } = await start();
    const { Menu } = await import("obsidian");
    const explorer = plugin.module("explorer")!;
    const view = new (await import("../src/explorer/view")).ExplorerView({ app: plugin.app } as any, explorer);
    (view as any).openMenu(new MouseEvent("contextmenu"), plugin.app.vault.getAbstractFileByPath("Chat · 55.md"), []);
    const item = (Menu as any).last.items.find((i: any) => i.title === "Supprimer la note…");
    expect(item.warning).toBe(true);
    item.handler();
    expect(((Modal as any).opened.at(-1) as Modal).titleEl.textContent).toBe("Supprimer la note");
  });
});

const IMPACT_SEED: Record<string, string> = {
  ...SEED,
  "Citations · 52.md": note(`id: "52"
Name: Citations
Template: "[[Modèle · T]]"
Fields:
  - { Key: citations_auteurs, Name: Auteurs, Type: relation, Multiple: true, Target: "[[Personnes · 4]]", Inverse: personnes_citations }`),
  "Penseurs · 5.md": note(`id: "5"
Name: Penseurs
Extends: "[[Personnes · 4]]"
Fields: []`),
  "Modèle · T.md": note(`id: T
Name: Modèle`),
  "Autre/Modèle · T.md": note(`id: T2
Name: Modèle`),
  "Enfant · E1.md": note(`id: E1
Name: Enfant
Parents: ["[[Racine · R]]"]`),
  "Seul · Z1.md": note(`id: Z1
Name: Seul`),
  "Ray · 54.md": note(`id: "54"
Name: Ray
Type: "[[Personnes · 4]]"
personnes_citations: ["[[Chat · 55|Chat]]"]`, "![[Mao · 56#Bio]]\n"),
};
const IMPACT_ON = {
  ...ON,
  types: { newNoteFolder: "", folderRules: [{ folder: "Gens", type: "[[Personnes · 4]]" }] },
  journal: { folder: "Journal", templates: { day: "Autre/Modèle · T", week: "", month: "", year: "" } },
};

async function impact(path: string) {
  const ctx = await startPlugin(IMPACT_SEED, IMPACT_ON);
  (ctx.plugin.settings as any).clipper = { typePath: "Personnes · 4.md", mapping: {} };
  const done = ctx.plugin.references.deleteWithConfirmation(ctx.file(path));
  const modal = (Modal as any).opened.at(-1) as Modal;
  const section = (cls: string) =>
    [...modal.contentEl.querySelectorAll(`.flat-mind-delete-section.is-${cls} li`)].map((li) => li.textContent);
  const cancel = async () => {
    [...modal.contentEl.querySelectorAll("button")].find((b) => b.textContent === "Annuler")!.click();
    await settle(40);
    return done;
  };
  return { ...ctx, modal, section, cancel };
}

describe("TASK-30 vérifier parents et dépendances avant suppression", () => {
  it("sans aucune référence : chaque groupe le dit", async () => {
    const { section, cancel, file } = await impact("Seul · Z1.md");
    expect(section("tree")).toEqual(["Sans parent : la note n'apparaît qu'à la racine.", "Aucun enfant."]);
    expect(section("cleaned")).toEqual(["Aucune fiche ne la cite dans Parents ou dans une relation."]);
    expect(section("reported")).toEqual(["Aucun type, template ni réglage ne l'utilise."]);
    expect(section("body")).toEqual(["Aucune note ne la cite dans son texte."]);
    expect(await cancel()).toBe(false);
    expect(file("Seul · Z1.md")).toBeTruthy();
  });

  it("un seul parent, puis un parent parmi plusieurs : enfants qui passent à la racine ou restent sous leurs autres parents", async () => {
    let ctx = await impact("Enfant · E1.md");
    expect(ctx.section("tree")).toEqual(["Disparaît de sous : Racine", "Aucun enfant."]);
    await ctx.cancel();
    ctx = await impact("Racine · R.md");
    expect(ctx.section("tree")).toEqual([
      "Sans parent : la note n'apparaît qu'à la racine.",
      "Perdent leur dernier parent et passent à la racine : Enfant",
      "Chat reste sous Mao",
    ]);
    expect(ctx.section("cleaned")).toEqual(["Chat : Parents", "Enfant : Parents"]);
    await ctx.cancel();
  });

  it("un type utilisé : fiches, sous-types, relations cibles, règle de dossier et Web Clipper sont signalés ; Annuler ne change rien", async () => {
    const { section, modal, cancel, app, file } = await impact("Personnes · 4.md");
    expect(section("reported")).toEqual([
      "Fiches de ce type (Type) : Mao, Ray",
      "Types qui l'étendent (Extends) : Penseurs",
      "Relations qui la ciblent (Target) : Citations › Auteurs",
      "Règle de dossier (réglages) : Gens",
      "Type des captures web (réglages) : Web Clipper",
    ]);
    // Les liens retirés et les références seulement signalées sont deux groupes distincts.
    expect(modal.contentEl.querySelector(".is-reported .flat-mind-delete-intro")!.textContent).toContain("Rien n'est modifié");
    expect(modal.contentEl.querySelector(".is-cleaned h4")!.textContent).toBe("Liens retirés");
    const before = await Promise.all(["Mao · 56.md", "Penseurs · 5.md", "Citations · 52.md"].map((p) => app.vault.read(file(p))));
    expect(await cancel()).toBe(false);
    expect(file("Personnes · 4.md")).toBeTruthy();
    expect(await Promise.all(["Mao · 56.md", "Penseurs · 5.md", "Citations · 52.md"].map((p) => app.vault.read(file(p))))).toEqual(before);
  });

  it("un type qui se cible lui-même ne se signale pas", async () => {
    const { section, cancel } = await impact("Idées · S.md");
    expect(section("reported")).toEqual(["Fiches de ce type (Type) : Entropie, Multivers"]);
    await cancel();
  });

  it("un template partagé est résolu par chemin : l'homonyme d'un autre dossier n'est pas compté", async () => {
    let ctx = await impact("Modèle · T.md");
    expect(ctx.section("reported")).toEqual(["Template de type (Template) : Citations"]);
    await ctx.cancel();
    ctx = await impact("Autre/Modèle · T.md");
    expect(ctx.section("reported")).toEqual(["Template du journal (réglages) : Jour"]);
    await ctx.cancel();
  });

  it("liens et transclusions du corps sont un groupe à part, laissé tel quel", async () => {
    const { section, modal } = await impact("Mao · 56.md");
    expect(section("body")).toEqual(["Liens : Chat", "Transclusions : Ray"]);
    expect(section("cleaned")).toEqual(["Chat : Parents, Auteurs"]);
    expect(section("tree")).toEqual(["Sans parent : la note n'apparaît qu'à la racine.", "Chat reste sous Racine"]);
    expect(modal.contentEl.querySelector(".is-body .flat-mind-delete-intro")!.textContent).toContain("Rien n'est modifié");
  });
});
