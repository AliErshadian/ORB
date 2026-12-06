# ORB Converter — Security Audit

**Date:** 2026-12-05  
**Scope:** Electron main/preload/renderer, IPC, process spawning, path handling, dependencies.

## Summary

The application implements a solid Electron hardening baseline and avoids shell-interpolated process execution. Phase 3 cleared production **High** dependency CVEs for `sharp` and `xlsx`, and the **Moderate** `i18next` advisory. Residual risk is primarily **local untrusted-file parsers**, transitive Moderate `minimatch` under `exceljs-hardened`, and Electron/builder tooling advisories outside the shipped app dependency set.

Follow-up from the dedicated [security architecture audit](c13be60e-2267-4191-ac1d-017e29e190c1) closed the packaged-renderer-URL hole, LibreOffice output selection (already fixed earlier), archive file-count/symlink guards, IPC sender authentication, and dangerous `shell.openPath` extensions. Phase 3 details: `SECURITY_REMEDIATION_REPORT.md`.

**Overall security posture:** Suitable for **closed Windows beta** if users treat local files as the trust boundary. Not sufficient for hostile-file / multi-OS public production without signing, fuzzing, and remaining transitive/runtime upgrades.

---

## Controls verified (good)

### Electron webPreferences
- **Evidence:** `src/main/window/orbWindow.ts` sets:
  - `contextIsolation: true`
  - `nodeIntegration: false`
  - `sandbox: true`
  - `webSecurity: true`
- **Severity if missing:** Critical — **Present.**

### Navigation / window open hardening
- **Evidence:** `will-navigate` prevented; `setWindowOpenHandler` → `deny` in `orbWindow.ts` and `src/main/index.ts`.
- **Status:** Good.

### Preload surface
- **Evidence:** `src/preload/index.ts` exposes only `window.orb` API via `contextBridge`; invoke channels asserted against allowlist; push channels asserted.
- **Status:** Good — no `require` / `fs` leaked to renderer.

### IPC allowlists
- **Evidence:** `src/shared/ipc.ts` `ALLOWED_INVOKE_CHANNELS` / `ALLOWED_PUSH_CHANNELS`; main `assertAllowedChannel`; tests in `tests/unit/ipc-channels.test.ts`.
- **Status:** Good.

### Path validation for open/reveal
- **Evidence:** `validateExistingFilePath` / `validateDirectoryPath` in `src/main/ipc/handlers.ts`; conversion `validateExistingFile` / output dir checks in `conversionHandlers.ts`.
- **Status:** Good for absolute-path + existence checks. Note: any absolute existing path can still be opened if renderer is compromised (inherent IPC model).

### Process spawning
- **Evidence:**
  - FFmpeg: `spawn(binaryPath, options.args, { shell: false })` — `src/services/conversion/ffmpeg/runner.ts`
  - 7-Zip: `shell: false` — `engines/sevenZip.ts`
  - LibreOffice: `shell: false` — `engines/libreOffice.ts`
- **Status:** Good — no shell concatenation found for converters.

---

## Findings

### S-SEC-01 — High dependency: `sharp`
- **Severity:** High (pre-fix)  
- **Module:** `sharp` / image conversion  
- **Evidence:** GHSA-f88m-g3jw-g9cj, GHSA-rgj7-g3m4-5g8c, GHSA-wq5f-xc86-pv6w on `0.33.5`.  
- **Fix applied:** Upgraded to `sharp@0.35.6`; image integration suite expanded and green.  
- **Fixed?** Yes (confirmed absent from `npm audit --omit=dev`).

### S-SEC-02 — High dependency: `xlsx` (SheetJS community)
- **Severity:** High (pre-fix)  
- **Module:** document adapter CSV/XLSX  
- **Evidence:** GHSA-4r6h-8v6p-xvw6 / CVE-2023-30533; unmaintained npm line.  
- **Fix applied:** Removed `xlsx`; CSV↔XLSX via `exceljs-hardened@5.1.1` with 32 MiB / 100k row / 512 col caps.  
- **Fixed?** Yes for `xlsx` advisory (package removed). Residual Moderate `minimatch` under exceljs/archiver remains (S-SEC-01b).

