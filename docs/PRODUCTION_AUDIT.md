# ORB Converter — Production Readiness Audit

**Audit date:** 2026-12-05  
**Auditor role:** Senior software architect / Electron security / QA / release engineering  
**Method:** Source inspection + automated verification (`npm run typecheck`, `npm test`, `npm run build`) + packaged Windows artifact inspection under `release/`.  
**Scope rule:** README claims were not trusted; only code and command output count as evidence.

## Executive verdict

**Recommendation: Ready for beta (Windows-first), not production-wide.**

| Gate | Result | Evidence |
|------|--------|----------|
| TypeScript | Pass | `npm run typecheck` exit 0 |
| Automated tests | Pass | `npm test` — **64** tests / 15 files |
| Production build | Pass | `npm run build` exit 0 (prior audit pass; not re-dist'd this follow-up) |
| Windows packaging | Pass (unsigned) | `release/ORB Converter-Setup-0.1.0-win-x64.exe`, `…-Portable-…`, `win-unpacked/` |
| macOS packaging | Not verified on host | No DMG built on this Windows machine |
| Linux packaging | Not verified on host | No AppImage/deb built here |
| Dependency audit | Fail (High) | `npm audit --omit=dev` → sharp High, xlsx High, i18next Moderate |
| Real OS matrix | Incomplete | Only Windows packaging artifacts inspected |

## What is genuinely working (verified)

- Electron security baseline present: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true` in `src/main/window/orbWindow.ts`.
- IPC invoke/push allowlists exist and are tested (`src/shared/ipc.ts`, `tests/unit/ipc-channels.test.ts`).
- Conversion process spawn uses `shell: false` (`ffmpeg/runner.ts`, `sevenZip.ts`, `libreOffice.ts`).
- Detection prefers signatures over extensions (`src/services/detection/detectFile.ts`) with unit coverage (`tests/unit/signatures.test.ts`).
- Real conversion integration tests exist for image / audio / video / document-archive subsets.
- Windows unpacked build contains `sql-wasm.wasm`, `app.asar.unpacked` natives including `ffmpeg-static`, `ffprobe-static`, `7zip-bin`, `sharp`, `@napi-rs/canvas`.

## Architecture findings

### A1 — Renderer imports service modules that also run in main
- **Severity:** Medium  
- **Module:** `src/renderer` ↔ `src/services`  
- **Evidence:** Renderer recommendation/detection types and engines are imported into UI; main also runs conversion services. Dynamic+static import warning for `ffmpeg/probe.ts` during build.  
- **Risk:** Bundle boundary blur; accidental Node API leakage if a service gains Node-only code used by renderer.  
- **Fix:** Keep Node-only adapters main-only; renderer should call IPC for heavy work (already true for conversion). Split pure recommendation graph into `shared/`.  
- **Fixed?** No (not Critical).

### A2 — Job queue pause is between-jobs, not mid-engine
- **Severity:** High (product honesty / correctness)  
- **Module:** `src/services/queue/jobQueue.ts`  
- **Evidence:** `pause()` sets `paused=true` and marks queued jobs paused; running job is not cancelled. Test asserts `conversionManager.cancel` is **not** called on pause.  
- **Reproduction:** Start batch → Pause while first job running → first job continues to completion.  
- **Fix:** UI says “Pause queue” / “Resume queue”. Longer-term: optionally abort active job on pause if product requires it.  
- **Fixed?** Partially — labeling + automated assertion of semantics. Mid-conversion pause still not implemented.

### A3 — Crash recovery for in-flight jobs across app restart
- **Severity:** High (pre-fix) → mitigated  
- **Module:** `historyStore.markInterruptedJobsFailed` + `src/main/index.ts`  
- **Evidence:** On startup after `initDatabase()`, rows with `status = 'running'` are marked `failed` with message `Interrupted by application restart`.  
- **Fixed?** Yes (mark-failed policy). Automatic resume of interrupted work is intentionally **not** implemented.

### A4 — Disk-full / quota errors not handled as first-class outcomes
- **Severity:** Medium  
- **Module:** conversion adapters / queue  
- **Evidence:** Failures surface as generic conversion errors; no dedicated `ENOSPC` mapping or preflight free-space check.  
- **Fixed?** No.

## Critical / High issue register

| ID | Severity | Topic | Status |
|----|----------|-------|--------|
| LO1 | Critical | LibreOffice ignored exit code + lexicographic last-file pick | **Fixed** — require exit 0, isolated outdir, basename/ext selection; `tests/unit/libreoffice-output.test.ts` |
| IMG1 | High | `stripMetadata` inverted (called `withMetadata` when stripping) | **Fixed** — preserve only when `!stripMetadata` |
| Q3 | High | `enqueueBatch` cleared map while prior batch running | **Fixed** — throws `BATCH_BUSY`; IPC returns fail; unit test |
| Q4 | High | Retry history used job.id PK → INSERT collision | **Fixed** — history rows use `randomUUID()` |
| DOC1 | High | Multi-page settle `rmSync` overwrote siblings | **Fixed** — `uniqueOutputPath` for page siblings; unit test |
| Q2 | High | Restart during processing left stale `running` rows | **Fixed** — `markInterruptedJobsFailed()` on startup |
| S1 | High | `sharp` advisory (libvips/libheif/librsvg) | Open — needs careful upgrade + retest |
| S2 | High | `xlsx` prototype pollution / ReDoS — **no fix available** | Open — isolate / replace SheetJS usage |
| Q1 | High | Pause does not stop active conversion | Mitigated in UX copy + test; behavior unchanged |
| P1 | High | macOS/Linux packages & runtime not verified on this host | Open — needs native OS CI |
| C1 | High | Archive Zip-Slip / bomb limits previously absent | **Fixed** — `assertSafeExtractedTree` + tests |
| U1 | Medium | Accessibility / keyboard nav incomplete | Open |
| U2 | Medium | Settings close/size races previously observed in manual QA | Mitigated in prior session; needs regression manual pass |
| SEC-URL | High | Packaged `ELECTRON_RENDERER_URL` → arbitrary `loadURL` | **Fixed** — packaged ignores env; loopback-only in dev |
| SEC-IPC | Medium | IPC handlers lacked sender authentication | **Fixed** — ORB window + URL guard on all invokes |
| SEC-OPEN | Medium | `shell.openPath` ambient capability | **Partial** — block dangerous extensions; dir must be directory |

## Conversion verification status (automated only)

| Area | Automated evidence | Not proven here |
|------|--------------------|-----------------|
| Images (Sharp) | PNG→WebP/JPEG signature checks; metadata strip logic corrected in source | Huge images, all codecs, Unicode names, EXIF round-trip E2E |
| Audio (FFmpeg) | WAV→MP3 frame header | Long files, all bitrates, cancel mid-encode stress |
| Video (FFmpeg) | short MP4→WebM | Large files, hardware codecs, packaged progress |
| Documents | TXT→PDF, PDF→TXT, DOCX→TXT, CSV↔XLSX; LO output picker unit-tested | Live LibreOffice soffice conversions when installed |
| Archives | ZIP→7Z | Password archives, malicious traversal (unit tree check only), Unicode paths E2E |

## Release recommendation rationale

Ship as **closed beta on Windows** because:

1. Security baseline is real and coded.  
2. Core converters have **real** integration tests (not mocks).  
3. Windows installer/portable artifacts exist and contain required binaries.  
4. Critical LibreOffice selection bug and High queue/history/multipage/metadata defects found in audit follow-up are **fixed and retested** (`61` automated tests green).

Do **not** declare general production readiness because:

1. Dependency High CVEs remain (`sharp`, `xlsx`).  
2. macOS/Linux packaging and Wayland/X11 behavior are unverified on this machine.  
3. Mid-conversion pause is still between-jobs only.  
4. Manual UI/UX multi-monitor / a11y / RTL matrix not exhaustively re-run in this audit pass.  
5. Live LibreOffice end-to-end conversions were not executed on this host (selection logic unit-tested only).

## Commands re-run during audit / follow-up

```text
npm run typecheck   # exit 0
npm test            # 64 passed / 15 files
npm audit --omit=dev  # 2 high (sharp, xlsx), 1 moderate (i18next)
# prior: npm run build + inspected release/win-unpacked resources + Setup/Portable EXEs
```
