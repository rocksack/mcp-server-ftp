#!/usr/bin/env node
import * as path from "path";
import { fileURLToPath } from "url";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ladePolicy } from "./policy.js";
import { ausWindows } from "./secrets.js";
import { windowsDialog } from "./approval.js";
import { protokoll } from "./audit.js";
import { baueServer } from "./server.js";
import { alsFehler } from "./errors.js";

// Die Regeldatei liegt fest neben dem Programm. Kein Schalter und keine Umgebungsvariable kann sie umlenken.
export const REGELDATEI = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "config", "policy.json");
try {
  const policy = ladePolicy(REGELDATEI);
  const s = baueServer({ policy, schluessel: ausWindows(policy.schluesselEintrag), freigabe: windowsDialog, protokoll: protokoll(policy.datenordner) });
  await s.connect(new StdioServerTransport());
} catch (e) {
  console.error(alsFehler(e).message);
  process.exit(1);
}
