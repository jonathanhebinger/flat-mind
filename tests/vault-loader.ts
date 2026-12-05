import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/** Charge en mémoire les notes Markdown d'un coffre réel (lecture seule). */
export function loadVault(root: string): Record<string, string> {
  const result: Record<string, string> = {};
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (name.startsWith(".")) continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith(".md")) result[relative(root, full).replace(/\\/g, "/")] = readFileSync(full, "utf8");
    }
  };
  walk(root);
  return result;
}

export const REAL_VAULT = process.env.FLAT_MIND_VAULT ?? "C:/Users/jonat/Desktop/My";
export const hasRealVault = existsSync(REAL_VAULT);
