# ORB Converter — Release Checklist

**Product version:** `0.1.0`  
**Updated:** 2026-12-05

Check an item only with evidence (command output, artifact path, or signed test note).

---

## A. Engineering gates

- [x] `npm run typecheck` passes  
- [x] `npm test` passes (**72** tests as of this audit)  
- [x] `npm run build` passes  
- [x] Packaging readiness unit tests pass (engines, icons, wasm)  
- [ ] `npm audit --omit=dev` clean of High/Critical (**fails:** `sharp`, `xlsx`; Moderate: `i18next`)  
- [ ] Changelog written  
- [ ] Version bump decided (`package.json` + installer artifact names)

---

## B. Security gates

- [x] `contextIsolation` / no `nodeIntegration` / `sandbox` verified in source  
- [x] IPC allowlists present and tested  
- [x] IPC sender authentication (ORB window + trusted URL)  
- [x] Converter spawn uses `shell: false`  
- [x] Archive extraction path / size / file-count guards present  
- [x] Archive Zip-Slip preflight via `7z l -slt` before extract  
- [x] Packaged builds ignore hostile `ELECTRON_RENDERER_URL`  
- [x] LibreOffice exit/output selection hardened  
- [x] Quit cancels in-flight conversion jobs (`cancelAll` / `cancelBatch`)  
- [ ] Dependency High issues resolved **or** explicitly waived for the release audience  
- [ ] Code signing certificates configured (Windows Authenticode / macOS notarization)  
- [ ] Threat model reviewed for untrusted local files  

---

## C. Functional gates (manual)

- [ ] Drag-drop single + multi-file  
- [ ] Extension mismatch warning for disguised files  
- [ ] Image / audio / video / document / archive happy paths on target OS  
- [ ] Cancel during FFmpeg encode stops process (Task Manager / Activity Monitor)  
- [ ] Quit during encode leaves no orphan ffmpeg/7z  
- [ ] Batch pause only affects queued jobs (expected) — UI copy understood  
- [ ] Quick Actions radial menu evenly around orb; pin/dismiss/Escape  
- [ ] Settings open/close returns to orb without stuck expanded panel  
- [ ] EN ↔ FA + RTL layout  
- [ ] Dark / light / system theme  
- [ ] Tray show/hide/quit  
- [ ] Global shortcut  
- [ ] History open / delete / clear  
- [ ] Quick Convert with and without compatible profile  

---

## D. Platform gates

### Windows
- [ ] `npm run dist:win` produces Setup + Portable  
- [ ] `win-unpacked` contains ffmpeg / ffprobe / 7zip / sharp / canvas / sql-wasm  
- [ ] Install → launch → convert → uninstall smoke  
- [ ] SmartScreen / AV false-positive review  
- [ ] Signed build (production)

### macOS
- [ ] `npm run dist:mac` on Intel  
- [ ] `npm run dist:mac` on Apple Silicon  
- [ ] Gatekeeper / notarization  
- [ ] Panel window + Spaces behavior  

### Linux
- [ ] AppImage on Ubuntu X11  
- [ ] AppImage/deb on Wayland  
- [ ] `ORB_DISABLE_GPU=1` documented for broken transparency  

---

## E. Required runtime dependencies

| Dependency | Bundled? | Notes |
|------------|----------|-------|
| Node/Electron runtime | Yes (app) | Electron 33 |
| Sharp / libvips | Yes (asarUnpack) | CVE waiver until upgraded |
| FFmpeg / FFprobe static | Yes (asarUnpack) | |
| 7-Zip (`7zip-bin`) | Yes (asarUnpack) | |
| `@napi-rs/canvas` | Yes (asarUnpack) | PDF raster |
| sql.js WASM | Yes (extraResources) | |
| LibreOffice (`soffice`) | **Optional system** | Office→PDF paths |

---

## F. Packaging requirements

- [x] `asar: true` with native modules in `asarUnpack`  
- [x] Distinct NSIS vs Portable `artifactName` patterns  
- [x] App icons / tray icon resources present  
- [ ] Rebuild installers after this audit’s code changes  
- [ ] Smoke-test installer on a clean Windows VM  
- [ ] Production: enable code signing (remove/override `signAndEditExecutable: false`)  

---

## G. Versioning & updates

- [ ] SemVer bump policy agreed (breaking vs feature vs patch)  
- [ ] No auto-updater wired yet — document manual update path for beta  
- [ ] DB schema additive only (`CREATE TABLE IF NOT EXISTS` / new settings keys)  
- [ ] Migration note if `quick_convert_profiles` / `quickActionsPinned` missing on old DBs (auto-created)  

---

## H. Go / No-Go

| Audience | Decision | Conditions |
|----------|----------|------------|
| Internal dogfood (Windows) | **GO** | Unsigned OK |
| Closed beta (Windows) | **GO with waiver** | Document `sharp`/`xlsx` risk; collect crash reports |
| Public production (all platforms) | **NO-GO** | Need High CVE plan, signed packages, mac/linux smoke, large-file + LO E2E |

**Signed recommendation:** Ready for **Windows beta** — not ready for broad production.
