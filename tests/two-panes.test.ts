// @vitest-environment jsdom
import { MarkdownView } from "obsidian";
import { beforeAll, describe, expect, it } from "vitest";
import { installDomHelpers } from "./dom";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

beforeAll(() => installDomHelpers());

const ON = { rootFolder: "", modules: { explorer: true, types: true, presentation: true } };
const SEED: Record<string, string> = {
  "Sources · 3.md": note(`id: "3"
Name: Sources
Fields:
  - { Key: sources_nature, Name: Nature, Type: select, Values: [Livre, Vidéo] }
Layout:
  Header: [Name, sources_nature]
  Footer: [Créé le]`),
  "Ce cours · 4Z.md": note(`id: 4Z\nName: Ce cours\nType: "[[Sources · 3]]"\nsources_nature: Vidéo\nCréé le: 2026-12-01`),
};

/** Volet simulé en aperçu en direct sur la note. */
function pane(file: any) {
  const root = document.body.createDiv();
  const sizer = root.createDiv({ cls: "markdown-source-view" }).createDiv({ cls: "cm-sizer" });
  sizer.createDiv({ cls: "cm-contentContainer" });
  const view = Object.assign(Object.create(MarkdownView.prototype), { containerEl: root, contentEl: root, file });
  const value = (key: string) => sizer.querySelector(`.is-top [data-key="${key}"] .flat-mind-layout-value`)?.textContent;
  const containers = () => sizer.querySelectorAll(".flat-mind-decorations").length;
  return { root, sizer, view, value, containers };
}

describe("TASK-39 bandeaux de fiche avec deux volets ouverts", () => {
  it("un rafraîchissement différé pendant la saisie dans le premier volet n'est pas effacé par le second", async () => {
    const { app, plugin, file } = await startPlugin(SEED, ON);
    const a = pane(file("Ce cours · 4Z.md"));
    const b = pane(file("Ce cours · 4Z.md"));
    (app.workspace as any).leaves = [{ view: a.view }, { view: b.view }];
    plugin.decorations.refreshAll();
    expect(a.value("Name")).toBe("Ce cours");

    // Saisie en cours dans le premier volet.
    a.sizer.querySelector<HTMLElement>('.is-top [data-key="sources_nature"] .flat-mind-prop-display')!.click();
    const select = document.activeElement as HTMLSelectElement;
    expect(select.tagName).toBe("SELECT");
    // Une autre modification arrive pendant la saisie : A est différé, B est redessiné ensuite.
    await app.fileManager.processFrontMatter(file("Ce cours · 4Z.md"), (fm: any) => {
      fm.Name = "Ce cours renommé";
    });
    await settle();
    expect(b.value("Name")).toBe("Ce cours renommé");
    expect(a.value("Name")).toBe("Ce cours");
    // La saisie garde son focus et son contenu.
    expect(document.activeElement).toBe(select);

    // Fin de la saisie : le premier volet rattrape les données actuelles, sans doublon.
    select.blur();
    select.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    await settle(80);
    expect(a.value("Name")).toBe("Ce cours renommé");
    expect(a.containers()).toBe(2);
    expect(b.containers()).toBe(2);
    a.root.remove();
    b.root.remove();
  });

  it("même chose quand le volet en saisie est actualisé en dernier", async () => {
    const { app, plugin, file } = await startPlugin(SEED, ON);
    const a = pane(file("Ce cours · 4Z.md"));
    const b = pane(file("Ce cours · 4Z.md"));
    (app.workspace as any).leaves = [{ view: b.view }, { view: a.view }];
    plugin.decorations.refreshAll();
    a.sizer.querySelector<HTMLElement>('.is-top [data-key="sources_nature"] .flat-mind-prop-display')!.click();
    const select = document.activeElement as HTMLSelectElement;
    await app.fileManager.processFrontMatter(file("Ce cours · 4Z.md"), (fm: any) => {
      fm.Name = "Autre titre";
    });
    await settle();
    select.blur();
    select.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    await settle(80);
    expect(a.value("Name")).toBe("Autre titre");
    expect(b.value("Name")).toBe("Autre titre");
    a.root.remove();
    b.root.remove();
  });
});
