# ORB Converter — Security Remediation Report (Phase 3)

**Date:** 2026-12-05  
**Version:** `0.1.0`  
**Scope:** H1 Sharp, H2 XLSX, M3 i18next, plus document/workbook hardening  
**Method:** Dependency upgrades with compatibility testing; no npm audit overrides or warning suppression

---

## Executive summary

| Finding | Prior | Remediation | `npm audit --omit=dev` |
|---------|-------|-------------|------------------------|
| H1 `sharp` High (libvips/libheif/librsvg) | Open on `0.33.5` | Upgraded to **`sharp@0.35.6`** | **Cleared** |
| H2 `xlsx` High (prototype pollution / ReDoS) | Open; no npm fix | Removed `xlsx`; **`exceljs-hardened@5.1.1`** + size/row/col caps | **Cleared** (xlsx gone) |
| M3 `i18next` Moderate (deepExtend DoS) | Open | Upgraded to **`i18next@26.3.4`** | **Cleared** |

**Production audit residual:** 4 **Moderate** issues via transitive `exceljs-hardened → archiver → readdir-glob → minimatch` (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4). No High/Critical in production dependencies.

**Validation:** `npm test` 86 pass · `npm run typecheck` pass · `npm run build` pass.

---

## H1 — Sharp

| Field | Detail |
|-------|--------|
| **Package / affected** | `sharp@0.33.5` |
| **Advisories** | [GHSA-f88m-g3jw-g9cj](https://github.com/advisories/GHSA-f88m-g3jw-g9cj) (libvips; patched ≥0.35.0); [GHSA-rgj7-g3m4-5g8c](https://github.com/advisories/GHSA-rgj7-g3m4-5g8c) (libheif; patched ≥0.35.4); [GHSA-wq5f-xc86-pv6w](https://github.com/advisories/GHSA-wq5f-xc86-pv6w) (librsvg; patched ≥0.35.5) |
| **Severity** | High |
| **Chosen remediation** | Upgrade to `sharp@0.35.6` (bundles patched native libs) |
| **Version installed** | `0.35.6` |
| **Why earlier 0.35.6 attempts failed** | On Windows, Electron held Sharp/libvips DLLs (`EPERM` / corrupt partial natives) during live-reload installs; combined with strict PNG fixtures this surfaced as `vipspng: libpng read error`. Clean reinstall with Electron closed + regenerated fixtures resolved decode failures. |
| **Tests performed** | PNG→WebP; PNG→JPEG; JPEG→PNG; transparency preservation; SVG rasterization; large image; metadata strip/read (`tests/integration/image-conversion.test.ts`) |
| **Remaining risk** | Untrusted image corpus can still DoS/crash native parsers; AVIF/HEIF/SVG remain high-value attack surface. Consider optional `sharp.block` for unused loaders in future hardening. |

---

## H2 — XLSX / Spreadsheet

| Field | Detail |
|-------|--------|
| **Package / affected** | npm `xlsx` (SheetJS CE; last registry line unmaintained for security) |
| **Advisories** | [GHSA-4r6h-8v6p-xvw6](https://github.com/advisories/GHSA-4r6h-8v6p-xvw6) / CVE-2023-30533 (prototype pollution); npm audit also reported ReDoS-class issues on the unmaintained line |
| **Severity** | High |
| **Chosen remediation** | **Replace** with `exceljs-hardened@5.1.1` for CSV↔XLSX; add hard caps before parse |
| **Version installed** | `exceljs-hardened@5.1.1` (`xlsx` removed from dependencies) |
| **Code** | `src/services/conversion/engines/documentNative.ts` — `xlsxToCsv` / `csvToXlsx` async via ExcelJS |
| **Limits** | `WORKBOOK_MAX_BYTES = 32 MiB`; `WORKBOOK_MAX_ROWS = 100_000`; `WORKBOOK_MAX_COLS = 512`; DOCX extract also size-capped |
| **Tests performed** | Document integration CSV↔XLSX; `tests/unit/workbook-limits.test.ts` (oversized reject + round-trip) |
| **Remaining risk** | Transitive **Moderate** `minimatch` under exceljs/archiver (production). exceljs-hardened is not a formal security-proof parser; malformed OOXML can still stress memory/CPU within caps. Do not use `npm audit fix --force` to pin older exceljs (breaks remediation). |

---

## M3 — i18next

| Field | Detail |
|-------|--------|
| **Package / affected** | `i18next` ≤ `26.3.3` |
| **Advisory** | [GHSA-6jcc-5g8w-32mx](https://github.com/advisories/GHSA-6jcc-5g8w-32mx) / CVE-2026-63402 (`deepExtend` / `addResourceBundle` DoS) |
| **Severity** | Moderate |
| **Chosen remediation** | Upgrade to patched `26.3.4` |
| **Version installed** | `i18next@26.3.4` |
| **Tests performed** | `tests/unit/locale-parity.test.ts` (EN/FA key parity); RTL layout code paths unchanged (`dir`/locale settings) |
| **Remaining risk** | ORB loads bundled locales only (not untrusted `addResourceBundle`); residual exploitability was already low. |

---

## Additional hardening (Phase 3)

| Area | Change / status |
|------|-----------------|
| Untrusted workbook parsing | exceljs-hardened + byte/row/col caps |
| File size limits | Spreadsheet/DOCX pre-read size check |
| Archive extraction | Prior Zip-Slip preflight (`7z l -slt`) + extract tree caps retained |
| Path traversal | Existing path validators retained; not weakened |
| Child-process lifecycle | Prior quit `cancelAll` + FFmpeg SIGKILL retained |
| Temp cleanup | Existing temp dirs; oversized workbook test cleans temp |
| Renderer/main boundary | Electron `contextIsolation` / sandbox / IPC allowlists unchanged |
| Image dimensions | Integration coverage for large images; resize still user-driven |

Electron security settings were **not** relaxed.

---

## Validation gates (executed)

```text
npm audit                 # 33 total (mostly electron/electron-builder/vitest/tar — dev/tooling)
npm audit --omit=dev      # 4 moderate (minimatch chain via exceljs-hardened); 0 high/critical
npm run typecheck         # pass
npm test                  # 86 pass / 18 files
npm run build             # pass
```

Image + document + media + archive conversion integration suites included.

---

## GO / NO-GO

| Audience | Decision | Rationale |
|----------|----------|-----------|
| Internal dogfood (Windows) | **GO** | Core converters green; High prod CVEs cleared |
| Closed Windows beta (unsigned) | **GO** | Accept residual Moderate minimatch transitive + unsigned SmartScreen friction; treat local files as trust boundary |
| Public production (Windows signed) | **CONDITIONAL NO-GO** | Need code signing, packaged installer smoke, residual Moderate triage (or exceljs/archiver upstream bump), hostile-file fuzzing |
| Public multi-OS production | **NO-GO** | macOS/Linux runtime + natives unverified; Electron/electron-builder High/Critical remain in tooling/runtime upgrade track |

**Bottom line:** Phase 3 clears the **High** production dependency blockers (Sharp, XLSX) and the **Moderate** i18next advisory with feature parity. Closed Windows beta is **GO**. Broad public production remains **NO-GO** until signing, platform CI, and remaining transitive/runtime advisories are addressed.
