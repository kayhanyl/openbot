# Fork değişiklikleri

Upstream koduna yapılan her değişiklik için bir satır: dosya, ne, neden. Fork'a özel yeni dosyalar da burada.

Kurallar:

- Her özellik kendi `feature/<ad>` dalında. `main`, `upstream/main`'i izler.
- Upstream dosyalarında değişen satırlarda `// FORK:` işareti var. Bu, deponun "yorum yok"
  varsayılanının yerine geçen bir geliştirici kararı. Arama: `rg "FORK:"`.
- Yeni fork kodu mümkünse yeni dosyalarda (`*.fork.ts`, `*.fork.tsx`).
- Yeni davranışın bir ayarı var; varsayılanı upstream davranışı.

## Upstream'i birleştirme

```bash
git fetch upstream
git switch -c merge/upstream-$(date +%Y%m%d) main
git merge upstream/main
rg -n "FORK:" src packages scripts
```

Çakışmaları `// FORK:` işaretlerine göre çöz, ilgili testleri çalıştır, sonra `main`'e birleştir.

## Değişiklikler

| Dosya | Ne | Neden |
| --- | --- | --- |
| `docs/fork/ARCHITECTURE.md` | Yeni: fork için tek sayfalık harita | Yön bulma |
| `docs/fork/CHANGES.md` | Yeni: bu liste | Upstream birleştirmelerini kolay tutmak |
| `packages/contracts/src/ipc-fork-settings.fork.ts` | Yeni: `ForkSettings` tipi ve denetimi | Fork ayarları için sözleşme |
| `packages/contracts/src/ipc.ts` | `ipc-fork-settings.fork` dışa aktarımı | Tipin `@openbot/contracts/ipc` ile görünmesi |
| `packages/contracts/src/ipc-endpoints.ts` | `forkSettings` IPC grubu (`get`, `set`) ve `IPC_GROUP_PATHS` girdisi | Ayarı arayüzden okuyup yazmak |
| `src/preload/fork-settings-decoding.fork.ts` | Yeni: preload çözücüsü | Güven sınırı: ana süreçten gelen veri çözülür |
| `src/preload/index.ts` | `forkSettings` için `bridgeGroup` | `window.openbot.forkSettings` |
| `src/main/fork-settings-store.fork.ts` | Yeni: `openbot-fork-settings-v1.json` (userData) | Ayarı DB göçü olmadan saklamak |
| `src/main/ipc/fork-settings-handlers.fork.ts` | Yeni: IPC handler'ları, girdi denetimi | Ayar get/set |
| `src/main/index.ts` | Handler kaydı | IPC grubunu bağlamak |
| `src/main/application-services.ts` | Depoyu yükle, `AgentService`'e `externalGuiMcp` ver, değişince oturumları yenile | Ayarın agent'a ulaşması |
| `src/backend/agent-service.ts` | `externalGuiMcp` seçeneği, `externalGuiMcpChanged()` | Ayarı ThreadLifecycle'a geçirmek; açık oturumları yeniden yüklemek |
| `src/backend/agent/thread-lifecycle.ts` | `externalGuiMcpServers` = agent'ın kullanıcı MCP sunucuları (ayar açıksa), sağlayıcının gördüğü adla (Codex: `openbot_<ad>`, ACP: `sessionMcpServerName`) | Prompt'taki ad, araç listesindeki adla aynı olsun |
| `src/backend/agent/external-gui-mcp.fork.ts` | Yeni: sunucu süzgeci ve istisna metni | Yerleşik (`openbot-*`, `openbot`, `openbot_browser`) ve kapalı sunucular hariç |
| `src/backend/agent/developer-instructions.ts` | 4 Computer Use dalını `withExternalGuiMcp(...)` ile sarma | Ayar açıkken "başka masaüstü eklentisi kullanma" kuralına istisna |
| `src/renderer/src/features/settings/ExternalGuiMcpSetting.fork.tsx` | Yeni: anahtar satırı | Ayarlar → Computer Use |
| `src/renderer/src/features/settings/SettingsModal.tsx` | Satırı `ComputerUseSetup` altına ekleme | Ayarın görünmesi |
| `src/renderer/src/preview/mock-openbot.ts` | `forkSettings` mock'u | Önizleme ve Storybook |
| `packages/i18n/src/messages/{en,tr}/computerUse.ts`, `packages/i18n/untranslated.json` | 3 metin anahtarı; diğer diller İngilizce gösterir | Arayüz metni kuralı |
| `scripts/fork-external-gui-mcp-e2e.ts` | Yeni: E2E; rapor `.openbot-build/fork-external-gui-mcp/report.json` | Tüm sağlayıcı ve 4 dalda: boş liste prompt'u değiştirmez, açıkken istisna var; ayar dosyası kalıcı. "Kapalı = upstream" bayt eşitliği ayrıca upstream `main` çıktısıyla karşılaştırıldı (216 varyant) |
| `scripts/fork-external-gui-mcp-service-e2e.ts` | Yeni: gerçek `AgentService` + sahte Codex CLI; rapor `.openbot-build/fork-external-gui-mcp-service/report.json` | Ayar → oturum yenileme → `thread/resume` prompt'u uçtan uca |
| `.gitattributes` | `docs/fork/CHANGES.md merge=union` | Dallar bu listeye satır ekleyince birleştirme çakışmasın |
