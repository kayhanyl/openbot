import { isBoolean, isDynamicRecord } from "./runtime-values";

export interface ForkSettings {
  externalGuiMcp: boolean;
}

export const DEFAULT_FORK_SETTINGS: ForkSettings = { externalGuiMcp: false };

export function isForkSettings(value: unknown): value is ForkSettings {
  return isDynamicRecord(value) && isBoolean(value.externalGuiMcp);
}
