# ORB Converter — Release Checklist

**Product version under audit:** `0.1.0`  
**Date:** 2026-12-05

Use this list before any external release. Check items only with evidence.

## A. Engineering gates

- [x] `npm run typecheck` passes  
- [x] `npm test` passes (64 tests as of security follow-up)  
- [x] `npm run build` passes  
- [x] Packaging readiness unit tests pass (engines, icons, wasm)  
- [ ] `npm audit --omit=dev` clean of High/Critical (**currently fails**: sharp, xlsx)  
- [ ] Changelog / version bump decided  

## B. Security gates

- [x] `contextIsolation` / no `nodeIntegration` / sandbox verified in source  
- [x] IPC allowlists present and tested  
- [x] Converter spawn uses `shell: false`  
- [x] Archive extraction path safety guard present  
- [x] LibreOffice exit/output selection hardened  
- [x] Queue refuses concurrent `enqueueBatch`; history IDs unique on retry  
- [x] Interrupted `running` jobs marked failed on startup  
- [x] Packaged builds ignore `ELECTRON_RENDERER_URL`; IPC sender authenticated  
- [ ] Dependency High issues resolved or explicitly accepted with risk waiver  
- [ ] Code signing certificates configured (Windows / macOS notarization)  
- [ ] Threat model reviewed for untrusted files  

## C. Functional gates (manual)

- [ ] Drag-drop single + multi-file on primary monitor  
- [ ] Extension mismatch warning appears for disguised files  
- [ ] Image / audio / video / document / archive happy paths on target OS  
- [ ] Cancel during FFmpeg encode stops process (Task Manager / Activity Monitor)  
- [ ] Batch pause only affects queued jobs (expected) — UI copy understood  
- [ ] Settings open/close returns to orb without stuck expanded panel  
- [ ] EN ↔ FA language + RTL layout  
- [ ] Dark / light / system theme  
- [ ] Tray show/hide/quit  
- [ ] Global shortcut  

## D. Platform gates

### Windows
- [x] NSIS setup artifact built  
- [x] Portable artifact built  
- [x] `win-unpacked` contains ffmpeg/ffprobe/7zip/sharp/canvas/sql-wasm  
- [ ] Install → launch → convert → uninstall smoke  
- [ ] SmartScreen / AV false-positive review  
- [ ] Signed build (production)  

### macOS
- [ ] `npm run dist:mac` on Intel  
- [ ] `npm run dist:mac` on Apple Silicon  
- [ ] Gatekeeper path / notarization  
- [ ] Panel window + Spaces behavior  

### Linux
- [ ] AppImage launch on Ubuntu X11  
- [ ] AppImage/deb on Wayland  
- [ ] `ORB_DISABLE_GPU=1` documented for broken transparency  

## E. Release artifacts

| Artifact | Path / name | Present on audit host |
|----------|-------------|------------------------|
| Windows Setup | `release/ORB Converter-Setup-0.1.0-win-x64.exe` | Yes |
| Windows Portable | `release/ORB Converter-Portable-0.1.0-win-x64.exe` | Yes |
| macOS DMG | `release/*mac*` | No |
| Linux AppImage/deb | `release/*linux*` / `*.deb` | No |

## F. Go / No-Go

| Audience | Decision | Conditions |
|----------|----------|------------|
| Internal dogfood (Windows) | **GO** | Unsigned OK; known CVE waiver logged |
| Closed beta (Windows) | **GO with waiver** | Document sharp/xlsx risk; collect crash reports |
| Public production (all platforms) | **NO-GO** | Need audit clean High deps, mac/linux smoke, signing, live LO E2E, mid-pause policy decision |

**Signed recommendation:** Ready for **beta (Windows)** — not ready for broad production.
