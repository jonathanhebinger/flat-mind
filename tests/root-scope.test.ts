// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import { renderRootFolderSetting } from "../src/root-folder";
import { installDomHelpers } from "./dom";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

beforeAll(() => installDomHelpers());

const ON = { rootFolder: "FM", modules: { explorer: true, identity: true } };
const SEED: Record<string, string> = {
  "FM/Alpha · 7.md": note(`id: "7"\nName: Alpha`),
  "FM/Dedans · 8.md": note(`id: "8"\nName: Dedans\nParents: ["[[Alpha · 7|Alpha]]"]`),
  "Perso/Dehors.md": note(`lien: "[[Alpha · 7|Alpha]]"`, "Voir [[Alpha · 7|Alpha]].\n"),
  "Autre/Vide.md": note(`x: 1`),
};

describe("TASK-35 périmètre du dossier Flat Mind", () => {
  it("renommage : Obsidian suit le chemin des liens partout ; Flat Mind ne réécrit le libellé que dans le périmètre", async () => {
    const { app, file } = await startPlugin(SEED, ON);
    await app.fileManager.processFrontMatter(file("FM/Alpha · 7.md"), (fm: any) => {
      fm.Name = "Beta";
    });
    await settle(40);
    expect(file("FM/Beta · 7.md")).toBeTruthy();
    // Dans le périmètre : chemin (Obsidian) et libellé (Flat Mind).
    expect(app.metadataCache.getFileCache(file("FM/Dedans · 8.md")).frontmatter.Parents).toEqual(["[[Beta · 7|Beta]]"]);
    // Hors périmètre : seul le chemin suit (mise à jour native) ; le libellé n'est pas touché.
    const outside = await app.vault.read(file("Perso/Dehors.md"));
    expect(outside).toContain('lien: "[[Beta · 7|Alpha]]"');
    expect(outside).toContain("Voir [[Beta · 7|Alpha]].");
  });

  it("le réglage garde le dernier périmètre validé : saisir, vider, annuler ou valider un dossier absent ne change rien", async () => {
    const { app, plugin } = await startPlugin(SEED, ON);
    let restarts = 0;
    const restart = plugin.restartAll.bind(plugin);
    plugin.restartAll = () => {
      restarts++;
      restart();
    };
    const el = document.createElement("div");
    renderRootFolderSetting(el, plugin);
    const input = el.querySelector("input")!;
    const button = (text: string) => [...el.querySelectorAll("button")].find((b) => b.textContent === text)!;
    const status = () => el.querySelector(".flat-mind-root-status")!.textContent;
    const type = (v: string) => {
      input.value = v;
      input.dispatchEvent(new Event("input"));
    };
    const files = () => app.vault.getMarkdownFiles().map((f: any) => f.path).sort();
    const before = files();

    type("");
    expect(plugin.settings.rootFolder).toBe("FM");
    expect(plugin.notes.inScope("Perso/Dehors.md")).toBe(false);
    button("Valider").click();
    await settle();
    expect(status()).toContain("vider le champ ne change pas le périmètre");
    expect(plugin.settings.rootFolder).toBe("FM");

    type("Inexistant");
    button("Valider").click();
    await settle();
    expect(status()).toContain("« Inexistant » n'est pas un dossier du coffre.");
    expect(plugin.settings.rootFolder).toBe("FM");

    type("Autre");
    button("Annuler").click();
    expect(input.value).toBe("FM");
    expect(plugin.settings.rootFolder).toBe("FM");
    expect(restarts).toBe(0);

    type("Autre/");
    button("Valider").click();
    await settle();
    expect(plugin.settings.rootFolder).toBe("Autre");
    expect(status()).toBe("Périmètre actif : Autre.");
    expect(restarts).toBe(1);
    expect(plugin.notes.inScope("FM/Alpha · 7.md")).toBe(false);
    // Aucun fichier déplacé.
    expect(files()).toEqual(before);
  });
});
