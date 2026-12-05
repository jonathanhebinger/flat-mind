import { App, Notice, TFile } from "obsidian";
import FlatMindPlugin from "../src/main";

/** Laisse s'exécuter les promesses et minuteries en attente. */
export async function settle(rounds = 20): Promise<void> {
  for (let i = 0; i < rounds; i++) await new Promise((r) => setTimeout(r, 0));
}

export function fm(lines: Record<string, unknown>, body = ""): string {
  // YAML minimal via la lib yaml du faux runtime.
  const { stringifyYaml } = require("obsidian");
  return `---\n${stringifyYaml(lines)}---\n${body}`;
}

export async function startPlugin(seed: Record<string, string>, settings: any = null) {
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
