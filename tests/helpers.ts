import { App, Notice, TFile } from "obsidian";
import FlatMindPlugin from "../src/main";

/** Laisse s'exécuter les promesses et minuteries en attente. */
export async function settle(rounds = 20): Promise<void> {
  for (let i = 0; i < rounds; i++) await new Promise((r) => setTimeout(r, 0));
}

/** Réglages des tests dont la fixture est à la racine du coffre : périmètre = tout le coffre. */
export const WHOLE_VAULT = { rootFolder: "" };

export async function startPlugin(seed: Record<string, string>, settings: any = WHOLE_VAULT) {
  (globalThis as any).window ??= globalThis;
  (globalThis as any).document ??= { querySelectorAll: () => [], activeElement: null };
  Notice.messages = [];
  const app = new App() as any;
  for (const [path, content] of Object.entries(seed)) app.vault.seed(path, content);
  app.metadataCache.recomputeLinks();
  const plugin = new FlatMindPlugin(app, { id: "flat-mind" } as any);
  (plugin as any).data = settings;
  await plugin.onload();
  (plugin as any).load?.();
  await settle();
  return { app, plugin, file: (path: string) => app.vault.getAbstractFileByPath(path) as TFile };
}
