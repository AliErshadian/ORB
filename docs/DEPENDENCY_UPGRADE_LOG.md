# ORB Converter — Dependency Upgrade Log (Phase 3)

**Date:** 2026-12-05  
**Policy:** No silent overrides; no audit suppression; upgrade only after conversion tests pass.

---

## Summary of direct dependency changes

| Package | From | To | Action | Reason |
|---------|------|-----|--------|--------|
| `sharp` | `0.33.5` | `0.35.6` | Upgrade | Patch libvips / libheif / librsvg High advisories |
| `xlsx` | (present) | — | **Removed** | Unmaintained npm line; High prototype pollution / ReDoS |
| `exceljs-hardened` | — | `5.0.0` (pinned) | **Added** | Maintained XLSX/CSV path; `5.1.1` breaks Electron via ESM `archiver@8` |
| `uuid` (direct) | `^11` | — | **Removed** | Unused (app uses `crypto.randomUUID`); avoided ESM uuid hoist |
| `i18next` | (pre-26.3.4) | `26.3.4` | Upgrade | Patch GHSA-6jcc-5g8w-32mx Moderate DoS |

`package.json` after Phase 3 (relevant excerpt):

- `"sharp": "^0.35.6"`
- `"exceljs-hardened": "5.0.0"` (exact pin)
- `"i18next": "^26.3.4"`
- no `xlsx` / no direct `uuid` entry

Installed resolutions (`npm ls`): `sharp@0.35.6`, `exceljs-hardened@5.0.0` (+ nested `archiver@5.3.2`, `uuid@8.3.2`), `i18next@26.3.4`.

---

## Sharp investigation notes

1. **Advisories on 0.33.5:** GHSA-f88m-g3jw-g9cj (&lt;0.35.0), GHSA-rgj7-g3m4-5g8c (&lt;0.35.4), GHSA-wq5f-xc86-pv6w (&lt;0.35.5). Target floor: **≥0.35.5**; chose **0.35.6**.
2. **Native stack:** Prebuilt binaries ship updated libvips / libheif / librsvg — no separate global lib install required on Windows CI host.
3. **Earlier breakage:** Partial/corrupt node_modules while Electron locked Sharp DLLs caused PNG decode errors; not an inherent 0.35.6 API regression once natives reinstalled cleanly.
4. **Compatibility gate:** All image integration tests green before retaining the upgrade in production deps.

### Image tests (gate)

- PNG → WebP  
- PNG → JPEG  
- JPEG → PNG  
- Transparency preservation  
- SVG rasterization  
- Large image processing  
- Metadata handling  

---

## XLSX / ExcelJS investigation notes

1. **npm `xlsx`:** No patched version on the public registry for the audited High findings; CDN SheetJS was considered but not preferred vs a maintained npm alternative with clearer audit trail.
2. **Alternatives evaluated:** SheetJS CDN tarball; ExcelJS / exceljs-hardened. Chose **exceljs-hardened** for active maintenance + npm audit visibility.
3. **Electron portable crash (2026-12-06):** `5.0.1+` uses ESM `archiver@8`; Electron 33 `require()` → `ERR_REQUIRE_ESM` from `workbook-writer.js`. **Pinned `5.0.0`** (CJS archiver/uuid). Node 24 CI/tests did not catch this.
4. **Parity:** CSV→XLSX and XLSX→CSV preserved via `documentNative.ts` / `documentAdapter.ts`.
5. **Safety limits:** 32 MiB file, 100k rows, 512 cols; reject before full parse where possible.
6. **Did not** use `npm overrides` to fake a fixed `xlsx`.
7. **Did not** run `npm audit fix --force`.

### Spreadsheet tests (gate)

- Document integration CSV↔XLSX  
- Oversized file rejection  
- Small round-trip integrity  

---

## i18next investigation notes

1. **Advisory:** GHSA-6jcc-5g8w-32mx / CVE-2026-63402; patched in **26.3.4**.
2. **App usage:** Static EN/FA resource bundles; no untrusted `addResourceBundle(..., deep, overwrite)`.
3. **Gate:** Locale key parity tests pass; RTL/locale wiring unchanged.

---

## Audit snapshots (post-change)

### `npm audit --omit=dev`

```text
4 moderate severity vulnerabilities
minimatch (via exceljs-hardened → archiver → readdir-glob)
GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4
0 high / 0 critical
```

### `npm audit` (includes dev)

```text
33 vulnerabilities (17 moderate, 13 high, 3 critical)
Primary clusters: electron, electron-builder/tar/extract-zip, vitest/tinypool, esbuild/vite
```

Dev/tooling High/Critical are **out of Phase 3 scope** (runtime Electron major bump + builder/vitest upgrades are separate tracks). They are **not** claimed fixed.

---

## Breaking / behavioral changes

| Change | Impact |
|--------|--------|
| Async spreadsheet APIs | `xlsxToCsv` / `csvToXlsx` are `async` (callers already awaited) |
| Size/row/col caps | Oversized or extreme sheets now fail with explicit limit errors |
| ExcelJS vs SheetJS output | XLSX binary layout may differ; CSV content parity covered by tests |
| Sharp 0.35.x natives | Requires clean install on Windows if Electron previously locked DLLs |

---

## Commands used for validation

```text
npm audit
npm audit --omit=dev
npm run typecheck
npm test
npm run build
```

All listed gates passed on 2026-12-05 (Windows host).
