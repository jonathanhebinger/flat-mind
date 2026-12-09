// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { Menu, Modal } from "obsidian";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { renderZone } from "../src/presentation/layout-view";
import { installDomHelpers } from "./dom";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

beforeAll(() => installDomHelpers());
beforeEach(() => {
  (Modal as any).opened = [];
  (Menu as any).last = null;
});

const ON = { rootFolder: "", modules: { explorer: true, types: true, presentation: true, timestamps: true } };
const SEED: Record<string, string> = {
  "Sources · 3.md": note(`id: "3"
Name: Sources
Fields:
  - { Key: sources_nature, Name: Nature, Type: select, Values: [Livre, Vidéo] }
  - { Key: sources_auteurs, Name: Auteurs, Type: relation, Multiple: true, Target: "[[Personnes · 4]]" }
Layout:
  Header: [Name, sources_nature, { Key: sources_auteurs, Format: list }]
  Footer: [Créé le]`),
  "Personnes · 4.md": note(`id: "4"\nName: Personnes\nFields: []`),
  "Mao · 56.md": note(`id: "56"\nName: Mao\nType: "[[Personnes · 4]]"`),
  "Ce cours · 4Z.md": note(`id: 4Z\nName: Ce cours\nType: "[[Sources · 3]]"\nsources_nature: Vidéo\nsources_auteurs: ["[[Mao · 56]]"]\nCréé le: "2026-12-01"`),
};

async function open() {
  const ctx = await startPlugin(SEED, ON);
  ctx.plugin.module("presentation")!.openLayoutEditor(ctx.file("Sources · 3.md"));
  const m = (Modal as any).opened.at(-1) as Modal;
  document.body.appendChild(m.contentEl);
  const row = (key: string) => m.contentEl.querySelector<HTMLElement>(`.flat-mind-layout-row[data-key="${key}"]`)!;
  const label = (key: string) => row(key).querySelector<HTMLElement>(".flat-mind-layout-label")!;
  const zoneOf = (key: string) => row(key).closest<HTMLElement>(".flat-mind-layout-zone")!.dataset.zone;
  const keys = (z: string) => [...m.contentEl.querySelectorAll<HTMLElement>(`.flat-mind-layout-zone[data-zone="${z}"] .flat-mind-layout-row`)].map((r) => r.dataset.key);
  const menu = () => (Menu as any).last as { items: { title: string; disabled: boolean; handler: () => void }[] };
  const act = (title: string) => menu().items.find((i) => i.title === title)!.handler();
  const fm = () => ctx.app.metadataCache.getFileCache(ctx.file("Sources · 3.md")).frontmatter as Record<string, any>;
  const button = (text: string) => [...m.contentEl.querySelectorAll("button")].find((b) => b.textContent === text)!;
  return { ...ctx, m, row, label, zoneOf, keys, menu, act, fm, button };
}

describe("TASK-53 en-tête à une ligne par propriété et actions de disposition", () => {
  it("en-tête : un élément par propriété, dans l'ordre du type ; le format liste reste interne à la propriété", async () => {
    const ctx = await startPlugin(SEED, ON);
    const types = ctx.plugin.module("types")!;
    const el = document.createElement("div");
    const f = ctx.file("Ce cours · 4Z.md");
    renderZone(ctx.plugin.module("presentation")!, types.registry.typeOf(f).type!, f, el, "header", () => {});
    const items = [...el.querySelectorAll<HTMLElement>(".flat-mind-layout.is-header > .flat-mind-layout-item")];
    expect(items.map((i) => [i.dataset.key, i.className.replace("flat-mind-layout-item ", "")])).toEqual([
      ["Name", "is-inline"],
      ["sources_nature", "is-inline"],
      ["sources_auteurs", "is-list"],
    ]);
    // Une ligne par propriété dans l'en-tête, rangées conservées dans le pied.
    const css = readFileSync("styles.css", "utf8");
    expect(css).toMatch(/\.flat-mind-layout\.is-header \{ flex-direction: column;/);
    expect(css).not.toMatch(/\.flat-mind-layout\.is-footer \{ flex-direction: column/);
  });

  it("plus de sélecteur de zone : le nom ouvre les actions (clic, clavier, clic droit) avec les deux autres zones", async () => {
    const { m, label, row, menu } = await open();
    expect(m.contentEl.querySelector("select")).toBeNull();
    expect(label("sources_nature").getAttribute("aria-label")).toBe("Nature (En-tête) : actions");
    label("sources_nature").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(menu().items.map((i) => i.title)).toEqual(["Déplacer vers Pied de note", "Déplacer vers Masqué", "Monter", "Descendre"]);
    (Menu as any).last = null;
    row("Créé le").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    expect(menu().items.map((i) => i.title)).toEqual(["Déplacer vers En-tête", "Déplacer vers Masqué", "Monter", "Descendre"]);
    expect(menu().items.filter((i) => i.disabled).map((i) => i.title)).toEqual(["Monter", "Descendre"]);
  });

  it("déplacement entre les trois zones : le focus suit l'élément ; Monter garde le focus sur son bouton", async () => {
    const { label, keys, act, zoneOf, row } = await open();
    label("sources_auteurs").click();
    act("Déplacer vers Pied de note");
    expect(zoneOf("sources_auteurs")).toBe("footer");
    expect(document.activeElement).toBe(label("sources_auteurs"));
    label("sources_auteurs").click();
    act("Déplacer vers Masqué");
    expect(zoneOf("sources_auteurs")).toBe("hidden");
    expect(document.activeElement).toBe(label("sources_auteurs"));
    label("sources_auteurs").click();
    act("Déplacer vers En-tête");
    expect(keys("header")).toEqual(["Name", "sources_nature", "sources_auteurs"]);
    expect(document.activeElement).toBe(label("sources_auteurs"));
    row("sources_auteurs").querySelector<HTMLButtonElement>(".flat-mind-layout-up")!.click();
    expect(keys("header")).toEqual(["Name", "sources_auteurs", "sources_nature"]);
    expect(document.activeElement).toBe(row("sources_auteurs").querySelector(".flat-mind-layout-up"));
    label("sources_auteurs").click();
    act("Monter");
    expect(keys("header")).toEqual(["sources_auteurs", "Name", "sources_nature"]);
    // En tête de zone, Monter est désactivé : le focus revient sur le nom.
    expect(document.activeElement).toBe(label("sources_auteurs"));
  });

  it("Enregistrer garde les clés et le format de Layout et applique zone et ordre ; Annuler ne change rien", async () => {
    const first = await open();
    const before = JSON.stringify(first.fm().Layout);
    first.label("Créé le").click();
    first.act("Déplacer vers En-tête");
    first.button("Annuler").click();
    await settle();
    expect(JSON.stringify(first.fm().Layout)).toBe(before);

    const { label, act, button, fm } = await open();
    label("sources_nature").click();
    act("Déplacer vers Pied de note");
    label("Name").click();
    act("Descendre");
    button("Enregistrer").click();
    await settle();
    expect(fm().Layout).toEqual({ Header: [{ Key: "sources_auteurs", Format: "list" }, "Name"], Footer: ["Créé le", "sources_nature"] });
  });
});
