// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import { Notice } from "obsidian";
import { ExplorerView } from "../src/explorer/view";
import { installDomHelpers } from "./dom";
import { FIXTURE } from "./fixtures";
import { settle, startPlugin } from "./helpers";
import { hasRealVault, loadVault, REAL_VAULT } from "./vault-loader";

beforeAll(() => installDomHelpers());

async function openExplorer(seed: Record<string, string>) {
  const ctx = await startPlugin(seed);
  const module = ctx.plugin.module("explorer")!;
  const view = new ExplorerView({ app: ctx.app } as any, module);
  ctx.app.workspace.getLeavesOfType = () => [{ view }];
  view.load();
  await view.onOpen();
  const rows = (path: string) => [...view.contentEl.querySelectorAll<HTMLElement>(".flat-mind-row")].filter((r) => r.dataset.path === path);
  /** Déplie la première branche menant à `path`. */
  const reveal = (path: string) => {
    const h = module.hierarchy;
    const chain = [path];
    while (!h.roots.includes(chain[0])) chain.unshift(h.parentsOf(chain[0]).find((x) => !h.hidden.has(x))!);
    for (const p of chain.slice(0, -1)) {
      const row = rows(p).find((r) => r.closest(".flat-mind-node")!.classList.contains("is-collapsed"));
      row?.querySelector<HTMLElement>(".flat-mind-toggle")?.click();
    }
    return rows(path)[0];
  };
  const drop = async (source: HTMLElement, target: HTMLElement) => {
    source.dispatchEvent(new Event("dragstart"));
    target.dispatchEvent(new Event("dragover", { cancelable: true }));
    target.dispatchEvent(new Event("drop", { cancelable: true }));
    await settle();
  };
  return { ...ctx, module, view, rows, reveal, drop };
}

const NOTE = "Cosmologie des Trous Noirs · 5I.md";

describe("TASK-4 ajouter un parent par glisser-déposer", () => {
  it.skipIf(!hasRealVault)("note réelle à deux parents déposée sous un troisième : trois branches, données conservées", async () => {
    const ctx = await openExplorer(loadVault(REAL_VAULT));
    const { app, file, reveal, drop, module } = ctx;
    const before = app.vault.content(NOTE);
    const fmBefore = app.metadataCache.getFileCache(file(NOTE)).frontmatter;
    expect(module.hierarchy.parentsOf(NOTE)).toHaveLength(2);
    const fileCount = app.vault.getMarkdownFiles().length;

    await drop(reveal(NOTE), reveal("Entropie · 5H.md"));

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
    for (const p of parents) {
      reveal(p);
      const row = ctx.rows(p)[0];
      if (row.closest(".flat-mind-node")!.classList.contains("is-collapsed")) row.querySelector<HTMLElement>(".flat-mind-toggle")!.click();
    }
    expect(ctx.rows(NOTE).length).toBeGreaterThanOrEqual(3);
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

  it("une note qui ne porte que l'ancien Parent garde ce lien en gagnant le nouveau", async () => {
    const { reveal, drop, app, file } = await openExplorer(FIXTURE);
    await drop(reveal("Divers.md"), reveal("Mao · 56.md"));
    const fm = app.metadataCache.getFileCache(file("Divers.md")).frontmatter;
    expect(fm.Parents).toEqual(["[[Home]]", "[[Mao · 56|Mao]]"]);
    expect(fm.Parent).toBe("[[Home]]");
  });
});
