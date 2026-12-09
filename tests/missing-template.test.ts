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
  "Sources · 3.md": note(`id: "3"\nName: Sources\nTemplate: "[[Modèle disparu]]"\nFields:\n  - { Key: sources_nature, Name: Nature, Type: text }`),
  "Podcasts · P.md": note(`id: P\nName: Podcasts\nExtends: "[[Sources · 3]]"\nFields: []`),
  "Idées · S.md": note(`id: S\nName: Idées\nTemplate: "[[Modèle idée]]"\nFields: []`),
  "Personnes · 4.md": note(`id: "4"\nName: Personnes\nFields: []`),
  "Modèle idée.md": note(`statut: à creuser`, "Idée : {{title}}\n"),
};

async function start() {
  const ctx = await startPlugin(SEED, ON);
  const types = ctx.plugin.module("types")!;
  const open = (type: string) => {
    types.openCreateModal({ type: ctx.file(type) });
    const m = (Modal as any).opened.at(-1) as Modal;
    const warning = () => m.contentEl.querySelector(".flat-mind-create-warning")!.textContent;
    const create = async (name: string) => {
      const input = m.contentEl.querySelector<HTMLInputElement>("input")!;
      input.value = name;
      input.dispatchEvent(new Event("input"));
      [...m.contentEl.querySelectorAll("button")].find((b) => b.textContent === "Créer")!.click();
      await settle(20);
      return ctx.app.vault.getMarkdownFiles().find((f: any) => f.basename.startsWith(name))!;
    };
    return { m, warning, create };
  };
  return { ...ctx, types, open };
}

describe("TASK-40 template de type introuvable", () => {
  it("template hérité introuvable : la création le signale avec le type qui le déclare et crée la fiche avec ses champs", async () => {
    const { open, app } = await start();
    const { warning, create } = open("Podcasts · P.md");
    expect(warning()).toBe(
      "Template introuvable « [[Modèle disparu]] », déclaré par le type parent « Sources » (hérité) : la fiche sera créée avec ses champs, sans le contenu du template.",
    );
    const file = await create("Lex");
    expect(app.metadataCache.getFileCache(file).frontmatter).toHaveProperty("sources_nature");
    expect(Notice.messages.at(-1)).toContain("la fiche a été créée avec ses champs");
  });

  it("template déclaré par le type lui-même ; changer de type met l'avertissement à jour", async () => {
    const { open } = await start();
    const { m, warning } = open("Sources · 3.md");
    expect(warning()).toContain("déclaré par le type « Sources » :");
    const select = m.contentEl.querySelector<HTMLSelectElement>("select")!;
    select.value = "Personnes · 4.md";
    select.dispatchEvent(new Event("change"));
    expect(warning()).toBe("");
  });

  it("template valide ou type sans template : aucun avertissement", async () => {
    const { open, app } = await start();
    let modal = open("Idées · S.md");
    expect(modal.warning()).toBe("");
    const before = Notice.messages.length;
    const file = await modal.create("Entropie");
    expect(app.metadataCache.getFileCache(file).frontmatter.statut).toBe("à creuser");
    expect(Notice.messages.slice(before).some((m: string) => m.includes("Template introuvable"))).toBe(false);
    modal = open("Personnes · 4.md");
    expect(modal.warning()).toBe("");
  });
});
