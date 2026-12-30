#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  McpSchemas,
  handleCallTab,
  handleOpenTab,
  handleQuoteX402,
  handleRecoverZeroDoxx,
  handleScanBsc50,
} from "./tools.js";

const server = new McpServer({
  name: "unlinked-mcp",
  version: "0.1.0",
});

function jsonResult(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

server.tool(
  "unlinked_scan_bsc50",
  "Scan all 50 Hinkal-supported BSC Mainnet tokens live for EIP-3009 transferWithAuthorization compatibility.",
  McpSchemas.scanBsc50.shape,
  async (args) => jsonResult(await handleScanBsc50(args))
);

server.tool(
  "unlinked_quote_x402",
  "Probe an x402 endpoint safely without spending funds and compute the optimal Unlinked route across all 50 BSC tokens.",
  McpSchemas.quoteX402.shape,
  async (args) => jsonResult(await handleQuoteX402(args))
);

server.tool(
  "unlinked_pay_x402",
  "Pre-flight-safe x402 quote & payment planner enforcing EIP-3009 guard, price ceiling, and zero-doxx recovery policy.",
  McpSchemas.quoteX402.shape,
  async (args) => jsonResult(await handleQuoteX402(args))
);

server.tool(
  "unlinked_open_tab",
  "Open a fixed-bucket ephemeral Ed25519 private session tab (0 plaintext keys written to disk).",
  McpSchemas.openTab.shape,
  async (args) => jsonResult(handleOpenTab(args))
);

server.tool(
  "unlinked_call_tab",
  "Issue a monotonic-nonce voucher on an open Unlinked tab with Delivery Guard (auto-rollback on HTTP 503/500/injection).",
  McpSchemas.callTab.shape,
  async (args) => jsonResult(handleCallTab(args))
);

server.tool(
  "unlinked_recover_zero_doxx",
  "Build a zero-doxx Neutral Relayer recovery & Hinkal deposit-for-other (0 bps) plan so MainWallet never touches TempWallet.",
  McpSchemas.recoverZeroDoxx.shape,
  async (args) => jsonResult(handleRecoverZeroDoxx(args))
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("unlinked-mcp error:", err);
  process.exit(1);
});
