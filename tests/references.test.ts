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
    expect(text).toContain("• Chat : Parents, Auteurs");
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
