# ORB Converter — Production Readiness Audit Report

**Audit date:** 2026-12-05  
**Host:** Windows 10/11 `10.0.26100` (x64)  
**Version under audit:** `0.1.0`  
**Method:** Source inspection + automated gates. README claims were not trusted without code/command evidence.  
**Phase 3 update:** Security & dependency remediation applied; see `SECURITY_REMEDIATION_REPORT.md` and `DEPENDENCY_UPGRADE_LOG.md`.

## Overall status

**Verdict: Ready for closed Windows beta — not ready for multi-platform / signed public production.**

| Gate | Result | Evidence |
|------|--------|----------|
| TypeScript | **Pass** | `npm run typecheck` exit 0 |
| Unit + integration tests | **Pass** | `npm test` — **86** passed / 18 files |
| Production build | **Pass** | `npm run build` exit 0 |
| `npm audit --omit=dev` | **Pass (no High/Critical)** | 4 Moderate via `exceljs-hardened` → `minimatch` |
| Windows packaged installers | **Not re-built this pass** | `release/` absent on host; packaging config present |
| macOS / Linux packages | **Not verified** | Config only; no native OS build here |
| Manual UI / multi-monitor / tray | **Not re-run** | Requires interactive OS testing |

No unfinished `TODO`/`FIXME`/`mock` conversion paths were found in `src/` (UI `placeholder=` attributes only).

---

## Completed features (evidence-backed)

| Area | Status | Evidence |
|------|--------|----------|
| Electron floating orb (frameless, transparent, always-on-top) | Implemented | `orbWindow.ts` |
| Secure preload bridge | Implemented | `contextIsolation`, `nodeIntegration: false`, `sandbox: true` |
| IPC allowlists + sender auth | Implemented | `ipc.ts`, `assertTrustedSender` in handlers |
| Signature-first file detection | Implemented + unit tests | `signatures.test.ts` |
| Recommendation graph | Implemented + unit tests | `recommendation.test.ts` |
| Image conversion (Sharp) | **Real** integration tests | PNG↔WebP/JPEG, SVG, transparency, large, metadata |
| Audio/video (FFmpeg) | **Real** integration tests | WAV→MP3 header; MP4→WebM |
| Documents (native subset) | **Real** integration tests | TXT↔PDF, DOCX→TXT, CSV↔XLSX (exceljs-hardened) |
| Archives (7-Zip) | **Real** integration tests | ZIP→7Z |
| Batch queue pause/resume/cancel/retry | Implemented; pause = between jobs | `job-queue.test.ts` |
| History + recent files (sql.js) | Implemented | `historyStore.ts` |
| Settings EN/FA + RTL | Implemented + locale parity test | `locale-parity.test.ts` |
| Smart Quick Actions | Implemented + unit tests | `quick-actions.test.ts` |
| Packaged renderer URL lockdown | Implemented | `rendererUrl.ts` + tests |
| Zip-Slip / extract size+file caps | Implemented | `path-safety.test.ts` + archive preflight |
| LibreOffice exit/output selection | Hardened + unit tests | Live soffice E2E **not** run here |
| Quit-time converter cleanup | Fixed | `cancelAll` + `cancelBatch` on `before-quit` |
| FFmpeg timeout SIGKILL escalation | Fixed | `ffmpeg/runner.ts` |
| Workbook size/row/col caps | Fixed (Phase 3) | `documentNative.ts` + `workbook-limits.test.ts` |

---

## Incomplete / unverified features

| Area | Gap |
|------|-----|
| LibreOffice office conversions | Code path exists; requires installed `soffice`; no live E2E on this host |
| Full conversion matrix (all format pairs) | Only a subset has integration tests |
| Password-protected archives / PDFs | Not implemented / not proven |
| Mid-conversion pause | Pause does **not** abort the active engine job |
| Auto-resume after crash | Interrupted `running` jobs marked failed; no resume |
| macOS DMG / Linux AppImage+deb runtime | Packaging config only |
| Code signing / notarization | Disabled on Windows (`signAndEditExecutable: false`) |
| Large-file / memory stress | Partial (image large + workbook size reject); not full stress |
| Accessibility (full keyboard/a11y audit) | Partial (`aria-*` on Quick Actions); incomplete |

---

## Issue register

### Critical

_None open after this pass._

### High

