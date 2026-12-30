import { readFile } from "node:fs/promises";
import path from "node:path";

export function getRepoRoot(): string {
  // When running inside packages/web or monorepo root
  const cwd = process.cwd();
  if (cwd.endsWith(path.join("packages", "web"))) {
    return path.resolve(cwd, "../..");
  }
  return cwd;
}

export async function readEvidenceJson<T = Record<string, unknown>>(
  filename: string
): Promise<T | null> {
  const candidates = [
    path.join(getRepoRoot(), "evidence", filename),
    path.join(process.cwd(), "evidence", filename),
    path.join(process.cwd(), "..", "..", "evidence", filename),
  ];
  for (const p of candidates) {
    try {
      const raw = await readFile(p, "utf8");
      return JSON.parse(raw) as T;
    } catch {
      // try next path
    }
  }
  return null;
}

export const DEMO_MERCHANT_ADDRESS = "0x000000000000000000000000000000000000dEaD";