### S-SEC-01b — Moderate transitive: `minimatch` via `exceljs-hardened`
- **Severity:** Medium  
- **Evidence:** `npm audit --omit=dev` — GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4 (4 Moderate).  
- **Recommended fix:** Wait for exceljs-hardened/archiver bump; do **not** `audit fix --force` (downgrades exceljs).  
- **Fixed?** No.

### S-SEC-03 — Moderate dependency: `i18next`
- **Severity:** Medium (pre-fix)  
- **Evidence:** GHSA-6jcc-5g8w-32mx / CVE-2026-63402.  
- **Fix applied:** `i18next@26.3.4`; locale parity tests pass.  
- **Fixed?** Yes.

### S-SEC-04 — Archive Zip-Slip / extraction bomb (was High)
- **Severity:** High (pre-fix) → mitigated  
- **Module:** `archiveAdapter` / `pathUtils`  
- **Evidence:** Extraction previously trusted 7-Zip output without tree validation.  
- **Fix applied:** `assertSafeExtractedTree()` rejects path escapes and enforces a 2 GiB extracted byte cap; wired after extract in `archiveAdapter.ts`; covered by `tests/unit/path-safety.test.ts`.  
- **Fixed?** Yes (code + unit tests). Still recommend corpus fuzzing with crafted archives.

### S-SEC-05 — Password-protected archives
- **Severity:** Medium  
- **Evidence:** Archive flow uses `7za x … -y` without password handling or explicit reject path for encrypted entries.  
- **Recommended fix:** Detect encrypted archives; return clear `PASSWORD_REQUIRED` / unsupported error.  
- **Fixed?** No.

### S-SEC-06 — LibreOffice converts arbitrary local paths when installed
- **Severity:** Medium (local trust model)  
- **Evidence:** `convertWithLibreOffice` passes validated absolute `sourcePath` to soffice. If IPC is abused by compromised renderer, LibreOffice may process any readable file.  
- **Mitigation present:** Source path must exist as a file via conversion validators.  
- **Recommended fix:** Optional allowlist roots (user-selected folders) for office conversions.  
- **Fixed?** No.

### S-SEC-09 — LibreOffice exit ignored + polluted outputDir selection (was Critical)
- **Severity:** Critical (pre-fix) → mitigated  
- **Module:** `src/services/conversion/engines/libreOffice.ts`  
- **Evidence (pre-fix):** `close` handler ignored non-zero exit; output chosen as lexicographically last file in the *caller* output directory (could pick unrelated files).  
- **Fix applied:** Require `code === 0`; write into isolated temp `--outdir`; select by expected basename + extension (`selectLibreOfficeOutput`); relocate into requested dir. Covered by `tests/unit/libreoffice-output.test.ts`.  
- **Fixed?** Yes (unit-tested). Live soffice E2E still depends on local LibreOffice install.

### S-SEC-10 — Image `stripMetadata` inverted (was High)
- **Severity:** High (pre-fix) → mitigated  
- **Module:** `imageAdapter.ts`  
- **Evidence (pre-fix):** `if (settings.stripMetadata) pipeline.withMetadata({})` re-attached metadata when user asked to strip. Sharp strips by default.  
- **Fix applied:** `if (!settings.stripMetadata) pipeline.withMetadata()`.  
- **Fixed?** Yes (source fix; EXIF round-trip E2E still recommended).

### S-SEC-07 — No content security policy beyond static HTML meta
- **Severity:** Low / Medium  
- **Evidence:** `src/renderer/index.html` CSP meta present (`default-src 'self'`, etc.). Main does not set `session.defaultSession.webRequest` CSP headers.  
- **Recommended fix:** Keep CSP; avoid loosening for remote content (none expected).  
- **Fixed?** N/A — acceptable for local-only UI.

### S-SEC-08 — Unsigned Windows artifacts
- **Severity:** Medium (distribution trust)  
- **Evidence:** `signAndEditExecutable: false`; packaging skipped signtool identity. SmartScreen will warn.  
- **Recommended fix:** Authenticode signing for production releases.  
- **Fixed?** No (intentional for local CI/dev packaging).

