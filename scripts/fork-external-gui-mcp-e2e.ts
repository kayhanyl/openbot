import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS, type AgentProviderId } from "@openbot/contracts/agent-providers";
import {
  type AgentSummary,
  COMPUTER_USE_MCP_SERVER_ID,
  COMPUTER_USE_MCP_SERVER_NAME,
  DEFAULT_AGENT_DEFAULTS,
  GITHUB_CONNECTOR_MCP_SERVER_ID,
  GITHUB_CONNECTOR_MCP_SERVER_NAME,
  type McpServerConfig,
} from "@openbot/contracts/ipc";
import { Effect } from "effect";
import { type DeveloperInstructionOptions, developerInstructions } from "../src/backend/agent/developer-instructions";
import { externalGuiMcpServerNames } from "../src/backend/agent/external-gui-mcp.fork";
import { FORK_SETTINGS_FILE, forkSettingsStore } from "../src/main/fork-settings-store.fork";

const ROOT = resolve(import.meta.dirname, "..");
const OUT = resolve(ROOT, ".openbot-build/fork-external-gui-mcp");
const PLUGIN_BAN = "desktop-control plugin";
const ALLOWANCE = "The user allows the MCP servers that they added for GUI work too:";

function agent(provider: AgentProviderId, computerUse: boolean): AgentSummary {
  return {
    id: "agent-1",
    name: "Tester",
    title: "",
    description: "",
    notifications: false,
    provider,
    model: "default",
    reasoningEffort: "medium",
    threadId: null,
    workspacePath: "/workspace",
    preview: "",
    updatedAt: null,
    avatarSeed: "agent-1",
    avatarHue: null,
    avatarUrl: null,
    computerUse,
  };
}

function mcpServer(id: string, name: string, enabled = true): McpServerConfig {
  return {
    id,
    name,
    transport: "stdio",
    enabled,
    command: "true",
    args: [],
    env: [],
    envPassthrough: [],
    workingDirectory: "",
    url: "",
    headers: [],
  };
}

const BRANCHES: Record<string, { computerUse: boolean; options: DeveloperInstructionOptions }> = {
  ready: { computerUse: true, options: {} },
  notReady: { computerUse: true, options: { computerUseNotReady: true } },
  ownChat: { computerUse: false, options: { computerUseInOwnChat: true } },
  off: { computerUse: false, options: {} },
};

function prompt(provider: AgentProviderId, branch: string, extra: DeveloperInstructionOptions): string {
  const { computerUse, options } = BRANCHES[branch] ?? { computerUse: true, options: {} };
  return developerInstructions(agent(provider, computerUse), "/shared", [], "/automation", DEFAULT_AGENT_DEFAULTS, {
    platform: "darwin",
    ...options,
    ...extra,
  });
}

const failures: string[] = [];
function check(condition: boolean, message: string): void {
  if (!condition) failures.push(message);
}

const configs = [
  mcpServer(COMPUTER_USE_MCP_SERVER_ID, COMPUTER_USE_MCP_SERVER_NAME),
  mcpServer(GITHUB_CONNECTOR_MCP_SERVER_ID, GITHUB_CONNECTOR_MCP_SERVER_NAME),
  mcpServer("user-mirroir", "mirroir"),
  mcpServer("user-off", "disabled_tool", false),
];
const names = externalGuiMcpServerNames(configs);
check(JSON.stringify(names) === JSON.stringify(["mirroir"]), `server names: ${JSON.stringify(names)}`);

const variants: Record<string, { off: boolean; empty: boolean; on: boolean }> = {};
for (const provider of AGENT_PROVIDERS) {
  for (const branch of Object.keys(BRANCHES)) {
    const upstream = prompt(provider, branch, {});
    const empty = prompt(provider, branch, { externalGuiMcpServers: [] });
    const on = prompt(provider, branch, { externalGuiMcpServers: names });
    const key = `${provider}/${branch}`;
    const result = {
      off: upstream.includes(PLUGIN_BAN) && !upstream.includes(ALLOWANCE),
      empty: empty === upstream,
      on: on.includes(`${ALLOWANCE} mirroir.`) && on.startsWith(upstream.slice(0, 200)),
    };
    variants[key] = result;
    check(result.off, `${key}: upstream text changed`);
    check(result.empty, `${key}: an empty server list changed the prompt`);
    check(result.on, `${key}: the allowance is missing`);
  }
}

const folder = mkdtempSync(join(tmpdir(), "openbot-fork-settings-"));
const path = join(folder, FORK_SETTINGS_FILE);
const store = await Effect.runPromise(
  Effect.gen(function* () {
    const first = forkSettingsStore(path);
    yield* first.load();
    const initial = first.get();
    yield* first.set({ externalGuiMcp: true });
    const second = forkSettingsStore(path);
    yield* second.load();
    return { initial, reloaded: second.get(), file: readFileSync(path, "utf8") };
  }),
);
rmSync(folder, { recursive: true, force: true });
check(store.initial.externalGuiMcp === false, "the default setting is not off");
check(store.reloaded.externalGuiMcp === true, "the saved setting did not load again");

mkdirSync(OUT, { recursive: true });
const report = { ok: failures.length === 0, failures, serverNames: names, store, variants };
writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(
  `${report.ok ? "PASS" : "FAIL"} ${Object.keys(variants).length} prompt variants. Report: ${join(OUT, "report.json")}\n`,
);
if (!report.ok) {
  process.stderr.write(`${failures.join("\n")}\n`);
  process.exit(1);
}
