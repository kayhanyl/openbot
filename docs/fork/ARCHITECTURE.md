# OpenBot fork: mimari özeti

Upstream: `nightly-labs/openbot`, temel commit `ba14727b52` (2026-12-14). Ayrıntılı upstream belgeleri:
`docs/architecture/` (özellikle `structure.md`, `agents.md`, `providers.md`, `integrations.md`,
`computer-use.md`). Lisans: PolyForm Noncommercial 1.0.0 (ticari kullanım yok).

## Ana parçalar

| Parça | Yer | Not |
| --- | --- | --- |
| Electron ana süreç | `src/main/start.ts` → `src/main/index.ts` | Bütün bağlantılar `src/main/application-services.ts` içinde (`new AgentService` ~2619) |
| Preload | `src/preload/index.ts` | `window.openbot` köprüsü, `bridgeGroup(IPC_ENDPOINTS.x, decoders)`; çözücüler `*-decoding.ts` |
| Arayüz (SolidJS 2) | `src/renderer/src/index.tsx`, `App.tsx` | Ortak bileşenler `packages/ui` (`@openbot/ui`) |
| IPC sözleşmesi | `packages/contracts/src/ipc-endpoints.ts` | Handler'lar `src/main/ipc/*-handlers.ts`, kayıt `registerIpcGroups` |
| "Backend" | `src/backend` | Ayrı süreç değil: ana süreçte çalışan kütüphane. `openbot.db` (`node:sqlite`) userData'da |
| Agent çalıştırıcı | `src/backend/agent-service.ts`, `agent/thread-lifecycle.ts`, `agent/turn-lifecycle.ts` | Ortak arayüz `src/backend/agent-client.ts` |
| Yerel sunucu / Team API | `src/main/team-api-server.ts`, `src/main/team-api/route-*.ts` | Sadece loopback; uzaktan bağlantı WebRTC/Signal ile |
| Hesap servisi | `apps/auth-api` (Cloudflare Worker), Signal `remote/api` | Fork'ta dokunma |

Bağımlılık yönü: `renderer -> contracts <- preload <- main -> backend` (biome `noRestrictedImports` zorlar).

### Sağlayıcılar

Kayıt: `BUILT_IN_PROVIDER_DRIVERS`, `src/backend/provider-drivers.ts`. ID listesi:
`packages/contracts/src/agent-providers.ts`.

- Claude: `src/backend/claude-client.ts` (Claude Agent SDK; prompt `systemPrompt.append` ile gider)
- Codex: `src/backend/app-server-client.ts` (stdio JSONL app-server)
- Grok: `src/backend/grok-client.ts` (`AcpAgentClient` üstüne)
- Gemini: sağlayıcı ID `antigravity`, `acp-client.ts` + `acp-flavor-antigravity.ts`
- Pi ve anahtar tabanlılar (inception, deepseek, openrouter): `src/backend/pi-client.ts`
- Diğerleri (opencode, cursor, cline, kimi, copilot, mistral, ...): `src/backend/acp-client.ts` + `acp-flavor*.ts`

## Sistem promptu ve agent kuralları

- Oluşturucu: `developerInstructionParts()` — `src/backend/agent/developer-instructions.ts`.
  Seçenekler: `DeveloperInstructionOptions` (aynı dosya).
- Computer Use kuralları aynı dosyada, 4 dal:
  `computerUseNotReadyRule` (hazır değil), "Use computer_use for every GUI task ... never another
  desktop-control plugin" (açık), "only your own chat uses Computer Use" (yan sohbet),
  "The user turned Computer Use off" (kapalı).
