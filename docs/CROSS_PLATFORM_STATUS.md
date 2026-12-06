# ORB Converter — Cross-Platform Status

**Date:** 2026-12-05  
**Host used for this audit:** Windows 10/11 build `10.0.26100` (x64)  
**Rule:** Compilation/packaging config ≠ verified runtime on that OS.

## Matrix

| Platform | Build config present | Artifact built here | Runtime smoke | Notes / required OS testing |
|----------|----------------------|---------------------|---------------|-----------------------------|
| Windows 10/11 x64 | Yes (`nsis`, `portable`) | **Yes** — Setup + Portable + `win-unpacked` | Partial (pack contents inspected; full UI smoke not re-run in this audit) | Transparent frameless + always-on-top; SmartScreen on unsigned builds |
| macOS Intel | Yes (`dmg`) | **No** | **No** | Must build on macOS; panel window + floating level + all-workspaces |
| macOS Apple Silicon | Yes (`dmg`) | **No** | **No** | Native arch build; verify Sharp/`@napi-rs/canvas`/FFmpeg static binaries for `arm64` |
| Ubuntu / Debian | Yes (`AppImage`, `deb`) | **No** | **No** | Test X11 vs Wayland; `ORB_DISABLE_GPU=1` path |
| Other Linux | Category Utility | **No** | **No** | Compositor-dependent transparency / always-on-top |

## Platform-specific code paths (evidence)

| Concern | Location | Status |
|---------|----------|--------|
| macOS panel window | `orbWindow.ts` `type: 'panel'` when `darwin` | Untested here |
| Always-on-top levels | `floating` (mac), `screen-saver` (win), plain (Wayland) | Win path exercised in prior dev; Wayland untested |
| Auto-launch | `src/main/platform/autoLaunch.ts` | Needs per-OS verification |
| Tray icons | `trayManager.ts` + `extraResources/icons/tray.png` | Present in Windows unpack |
| LibreOffice discovery | `libreOffice.ts` Program Files / Applications / `/usr/bin` | Missing-engine path coded; exit/output selection unit-tested; live install matrix untested |
| FFmpeg static resolve + asarUnpack | `ffmpeg/paths.ts`, `package.json` `asarUnpack` | Present under Windows `app.asar.unpacked` |
| sql.js WASM | `extraResources` → `resources/sql-wasm.wasm` | Present in Windows unpack |

## Windows packaging evidence (this host)

```
release/ORB Converter-Setup-0.1.0-win-x64.exe
release/ORB Converter-Portable-0.1.0-win-x64.exe
release/win-unpacked/ORB Converter.exe
release/win-unpacked/resources/sql-wasm.wasm
release/win-unpacked/resources/app.asar.unpacked/node_modules/{ffmpeg-static,ffprobe-static,7zip-bin,sharp,@napi-rs,...}
```

Signing: disabled via `win.signAndEditExecutable: false` (avoids winCodeSign symlink privilege failure on this environment).

## Features that require real OS testing (do not claim done)

1. Drag-and-drop from Finder / Files / Explorer across DPI scales  
2. Multi-monitor position restore after sleep/dock changes  
3. Global shortcut conflicts (`CommandOrControl+Shift+O`)  
4. Tray show/hide on macOS menu bar / Linux app indicators  
5. Wayland transparency and always-on-top limitations  
6. Gatekeeper / notarization on macOS; SmartScreen on Windows  
7. Apple Silicon native module load for Sharp and canvas  
8. Autostart after reboot on each OS  

## Recommendation

- **Windows:** eligible for **internal/beta** distribution (unsigned).  
- **macOS / Linux:** **not ready** until packages are built and smoke-tested on those OSes.
