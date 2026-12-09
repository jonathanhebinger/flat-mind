import { describe, expect, it } from "vitest";
import { splitBasename } from "../src/core/links";
import { periodOf } from "../src/journal/period";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

const ON = {
  rootFolder: "",
  modules: { explorer: true, identity: true, types: true, journal: true },
  journal: { folder: "Journal", templates: { day: "Modèles/Jour", week: "", month: "", year: "" } },
};
const SEED: Record<string, string> = {
  "Personnes · 4.md": note(`id: "4"\nName: Personnes\nTemplate: "[[Modèles/Fiche]]"\nFields: []`),
  "Modèles/Fiche.md": note(`statut: à lire`, "Notes sur {{title}}.\n"),
  "Modèles/Jour.md": note(`humeur: ""`, "# {{title}}\n"),
  "Système · 0.md": note(`id: 0\nName: Système`),
  "Ancienne · 5G.md": note(`Name: Ancienne`),
  "Sans suffixe.md": note(`Name: Sans suffixe`),
};

async function start() {
  const ctx = await startPlugin(SEED, ON);
  const types = ctx.plugin.module("types")!;
  const journal = ctx.plugin.module("journal")!;
  const fm = (f: any) => ctx.app.metadataCache.getFileCache(f).frontmatter as Record<string, any>;
  const person = () => ctx.file("Personnes · 4.md");
  const createFiche = (name: string) =>
    types.creator.create({ name, type: person(), parents: [], folder: "", stampCreation: false });
  /** Chaque fiche porte dans son suffixe l'id de son frontmatter ; tous les id sont distincts. */
  const expectCoherent = (files: any[]) => {
    const ids = files.map((f) => String(fm(f).id));
    expect(files.map((f) => splitBasename(f.basename).id)).toEqual(ids);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain("0");
  };
  return { ...ctx, types, journal, fm, createFiche, expectCoherent };
}

describe("TASK-32 identifiants uniques pour les créations simultanées", () => {
  it("deux fiches créées ensemble avec un template reçoivent deux id distincts, repris dans leurs suffixes", async () => {
    const { createFiche, expectCoherent, fm, app } = await start();
    const [a, b] = await Promise.all([createFiche("Alok"), createFiche("Lex")]);
    await settle();
    expectCoherent([a, b]);
    // Le template a bien été appliqué aux deux.
    expect(fm(a).statut).toBe("à lire");
    expect(await app.vault.read(b)).toContain("Notes sur Lex.");
  });

  it("cas mixte : une fiche et une note de journal créées ensemble", async () => {
    const { createFiche, journal, expectCoherent } = await start();
    const [fiche, day, week] = await Promise.all([
      createFiche("Alok"),
      journal.findOrCreate(periodOf("day", { y: 2026, m: 12, d: 9 })),
      journal.findOrCreate(periodOf("week", { y: 2026, m: 12, d: 9 })),
    ]);
    await settle();
    expectCoherent([fiche, day!, week!]);
  });

  it("au renommage, une note garde son id (frontmatter, suffixe ou 0) ; une note sans id en reçoit un nouveau, unique", async () => {
    const { app, file, fm, createFiche, expectCoherent } = await start();
    const rename = (f: any, name: string) =>
      app.fileManager.processFrontMatter(f, (x: any) => {
        x.Name = name;
      });
    // Renommage d'une note sans id pendant qu'une fiche est créée.
    const [, fiche] = await Promise.all([rename(file("Sans suffixe.md"), "Avec id"), createFiche("Alok")]);
    await rename(file("Ancienne · 5G.md"), "Nouvelle");
    await rename(file("Système · 0.md"), "Socle");
    await settle(40);
    const renamed = app.vault.getMarkdownFiles().find((f: any) => f.basename.startsWith("Avec id"));
    expectCoherent([renamed, fiche]);
    // Le suffixe déjà présent devient l'id ; l'id 0 n'est pas remplacé.
    expect(fm(file("Nouvelle · 5G.md")).id).toBe("5G");
    expect(fm(file("Socle · 0.md")).id).toBe(0);
  });

  it("un échec d'écriture puis une relance : les fichiers déjà créés restent cohérents, aucun id n'est réutilisé", async () => {
    const { app, createFiche, expectCoherent } = await start();
    const vault = app.vault as any;
    const original = vault.create.bind(vault);
    let fail = true;
    vault.create = async (path: string, data: string) => {
      if (fail && path.startsWith("Alok")) {
        fail = false;
        throw new Error("disque plein");
      }
      return original(path, data);
    };
    const [first, lex] = await Promise.allSettled([createFiche("Alok"), createFiche("Lex")]);
    expect(first.status).toBe("rejected");
    const retry = await createFiche("Alok");
    await settle();
    const files = [(lex as PromiseFulfilledResult<any>).value, retry];
    expectCoherent(files);
    // L'id réservé par la tentative échouée n'est pas redonné ; aucun fichier partiel.
    expect(app.vault.getMarkdownFiles().filter((f: any) => f.basename.startsWith("Alok"))).toHaveLength(1);
  });
});