- Kişilik ve ortak kurallar: `src/backend/agent/openbot-personality.ts`.
- Tek çağıran: `ThreadLifecycle.#instructions()` — `src/backend/agent/thread-lifecycle.ts`.
  Seçenekleri burada doldurur (ör. `computerUseNotReady`, `computerUseInOwnChat`, agent'ın MCP listesi).
  Uygulama ayarları buraya `AgentService` kurucu seçenekleriyle gelir (ör. `skillRevision`).

## Yerleşik araçlar

- `openbot.*`: şemalar `src/backend/openbot-tools.ts`, yönlendirici `src/backend/agent/openbot-tool-router.ts`,
  katalog `src/backend/agent/tool-catalog.ts`.
- `openbot_browser.*`: `src/backend/browser-tools.ts`, `browser-tool-actions.ts`.
- `computer_use` (cua-driver): DB kaydı yok. `src/main/cua-driver-runtime.ts` her agent için stdio
  config üretir; `application-services.ts` içinde `computerUseMcpServer` ile verilir.
  `agentMcpServers()` (`src/backend/mcp-provider-shapes.ts`) Computer Use kapalı agent'tan çıkarır.
- Sağlayıcıya veriliş: Codex `dynamicTools`; Claude süreç içi SDK MCP sunucuları; ACP/Pi/Muse
  `LocalMcpBridge` (`src/backend/local-mcp-bridge.ts`).

## MCP sunucuları (kullanıcının eklediği)

- Arayüz: Marketplace → Apps (`src/renderer/src/features/settings/MarketplaceModal.tsx`,
  `src/renderer/src/features/servers/McpServerForm.tsx`). Agent'lar `save_mcp_server` ile de ekler.
- IPC: `IPC_ENDPOINTS.mcpServers` (`servers:mcp:*`), handler `src/main/ipc/mcp-server-handlers.ts`.
- Saklama: `openbot.db` tablosu `projection_mcp_servers`; agent erişimi `openbot-mcp-access-v1.json`;
  OAuth anahtarları `safeStorage`.
- Sağlayıcılara: ortak süzgeç `usableMcpServers`; Claude `claudeMcpServers()` + `--mcp-config` dosyası
  (`strictMcpConfig`), Codex `codexMcpServers()` thread config, ACP `acpMcpServers()`, Pi `pi-mcp.ts`.
- Ayrılmış adlar: `openbot`, `openbot_browser`. Yerleşik ID'ler `openbot-` ile başlar
  (`openbot-computer-use`, `openbot-github`).

## Ayarlar

- Ekran: `src/renderer/src/features/settings/SettingsModal.tsx`, sekmeler `settings-tabs.ts`.
  Computer Use sekmesi `<ComputerUseSetup variant="settings" />` gösterir.
- Tek bir ayar tablosu yok. Uygulama ayarları userData'da sürümlü küçük JSON dosyaları:
  `src/main/preference-file.ts` + `src/main/*-preference-store.ts`
  (örnek model: `skill-learning-preference-store.ts`).
- Agent ayarları: `AgentSummary` (`packages/contracts/src/ipc-agents.ts`), `projection_agents.agent_json`.
  Değiştirmek göç (migration) ister: fork'ta kaçın, göçler geri alınamaz.

## Otomatik güncelleme

- `src/main/update-service.ts` (electron-updater), bağlantı `application-services.ts` (~5122 `updatesEnabled`).
- Sadece paketlenmiş uygulamada açık (`app.isPackaged`) ve `app-update.yml` varsa. `bun run dev` güncelleme yapmaz.
- Kaynak: `electron-builder.yml` → `publish: github nightly-labs/openbot`.
- Ayar dosyası `openbot-update-preference-v1.json` (Settings → Updates): otomatik indirme/kurma; denetimi kapatan ayar yok.
- Ayrıca: `src/main/required-update.ts` (asgari sürüm, hesap API'si) ve
  `src/main/provider-runtime-releases.ts` (upstream blocklist URL'si).

## Komutlar

Node 24+ ve **tam olarak Bun 1.4.2** (`bun run dev` başka sürümü reddeder). Bu Mac'te Homebrew bun 1.4.3;
1.4.2 ayrı klasörde: `~/.local/bun-1.4.2/bun-darwin-aarch64/bun`. Her komuttan önce:

```bash
export PATH=$HOME/.local/bun-1.4.2/bun-darwin-aarch64:/opt/homebrew/bin:$PATH
```

Geliştirme modu bu Mac'te (port 3100'ü başka proje tutabilir; KIOXIA'da Auth API ilk açılışı ~60 sn):

```bash
OPENBOT_API_PORT=3110 OPENBOT_DEV_READY_TIMEOUT_MS=180000 bun run dev
```

`OPENBOT_DEV_READY_TIMEOUT_MS` fork değişikliği (`feature/dev-ready-timeout`). `bun run dev:stop` süreci
doğrulayamazsa supervisor PID'ine SIGTERM gönder (`bun run dev:status` gösterir).

| İş | Komut |
| --- | --- |
| Kurulum | `bun install --frozen-lockfile` |
| Geliştirme | `bun run dev` (durdur: `bun run dev:stop`, durum: `bun run dev:status`) |
| Uygulamayı sürmek | `bun run dev:automation` (`snapshot`, `screenshot`; tıklama `--allow-mutations`) |
| Tek test | `bun run test:desktop -- <dosya>`, `bun run test:related -- <kaynak>` |
| Değişen testler | `bun run test:changed` (`origin/main`'e göre) |
| Tip kontrolü | `bun run typecheck:node`, `bun run typecheck:renderer` |
| Lint | `bunx biome check --write <dosyalar>` (tümü: `bun run lint`) |
| Paket (imzasız, macOS) | `bun run package` |

Pre-commit kancası (`.githooks/pre-commit`) staged dosyalarda biome, UI kontrolü ve tip kontrolü çalıştırır.

## İlk kurulum sonucu (2026-12-14)

`bun run lint`: 0 hata, 237 uyarı. `typecheck:node` ve `typecheck:renderer`: geçti.
`bun run test:desktop`: 125 dosya, 2728 test, hepsi geçti. Önceden bozuk test yok.
