import { type ForkSettings, isForkSettings } from "@openbot/contracts/ipc";
import type { Effect } from "effect";
import { runCauseEffect } from "../../backend/effect-boundary";
import { handler, type IpcGroupHandlers, payloadHandler } from "./define-ipc-group";

export interface ForkSettingsControl {
  get: () => ForkSettings;
  set: (settings: ForkSettings) => Effect.Effect<ForkSettings, { readonly cause: unknown }>;
}

function parseForkSettings(input: unknown): ForkSettings {
  if (!isForkSettings(input)) throw new Error("Fork settings are required.");
  return { externalGuiMcp: input.externalGuiMcp };
}

export function forkSettingsIpcHandlers(forkSettings: ForkSettingsControl): Pick<IpcGroupHandlers, "forkSettings"> {
  return {
    forkSettings: {
      get: handler(async () => forkSettings.get()),
      set: payloadHandler(parseForkSettings, (settings) => runCauseEffect(forkSettings.set(settings))),
    },
  };
}
