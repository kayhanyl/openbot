import { type McpServerConfig, RESERVED_MCP_SERVER_NAMES } from "@openbot/contracts/ipc";

const BUILT_IN_MCP_SERVER_ID_PREFIX = "openbot-";

export function externalGuiMcpServerNames(
  configs: readonly McpServerConfig[],
  visibleName: (config: McpServerConfig) => string = (config) => config.name,
): string[] {
  const reserved: readonly string[] = RESERVED_MCP_SERVER_NAMES;
  return configs
    .filter(
      (config) =>
        config.enabled && !config.id.startsWith(BUILT_IN_MCP_SERVER_ID_PREFIX) && !reserved.includes(config.name),
    )
    .map(visibleName);
}

export function withExternalGuiMcp(rule: string, serverNames: readonly string[] | undefined): string {
  if (!serverNames?.length) return rule;
  return `${rule} The user allows the MCP servers that they added for GUI work too: ${serverNames.join(", ")}. For these servers only, this replaces the rules against desktop-control plugins and against control of desktop applications outside the embedded browser. Use one when a task fits its tools, such as an iPhone through iPhone Mirroring. Do not use two desktop-control tools in the same app at the same time.`;
}
