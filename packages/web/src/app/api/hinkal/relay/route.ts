import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HINKAL_API_BASE = "https://api.hinkal.io";

const ALLOWED_PATHS = new Set<string>([
  "/create-session",
  "/balance",
  "/recipient-info",
  "/get-fee",
  "/deposit",
  "/deposit-for-other",
  "/withdraw",
  "/private-send",
]);

interface RelayRequestBody {
  method?: "GET" | "POST";
  path?: string;
  query?: Record<string, string>;
  body?: Record<string, unknown>;
  signature?: string;
}

export async function POST(req: Request) {
  let payload: RelayRequestBody;
  try {
    payload = (await req.json()) as RelayRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const method = payload.method;
  const routePath = payload.path;
  const signature = payload.signature;

  if ((method !== "GET" && method !== "POST") || !routePath || !ALLOWED_PATHS.has(routePath)) {
    return NextResponse.json(
      { error: "Disallowed Hinkal relay method or path" },
      { status: 400 }
    );
  }
  if (!signature || typeof signature !== "string" || signature.length < 64) {
    return NextResponse.json(
      { error: "Missing x-hinkal-request-signature" },
      { status: 400 }
    );
  }

  try {
    const qs =
      method === "GET" && payload.query
        ? `?${new URLSearchParams(payload.query).toString()}`
        : "";
    const url = `${HINKAL_API_BASE}${routePath}${qs}`;

    const upstream = await fetch(url, {
      method,
      headers: {
        "Content-Type": "application/json",
        "x-hinkal-request-signature": signature,
      },
      ...(method === "POST" ? { body: JSON.stringify(payload.body ?? {}) } : {}),
      cache: "no-store",
    });

    const text = await upstream.text();
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
    return NextResponse.json(json, { status: upstream.status });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to reach Hinkal enclave" },
      { status: 502 }
    );
  }
}
