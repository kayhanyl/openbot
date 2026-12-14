import { DEFAULT_FORK_SETTINGS, type ForkSettings, isForkSettings } from "@openbot/contracts/ipc";
import { isDynamicRecord } from "@openbot/contracts/runtime-values";
import { PreferenceStore } from "./preference-file";

export const FORK_SETTINGS_FILE = "openbot-fork-settings-v1.json";

function decodeForkSettings(parsed: unknown): ForkSettings | null {
  if (!isDynamicRecord(parsed) || parsed.version !== 1 || !isForkSettings(parsed)) return null;
  return { externalGuiMcp: parsed.externalGuiMcp };
}

export function forkSettingsStore(path: string): PreferenceStore<ForkSettings> {
  return new PreferenceStore({ path, defaultValue: DEFAULT_FORK_SETTINGS, decode: decodeForkSettings });
}