### S-SEC-11 — Packaged app honored `ELECTRON_RENDERER_URL` (was High)
- **Severity:** High (pre-fix) → mitigated  
- **Module:** `src/main/window/orbWindow.ts`, `rendererUrl.ts`  
- **Evidence (pre-fix):** Packaged builds treated any `ELECTRON_RENDERER_URL` as development and called `loadURL()` with it, granting preload IPC to remote content.  
- **Fix applied:** Packaged builds always load the bundled HTML; unpackaged builds allow only loopback `http(s)` URLs. Covered by `tests/unit/renderer-url.test.ts`.  
- **Fixed?** Yes.

### S-SEC-12 — IPC sender not authenticated (was Medium)
- **Severity:** Medium (pre-fix) → mitigated  
- **Module:** `src/main/ipc/handlers.ts`  
- **Evidence (pre-fix):** Handlers checked channel allowlists only.  
- **Fix applied:** Central `handle()` wrapper requires the ORB window `webContents.id` and a trusted `file:` / loopback URL.  
- **Fixed?** Yes (capability-scoped open/reveal paths still Medium residual).

### S-SEC-13 — `APP_OPEN_PATH` / folder validation gaps (was Medium)
- **Severity:** Medium (pre-fix) → partially mitigated  
- **Fix applied:** Reject dangerous executable/script extensions for `openPath`; require `stat().isDirectory()` for folder open. Full capability-token tracking for selected/produced paths remains open.  
- **Fixed?** Partial.

### S-SEC-14 — Archive extraction limits incomplete (was High)
- **Severity:** High (pre-fix relative to older tree) → mitigated further  
- **Evidence:** Post-extract tree walk already had 2 GiB cap; follow-up adds 50 000 file cap, symlink rejection via `lstat`, and SIGTERM→SIGKILL escalation in `sevenZip.ts` / LibreOffice.  
- **Fixed?** Partially historically; see S-SEC-15 for preflight.

### S-SEC-15 — Zip-Slip was only checked post-extract (was High)
- **Severity:** High (pre-fix) → mitigated  
- **Module:** `archiveAdapter.ts`, `archiveSafety.ts`  
- **Evidence (pre-fix):** `7za x` ran before `assertSafeExtractedTree`; members written outside the extract root via `../` would not be caught. Identified by [security architecture audit](fad45e26-2309-4faa-8427-c0ad516579a7).  
- **Fix applied:** `7z l -slt` preflight → `parseSevenZipTechnicalListing` + `assertSafeArchiveMembers` rejects traversal, absolute paths, encrypted members, and size/file bombs **before** extract; post-extract tree walk retained. Unit tests in `tests/unit/archive-safety.test.ts`.  
- **Fixed?** Yes (unit-tested). Hostile crafted-archive fuzzing against real `7za` still recommended.

### S-SEC-16 — Video codec strings from renderer (was Medium)
- **Severity:** Medium → mitigated  
- **Fix applied:** Allowlist for `-c:v` / `-c:a` overrides in `videoAdapter.ts`.  
- **Fixed?** Yes.

### S-SEC-17 — Conversion IPC broadcast to all windows (was Low)
- **Severity:** Low → mitigated  
- **Fix applied:** Prefer `getOrbWindow()` for progress/complete/error/queue pushes.  
- **Fixed?** Yes.

---

## Attack scenarios considered

| Scenario | Outcome |
|----------|---------|
| Malicious extension on PNG | Signature wins (`detectFile.ts`) |
| Compromised renderer invokes IPC | Limited to allowlisted channels + validators |
| Zip with `../` entries | Now rejected post-extract by tree walk |
| Huge archive expansion | Soft-capped at 2 GiB extracted bytes |
| Command injection via filename | Spawn argv arrays; still validate no `\0` in paths |

## Residual risk statement

Even with Electron hardening and Phase 3 dependency remediation, **ORB processes user-selected local files with native codecs and parsers**. Untrusted files remain an application-level risk (Sharp / exceljs-hardened / FFmpeg / LibreOffice). Further production hardening should include hostile-corpus fuzzing, code signing, Electron major upgrades, and clearing the residual Moderate `minimatch` transitive chain—not Electron flags alone.
