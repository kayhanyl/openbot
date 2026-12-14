import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  AGENT_PROVIDERS,
  COMPUTER_USE_MCP_SERVER_ID,
  COMPUTER_USE_MCP_SERVER_NAME,
  type McpTransport,
} from "@openbot/contracts/ipc";
import { Effect } from "effect";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";
import { completeLines } from "./complete-lines";

const OUT = resolve(import.meta.dirname, "../.openbot-build/fork-external-gui-mcp-service");
const root = await mkdtemp(join(tmpdir(), "openbot-fork-gui-mcp-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const fakeCodex = join(root, "codex");
const fakeLog = join(root, "codex.jsonl");

process.env.HOME = home;
process.env.CODEX_HOME = join(home, ".codex");
process.env.OPENBOT_CODEX_PATH = fakeCodex;
mkdirSync(home, { recursive: true });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const MCP_STDIO: McpTransport = "stdio";
const ALLOWANCE = "The user allows the MCP servers that they added for GUI work too:";

const FAKE_CODEX = `#!/usr/bin/env node
const { appendFileSync } = require("node:fs");
if (process.argv.includes("--version")) {
  process.stdout.write("codex-cli 0.160.1\\n");
  process.exit(0);
}
const LOG = ${JSON.stringify(fakeLog)};
const config = { config: { mcp_servers: {} }, layers: [{ name: { type: "user", file: "/fake/.codex/config.toml", profile: null }, version: "1", config: { mcp_servers: {} } }] };
let buffer = "";
let threads = 0;
let turns = 0;
process.stdout.on("error", (error) => {
  if (error.code === "EPIPE") process.exit(0);
  throw error;
});
const log = (entry) => appendFileSync(LOG, JSON.stringify(entry) + "\\n");
const write = (message) => process.stdout.write(JSON.stringify(message) + "\\n");
const servers = (params) => Object.keys((params.config && params.config.mcp_servers) || {});
const answer = (message) => {
  const params = message.params || {};
  switch (message.method) {
    case "initialize": return write({ id: message.id, result: {} });
    case "account/read": return write({ id: message.id, result: { account: { type: "chatgpt", email: "codex@example.com" } } });
    case "account/rateLimits/read": return write({ id: message.id, result: { rateLimits: { limitId: "codex", primary: null, secondary: null }, rateLimitsByLimitId: null } });
    case "model/list": return write({ id: message.id, result: { data: [{ model: "gpt-6-luna", displayName: "GPT-6 Luna" }] } });
    case "plugin/list": return write({ id: message.id, result: { marketplaces: [] } });
    case "config/read": return write({ id: message.id, result: config });
    case "config/batchWrite": return write({ id: message.id, result: {} });
    case "thread/start": {
      const id = "thread-" + (++threads);
      log({ method: "thread/start", threadId: id, instructions: params.developerInstructions, mcpServers: servers(params) });
      return write({ id: message.id, result: { thread: { id, turns: [] } } });
    }
    case "thread/resume":
      log({ method: "thread/resume", threadId: params.threadId, instructions: params.developerInstructions, mcpServers: servers(params) });
      return write({ id: message.id, result: { thread: { id: params.threadId, turns: [] } } });
    case "thread/unsubscribe": return write({ id: message.id, result: { status: "Unsubscribed" } });
    case "thread/archive": return write({ id: message.id, result: {} });
    case "thread/turns/list":
    case "thread/items/list": return write({ id: message.id, result: { data: [], nextCursor: null } });
    case "thread/read": return write({ id: message.id, result: { thread: { id: params.threadId, turns: [] } } });
    case "turn/start": {
      const turnId = "turn-" + (++turns);
      write({ id: message.id, result: { turn: { id: turnId, status: "inProgress", items: [] } } });
      write({ method: "turn/started", params: { threadId: params.threadId, turn: { id: turnId } } });
      write({ method: "item/completed", params: { threadId: params.threadId, turnId, item: { type: "agentMessage", id: "message-" + turnId, text: "Done.", phase: "final_answer" } } });
      return write({ method: "turn/completed", params: { threadId: params.threadId, turn: { id: turnId, status: "completed" } } });
    }
    default:
      if (message.id !== undefined) write({ id: message.id, result: {} });
  }
};
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let newline = buffer.indexOf("\\n");
  while (newline >= 0) {
    const line = buffer.slice(0, newline).trim();
    buffer = buffer.slice(newline + 1);
    if (line) answer(JSON.parse(line));
    newline = buffer.indexOf("\\n");
  }
});
`;

interface ThreadLog {
  method: string;
  threadId: string;
  instructions?: string;
  mcpServers?: string[];
}

const unused = () => Effect.die(new Error("Not used by this check."));
const browser: AgentBrowserHost = {
  listTabs: () => [],
  toolCanUseTab: () => false,
  beginTakeover: unused,
  endTakeover: () => {},
  resolveUploadTarget: unused,
  handleDynamicTool: unused,
  userControlTabFor: () => null,
  awaitUserControlRelease: unused,
  onChanged: () => () => {},
  onControlChanged: () => () => {},
  onDocumentChanged: () => () => {},
  clearControls: () => {},
  endControl: () => {},
  close: () => Effect.void,
  clearAgentSession: () => Effect.void,
  shareTab: () => undefined,
  unshareThread: () => undefined,
  agentTab: () => null,
};

async function waitFor<T>(label: string, read: () => T | null | undefined | false, timeoutMs = 20_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}.`);
    await new Promise((done) => setTimeout(done, 25));
  }
}

function threadLogs(): ThreadLog[] {
  let text = "";
  try {
    text = readFileSync(fakeLog, "utf8");
  } catch {
    return [];
  }
  return completeLines(text)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function stdioServer(id: string, name: string) {
  return {
    id,
    name,
    transport: MCP_STDIO,
    enabled: true,
    command: fakeCodex,
    args: [],
    env: [],
    envPassthrough: [],
    workingDirectory: "",
    url: "",
    headers: [],
  };
}

interface Report {
  passed: boolean;
  failures: string[];
  checks: { name: string; passed: boolean }[];
  sessions: { method: string; mcpServers: string[]; allowance: string | null }[];
}
const report: Report = { passed: false, failures: [], checks: [], sessions: [] };
function check(name: string, condition: boolean) {
  report.checks.push({ name, passed: condition });
  assert.ok(condition, name);
}

let externalGuiMcp = false;
await writeFile(fakeCodex, FAKE_CODEX, { mode: 0o755 });
const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const agents = new AgentService({
  store,
  mailbox,
  browser,
  preferredProvider: "codex",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "codex"),
  computerUseMcpServer: () => stdioServer(COMPUTER_USE_MCP_SERVER_ID, COMPUTER_USE_MCP_SERVER_NAME),
  externalGuiMcp: () => externalGuiMcp,
});

async function send(agentId: string, text: string) {
  const receipt = await runCauseEffect(agents.sendMessage({ agentId, text }));
  const deliveryId = receipt.deliveries[0]?.id;
  assert.ok(deliveryId, "no delivery");
  const status = await waitFor("the turn to end", () => {
    const value = mailbox.getDelivery(deliveryId)?.delivery.status;
    return value === "completed" || value === "failed" || value === "interrupted" ? value : null;
  });
  assert.equal(status, "completed", mailbox.getDelivery(deliveryId)?.delivery.error ?? status);
}

function latestSession(after: number): ThreadLog {
  const sessions = threadLogs().filter((entry) => entry.method === "thread/start" || entry.method === "thread/resume");
  const latest = sessions.at(-1);
  assert.ok(latest && sessions.length > after, "no new provider session");
  const allowanceAt = latest.instructions?.indexOf(ALLOWANCE) ?? -1;
  report.sessions.push({
    method: latest.method,
    mcpServers: latest.mcpServers ?? [],
    allowance: allowanceAt < 0 ? null : (latest.instructions ?? "").slice(allowanceAt, allowanceAt + 160),
  });
  return latest;
}

const sessionCount = () =>
  threadLogs().filter((entry) => entry.method === "thread/start" || entry.method === "thread/resume").length;

try {
  await runCauseEffect(agents.initialize());
  await runCauseEffect(agents.saveMcpServer({ config: stdioServer("", "mirroir") }));
  const agent = await runCauseEffect(
    agents.createAgent({
      name: "Phone",
      description: "Uses iPhone Mirroring.",
      avatarSeed: "phone",
      avatarHue: null,
      initialMessage: "Hello.",
    }),
  );

  let before = sessionCount();
  await send(agent.id, "First message with the setting off.");
  const off = latestSession(before);
  check("off: the provider gets the user MCP server", off.mcpServers?.includes("openbot_mirroir") === true);
  check("off: the instructions have no allowance", off.instructions?.includes(ALLOWANCE) === false);
  check(
    "off: the instructions keep the upstream rule",
    off.instructions?.includes("another desktop-control plugin") === true,
  );

  externalGuiMcp = true;
  agents.externalGuiMcpChanged();
  before = sessionCount();
  await send(agent.id, "Second message with the setting on.");
  const on = latestSession(before);
  check("on: the setting change opened a new provider session", sessionCount() > before);
  check(
    "on: the instructions name the server as Codex sees it",
    on.instructions?.includes(`${ALLOWANCE} openbot_mirroir.`) === true,
  );
  check(
    "on: the instructions do not name Computer Use as a user server",
    on.instructions?.includes(`${ALLOWANCE} ${COMPUTER_USE_MCP_SERVER_NAME}`) === false,
  );

  externalGuiMcp = false;
  agents.externalGuiMcpChanged();
  before = sessionCount();
  await send(agent.id, "Third message with the setting off again.");
  const offAgain = latestSession(before);
  check("off again: the allowance is gone", offAgain.instructions?.includes(ALLOWANCE) === false);
  report.passed = true;
} catch (error) {
  report.failures.push(error instanceof Error ? (error.stack ?? error.message) : String(error));
} finally {
  await runCauseEffect(agents.stop()).catch(() => undefined);
  database.close();
  await rm(root, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
}

process.stdout.write(
  `${report.passed ? "PASS" : "FAIL"} ${report.checks.length} checks. Report: ${join(OUT, "report.json")}\n`,
);
if (!report.passed) {
  process.stderr.write(`${report.failures.join("\n")}\n`);
  process.exit(1);
}
