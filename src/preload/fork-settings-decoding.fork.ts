import { type ForkSettings, isForkSettings } from "@openbot/contracts/ipc";

export function decodeForkSettings(value: unknown): ForkSettings {
  if (!isForkSettings(value)) throw new Error("Invalid fork settings.");
  return { externalGuiMcp: value.externalGuiMcp };
}
