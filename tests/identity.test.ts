import { Notice } from "obsidian";
import { describe, expect, it } from "vitest";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

const ON = { rootFolder: "", modules: { explorer: true, identity: true } };

const SEED: Record<string, string> = {
  "Mao · 56.md": note(`id: "56"\nName: Mao\naliases:\n  - Mao\n  - Mao Zedong`, "Corps de Mao.\n"),
  "Citation · 55.md": note(
    `id: "55"\nName: Citation\nParents:\n  - "[[Mao · 56|Mao]]"\ncitation_auteurs:\n  - "[[Mao · 56|Mao]]"`,
    "Voir [[Mao · 56]] et [[Mao · 56|le président]].\n",
  ),
  "Sans id.md": note(`Name: Sans id`),
};

async function rename(app: any, file: any, name: unknown) {
  await app.fileManager.processFrontMatter(file, (fm: any) => {
    fm.Name = name;
  });
  await settle(40);
}

describe("TASK-5 renommer une note en éditant Name", () => {
  it("Name renomme le fichier <titre> · <id>.md ; id, suffixe et corps conservés ; aliases remplace l'ancien titre", async () => {
    const { app, file } = await startPlugin(SEED, ON);
    await rename(app, file("Mao · 56.md"), "Mao Tsé-toung");
    expect(app.vault.getAbstractFileByPath("Mao · 56.md")).toBeNull();
    const renamed = file("Mao Tsé-toung · 56.md");
    expect(renamed).toBeTruthy();
    const fm = app.metadataCache.getFileCache(renamed).frontmatter;
    expect(fm.id).toBe("56");
    expect(fm.Name).toBe("Mao Tsé-toung");
    // L'ancien titre est remplacé à sa place ; les alias ajoutés à la main restent.
    expect(fm.aliases).toEqual(["Mao Tsé-toung", "Mao Zedong"]);
    expect(await app.vault.read(renamed)).toContain("Corps de Mao.");
  });

  it("les liens du corps et du frontmatter suivent et ouvrent toujours la note ; le texte affiché suit le titre", async () => {
    const { app, file } = await startPlugin(SEED, ON);
    await rename(app, file("Mao · 56.md"), "Mao Tsé-toung");
    const citation = file("Citation · 55.md");
    const fm = app.metadataCache.getFileCache(citation).frontmatter;
    expect(fm.Parents).toEqual(["[[Mao Tsé-toung · 56|Mao Tsé-toung]]"]);
    expect(fm.citation_auteurs).toEqual(["[[Mao Tsé-toung · 56|Mao Tsé-toung]]"]);
    const body = await app.vault.read(citation);
    // Le texte choisi à la main dans le corps reste tel quel.
    expect(body).toContain("Voir [[Mao Tsé-toung · 56]] et [[Mao Tsé-toung · 56|le président]].");
    for (const link of [fm.Parents[0], "Mao Tsé-toung · 56"]) {
      const linkpath = link.replace(/^\[\[|\|.*$|\]\]$/g, "");
      expect(app.metadataCache.getFirstLinkpathDest(linkpath, citation.path)?.path).toBe("Mao Tsé-toung · 56.md");
    }
  });

  it("nom invalide ou déjà occupé : message, Name rétabli, fichier inchangé", async () => {
    const seed = { ...SEED, "Président · 56.md": note(`Name: Doublon`) };
    const { app, file } = await startPlugin(seed, ON);
    for (const [name, message] of [
      ["Mao/Zedong", /ne peut pas contenir/],
      ["   ", /ne peut pas être vide/],
      ["Président", /existe déjà/],
    ] as const) {
      Notice.messages = [];
      await rename(app, file("Mao · 56.md"), name);
      expect(Notice.messages.join("\n")).toMatch(message);
      const fm = app.metadataCache.getFileCache(file("Mao · 56.md")).frontmatter;
      expect(fm.Name).toBe("Mao");
      expect(fm.aliases).toEqual(["Mao", "Mao Zedong"]);
    }
    expect(app.vault.getMarkdownFiles().map((f: any) => f.path).sort()).toEqual(Object.keys(seed).sort());
    // La note reste utilisable : un renommage valide passe ensuite.
    await rename(app, file("Mao · 56.md"), "Mao Zedong");
    expect(file("Mao Zedong · 56.md")).toBeTruthy();
  });

  it("une note sans id reçoit son identifiant au premier renommage ; le chargement ne renomme rien", async () => {
    const { app, file } = await startPlugin(SEED, ON);
    expect(file("Sans id.md")).toBeTruthy();
    await rename(app, file("Sans id.md"), "Avec id");
    const renamed = app.vault.getMarkdownFiles().find((f: any) => f.path.startsWith("Avec id · "));
    expect(renamed).toBeTruthy();
    const fm = app.metadataCache.getFileCache(renamed).frontmatter;
    expect(renamed.basename).toBe(`Avec id · ${fm.id}`);
    expect(fm.id).toBe("57");
  });
});