| ID | Topic | Evidence | Status |
|----|-------|----------|--------|
| H1 | `sharp` libvips/libheif/librsvg CVEs | Was `0.33.5` | **Fixed (Phase 3)** — `sharp@0.35.6`; image integration green |
| H2 | `xlsx` prototype pollution / ReDoS | npm `xlsx` unmaintained | **Fixed (Phase 3)** — replaced with `exceljs-hardened@5.1.1` + limits |
| H3 | Pause does not stop active conversion | `jobQueue.pause()` only marks queued jobs | **Open (by design, labeled in UI)** — product honesty OK for beta |
| H4 | Orphaned child processes on app quit | Pre-fix: `before-quit` did not abort converters | **Fixed** — `jobQueue.cancelBatch()` + `conversionManager.cancelAll()` |
| H5 | FFmpeg timeout only SIGTERM | Pre-fix: timeout lacked SIGKILL escalation | **Fixed** — matches abort path (2s escalation) |
| H6 | macOS/Linux runtime unverified | No artifacts on this host | **Open** — needs OS CI |
| H7 | Zip-Slip only checked after `7za x` | Prior security audit | **Fixed** — `7z l -slt` preflight + member validation |

### Medium

| ID | Topic | Status |
|----|-------|--------|
| M1 | Ambient `shell.openPath` capability (mitigated: dangerous extensions blocked) | Partial |
| M2 | Path capability tokens for selected/produced files only | Open |
| M3 | `i18next` Moderate DoS advisory | **Fixed (Phase 3)** — `i18next@26.3.4` |
| M3b | Transitive `minimatch` Moderate via exceljs-hardened/archiver | **Open** — 4 Moderate remain in prod audit |
| M4 | Disk-full (`ENOSPC`) not first-class | Open |
| M5 | Unsigned Windows builds / SmartScreen | Open for production |
| M6 | Renderer imports from `src/services` (boundary blur) | Open |
| M7 | Password archives unsupported | Open |

### Low

| ID | Topic | Status |
|----|-------|--------|
| L1 | Duplicate path helpers in `imageAdapter` vs `pathUtils` | Open |
| L2 | Push allowlist includes unused window show/hide | Open |
| L3 | Build warns about dual static/dynamic `ffmpeg/probe` import | Cosmetic |

---

## Security findings (summary)

**Baseline (verified in source):**
- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`
- Navigation / window-open denied
- Preload exposes typed `window.orb` only
- Invoke allowlist + ORB-window sender + trusted URL checks
- Converter spawn uses argv arrays with `shell: false`
- Packaged builds ignore `ELECTRON_RENDERER_URL`
- Archive extract tree validated (escape, byte cap, file count, symlink)
- Spreadsheet/DOCX size caps; workbook row/col caps

**Residual risk:** Local file parsers (Sharp/ExcelJS/FFmpeg/LibreOffice) remain the trust boundary. Production High CVEs for Sharp/XLSX are cleared; 4 Moderate transitive `minimatch` findings remain. Dev/tooling Electron/builder/vitest advisories are separate upgrade tracks.

---

## Performance findings

| Finding | Severity | Notes |
|---------|----------|-------|
| Sequential batch queue | Intentional | Avoids unbounded parallel encode memory |
| Document adapters load whole files in main | Medium | Mitigated by 32 MiB workbook/DOCX cap |
| No free-space preflight | Medium | Disk-full → generic failure |
| Resource profile caps FFmpeg threads | Low/positive | `eco` / `balanced` / `performance` |
| Quit now aborts active jobs | High fix | Reduces orphaned ffmpeg/7z processes |

---

## Platform-specific problems

| Platform | Packaging config | Built/tested here | Issues |
|----------|------------------|-------------------|--------|
| Windows x64 | NSIS + portable | Config yes; installers not rebuilt this pass | Unsigned; SmartScreen expected |
| macOS Intel/ARM | DMG | No | Must build on macOS; Sharp/canvas/ffmpeg arch natives |
| Linux | AppImage + deb | No | Wayland transparency / always-on-top compositor limits; `ORB_DISABLE_GPU=1` |

---

## Fixes applied

1. **H4** — `conversionManager.cancelAll()` + `cancelBatch`/`cancelAll` from `before-quit`.
2. **H5** — FFmpeg timeout path escalates SIGTERM → SIGKILL after 2s.
3. **H1 (Phase 3)** — `sharp@0.35.6` retained after clean native reinstall + expanded image tests.
4. **H2 (Phase 3)** — Removed `xlsx`; `exceljs-hardened@5.1.1` + workbook limits.
5. **M3 (Phase 3)** — `i18next@26.3.4`.

---

## Release recommendation

| Audience | Decision |
|----------|----------|
| Internal dogfood (Windows) | **GO** |
| Closed beta (Windows, unsigned) | **GO** |
| Public production (Windows signed) | **CONDITIONAL NO-GO** — signing + residual Moderate triage + packaged smoke |
| Public production (all OS) | **NO-GO** |

---

## Commands executed

```text
npm run typecheck          # pass
npm test                   # 86 pass
npm run build              # pass
npm audit --omit=dev       # 4 moderate (minimatch/exceljs); 0 high/critical
npm audit                  # 33 total incl. electron/builder/vitest (dev/runtime tooling)
```
