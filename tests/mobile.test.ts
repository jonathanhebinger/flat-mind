// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { Menu, Modal } from "obsidian";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ExplorerView } from "../src/explorer/view";
import { PropertiesView } from "../src/presentation/panel";
import { installDomHelpers } from "./dom";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

beforeAll(() => installDomHelpers());
beforeEach(() => {
  (Modal as any).opened = [];
  (Menu as any).last = null;
});

const ON = { rootFolder: "", modules: { explorer: true, types: true, presentation: true } };
const SEED: Record<string, string> = {
  "Livres · L.md": note(`id: L
Name: Livres
Fields:
  - { Key: livres_titre, Name: Titre, Type: text }
  - { Key: livres_pages, Name: Pages, Type: number }
  - { Key: livres_lien, Name: Lien, Type: text }
Layout:
  Header: [Name, livres_titre, livres_pages]`),
  "Racine · R.md": note(`id: R\nName: Racine`),
  "Autre · A.md": note(`id: A\nName: Autre`),
  "Dune · 1.md": note(`id: "1"\nName: Dune\nType: "[[Livres · L]]"\nParents: ["[[Racine · R]]", "[[Autre · A]]"]`),
  "Dossier/Rangée · 2.md": note(`id: "2"\nName: Rangée`),
};

const tap = (el: Element) => el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
const menuItems = () => ((Menu as any).last as Menu & { items: any[] }).items;
const item = (title: string) => menuItems().find((i) => i.title === title);

async function explorer() {
  const ctx = await startPlugin(SEED, ON);
  const view = new ExplorerView({ app: ctx.app } as any, ctx.plugin.module("explorer")!);
  view.load();
  await view.onOpen();
  const rows = (path: string) => [...view.contentEl.querySelectorAll<HTMLElement>(`.flat-mind-row[data-path="${path}"]`)];
  return { ...ctx, view, rows };
}

describe("TASK-31 utilisation au toucher", () => {
  it("explorateur : chaque ligne a un bouton d'actions, sans clic droit ; il n'ouvre pas la note", async () => {
    const { rows, app, view } = await explorer();
    tap(rows("Racine · R.md")[0].querySelector(".flat-mind-toggle")!);
    // Dune apparaît sous ses deux parents.
    tap(rows("Autre · A.md")[0].querySelector(".flat-mind-toggle")!);
    expect(rows("Dune · 1.md")).toHaveLength(2);
    const dune = rows("Dune · 1.md")[0];
    const before = app.workspace.getActiveFile();
    tap(dune.querySelector(".flat-mind-row-menu")!);
    await settle();
    expect(app.workspace.getActiveFile()).toBe(before);
    expect(menuItems().map((i) => i.title)).toEqual(
      expect.arrayContaining(["Ajouter un parent…", "Nouvelle note enfant…", "Supprimer la note…"]),
    );
    const parent = menuItems().find((i) => i.title.startsWith("Retirer de « "))!;
    await parent.handler();
    await settle();
    expect(app.metadataCache.getFileCache(app.vault.getAbstractFileByPath("Dune · 1.md")).frontmatter.Parents).toHaveLength(1);

    // Un dossier physique propose la création d'une fiche, sans clic droit non plus.
    const folder = view.contentEl.querySelector<HTMLElement>(".flat-mind-folder-row .flat-mind-row-menu")!;
    tap(folder);
    expect(item("Nouvelle fiche dans ce dossier…")).toBeTruthy();
    // Un tap sur la ligne elle-même ouvre toujours la note.
    tap(rows("Racine · R.md")[0]);
    await settle();
    expect(app.workspace.getActiveFile()?.path).toBe("Racine · R.md");
  });

  it("panneau : la poignée d'un champ ouvre Monter / Descendre, qui réordonnent Fields du type", async () => {
    const ctx = await startPlugin(SEED, ON);
    const view = new PropertiesView({ app: ctx.app } as any, ctx.plugin.module("presentation")!);
    view.load();
    ctx.app.workspace.active = ctx.file("Dune · 1.md");
    await view.onOpen();
    view.render();
    const handle = (label: string) =>
      [...view.contentEl.querySelectorAll<HTMLElement>(".flat-mind-prop.is-draggable")]
        .find((r) => r.querySelector(".flat-mind-prop-label")!.textContent === label)!
        .querySelector<HTMLElement>(".flat-mind-drag-handle")!;
    const keys = () => (ctx.app.metadataCache.getFileCache(ctx.file("Livres · L.md")).frontmatter.Fields as any[]).map((f) => f.Key);
    tap(handle("Titre"));
    expect(item("Monter").disabled).toBe(true);
    await item("Descendre").handler();
    await settle();
    expect(keys()).toEqual(["livres_pages", "livres_titre", "livres_lien"]);
    view.render();
    tap(handle("Lien"));
    expect(item("Descendre").disabled).toBe(true);
    await item("Monter").handler();
    await settle();
    expect(keys()).toEqual(["livres_pages", "livres_lien", "livres_titre"]);
  });

  it("disposition : Monter / Descendre ordonnent une zone, le menu change de zone ; l'enregistrement suit", async () => {
    const ctx = await startPlugin(SEED, ON);
    ctx.plugin.module("presentation")!.openLayoutEditor(ctx.file("Livres · L.md"));
    const m = (Modal as any).opened.at(-1) as Modal;
    const row = (key: string) => m.contentEl.querySelector<HTMLElement>(`.flat-mind-layout-row[data-key="${key}"]`)!;
    const keys = (z: string) =>
      [...m.contentEl.querySelectorAll<HTMLElement>(`.flat-mind-layout-zone[data-zone="${z}"] .flat-mind-layout-row`)].map((r) => r.dataset.key);
    expect(row("Name").querySelector<HTMLButtonElement>(".flat-mind-layout-up")!.disabled).toBe(true);
    tap(row("Name").querySelector(".flat-mind-layout-down")!);
    expect(keys("header")).toEqual(["livres_titre", "Name", "livres_pages"]);
    tap(row("livres_pages").querySelector(".flat-mind-layout-up")!);
    expect(keys("header")).toEqual(["livres_titre", "livres_pages", "Name"]);
    const select = row("livres_lien").querySelector<HTMLSelectElement>(".flat-mind-layout-move")!;
    select.value = "footer";
    select.dispatchEvent(new Event("change"));
    expect(keys("footer")).toEqual(["livres_lien"]);
    [...m.contentEl.querySelectorAll("button")].find((b) => b.textContent === "Enregistrer")!.click();
    await settle();
    expect(ctx.app.metadataCache.getFileCache(ctx.file("Livres · L.md")).frontmatter.Layout).toEqual({
      Header: ["livres_titre", "livres_pages", "Name"],
      Footer: ["livres_lien"],
    });
  });

  it("le code du plugin n'utilise aucune API Node ou Electron absente sur mobile", () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.endsWith(".ts")) files.push(p);
      }
    };
    walk(join(__dirname, "..", "src"));
    const forbidden = /require\(|from "(node:|fs|path|os|child_process|electron|crypto)"|\bBuffer\.|process\.(env|platform|cwd)|FileSystemAdapter|getBasePath|\(\?<[=!]/;
    const offenders = files.filter((f) => forbidden.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
