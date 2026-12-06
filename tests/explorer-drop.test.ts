// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import { Notice } from "obsidian";
import { installDomHelpers } from "./dom";
import { FIXTURE } from "./fixtures";
import { openExplorer } from "./explorer-helpers";
import { hasRealVault, loadVault, REAL_VAULT } from "./vault-loader";

beforeAll(() => installDomHelpers());

// Le coffre réel est rangé dans le dossier Flat Mind (TASK-22).
const NOTE = "Flat Mind/Cosmologie des Trous Noirs · 5I.md";

describe("TASK-4 ajouter un parent par glisser-déposer", () => {
  it.skipIf(!hasRealVault)("note réelle à deux parents déposée sous un troisième : trois branches, données conservées", async () => {
    const ctx = await openExplorer(loadVault(REAL_VAULT), {});
    const { app, file, reveal, drop, module } = ctx;
    const before = app.vault.content(NOTE);
    const fmBefore = app.metadataCache.getFileCache(file(NOTE)).frontmatter;
    expect(module.hierarchy.parentsOf(NOTE)).toHaveLength(2);
    const fileCount = app.vault.getMarkdownFiles().length;

    await drop(reveal(NOTE), reveal("Flat Mind/Entropie · 5H.md"));

    const fm = app.metadataCache.getFileCache(file(NOTE)).frontmatter;
    expect(fm.Parents.slice(0, 2)).toEqual(fmBefore.Parents);
    expect(fm.Parents).toHaveLength(3);
    expect(fm.Parents[2]).toBe("[[Entropie · 5H|Entropie]]");
    expect(fm.Type).toEqual(fmBefore.Type);
    expect(fm.Name).toEqual(fmBefore.Name);
    expect(fm.id).toEqual(fmBefore.id);
    expect(app.vault.getMarkdownFiles()).toHaveLength(fileCount);
    expect(file(NOTE)).toBeTruthy();
    // Corps inchangé.
    expect(app.vault.content(NOTE).split(/\n---\n/).pop()).toBe(before.split(/\n---\n/).pop());

    const parents = module.hierarchy.parentsOf(NOTE);
    expect(parents).toHaveLength(3);
    for (const p of parents) reveal(NOTE, p);
    expect(new Set(ctx.rows(NOTE).map(ctx.branch))).toEqual(new Set(parents));
  });

  it("déposer sur un parent déjà présent ne crée pas de doublon", async () => {
    const { reveal, drop, app, file } = await openExplorer(FIXTURE);
    const before = app.vault.content("Andrew Huberman · 4O.md");
    await drop(reveal("Andrew Huberman · 4O.md"), reveal("Personnes · 4.md"));
    expect(app.vault.content("Andrew Huberman · 4O.md")).toBe(before);
    expect(Notice.messages.at(-1)).toContain("déjà un parent");
    expect(app.metadataCache.getFileCache(file("Andrew Huberman · 4O.md")).frontmatter.Parents).toHaveLength(2);
  });

  it("déposer sur soi-même ou sur un descendant n'ajoute pas de cycle", async () => {
    const { reveal, drop, app } = await openExplorer(FIXTURE);
    const before = app.vault.content("Personnes · 4.md");
    const personnes = reveal("Personnes · 4.md");
    await drop(personnes, personnes);
    expect(Notice.messages.at(-1)).toContain("propre parent");
    await drop(reveal("Personnes · 4.md"), reveal("Mao · 56.md"));
    expect(Notice.messages.at(-1)).toContain("cycle");
    expect(app.vault.content("Personnes · 4.md")).toBe(before);
  });

  it("le champ Parent n'est ni lu ni recopié : seul le lien déposé entre dans Parents", async () => {
    const { reveal, drop, app, file } = await openExplorer(FIXTURE);
    await drop(reveal("Divers.md"), reveal("Mao · 56.md"));
    const fm = app.metadataCache.getFileCache(file("Divers.md")).frontmatter;
    expect(fm.Parents).toEqual(["[[Mao · 56|Mao]]"]);
    expect(fm.Parent).toBe("[[Home]]");
  });
});
