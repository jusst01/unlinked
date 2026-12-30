import { readFile } from "node:fs/promises";
import path from "node:path";
import bsc50AuditBundled from "@/data/bsc-50-eip3009-audit.json";
import mainnetProofsBundled from "@/data/mainnet-proofs.json";

const BUNDLED_FALLBACK: Record<string, unknown> = {
  "bsc-50-eip3009-audit.json": bsc50AuditBundled,
  "mainnet-proofs.json": mainnetProofsBundled,
};

export function getRepoRoot(): string {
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
  return (BUNDLED_FALLBACK[filename] as T | undefined) ?? null;
}

export const DEMO_MERCHANT_ADDRESS = "0x000000000000000000000000000000000000dEaD";
