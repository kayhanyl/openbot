import type { OpenBotDesktopApi } from "@openbot/contracts/ipc";
import { SwitchField } from "@openbot/ui";
import { useText } from "@openbot/ui/text";
import { createSignal, onCleanup, onSettled } from "solid-js";
import { actionToast } from "../../action-toast";

function forkSettingsPort(): OpenBotDesktopApi["forkSettings"] {
  return window.openbot.forkSettings;
}

export function ExternalGuiMcpSetting() {
  const { t } = useText();
  const [enabled, setEnabled] = createSignal(false);
  const [busy, setBusy] = createSignal(true);
  let disposed = false;

  onSettled(() => {
    void forkSettingsPort()
      .get()
      .then((settings) => {
        if (!disposed) setEnabled(settings.externalGuiMcp);
      })
      .finally(() => {
        if (!disposed) setBusy(false);
      });
  });
  onCleanup(() => {
    disposed = true;
  });

  const change = async (on: boolean) => {
    setBusy(true);
    try {
      const saved = await forkSettingsPort().set({ externalGuiMcp: on });
      if (!disposed) setEnabled(saved.externalGuiMcp);
    } catch {
      actionToast.error(t("computerUse.fork.externalGuiMcp.saveFailed"));
    } finally {
      if (!disposed) setBusy(false);
    }
  };

  return (
    <SwitchField
      data-settings-row="computerUse.fork.externalGuiMcp.title"
      checked={enabled()}
      disabled={busy()}
      onChange={(on) => void change(on)}
      label={t("computerUse.fork.externalGuiMcp.title")}
      description={t("computerUse.fork.externalGuiMcp.description")}
    />
  );
}
