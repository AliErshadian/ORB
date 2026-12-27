# ORB Converter

Cross-platform floating file conversion assistant. A glowing orb stays above your windows — drag files onto it to detect, recommend, convert, or compress locally.

**Local-first. No uploads. No cloud processing.**

### Drop workflow

1. Drop (or pick) one or more files onto the Orb. Folders expand to top-level supported files. Drop more items onto the action panel to add them to the batch.
2. ORB analyzes signatures and shows a **three-action** chooser:
   - **Convert Format** — recommendation → settings → conversion pipeline.
   - **Compress File** — same-format re-encode with presets (never overwrites the original).
   - **Create ZIP Archive** — pack files/folders into a standard ZIP (separate from same-format compression).
3. Progress, batch queue, and history reuse the existing conversion / archive engines.

**Compressible:** JPG/JPEG, PNG, WebP, AVIF, TIFF, GIF; MP3/AAC/OGG/M4A/FLAC/WAV; MP4/MOV/MKV/WebM/AVI; ZIP/7Z/TAR; PDF.

**Not compressible (explained in UI):** DOCX/XLSX/PPTX/ODT/CSV/TXT (no safe same-format optimizer); SVG/BMP/HEIC (no same-format encode path); RAR (extract-only); GZ (not offered).

### Create ZIP Archive

- Mix files and folders; drag additional items into the ZIP panel; remove items before create
- Settings: archive name, output folder, compression level (Store / Fast / Normal / Maximum), preserve folder structure
- Optional **AES-256** password via bundled 7-Zip (`-mem=AES256`); compatibility depends on the extractor (some older tools expect ZipCrypto only)
- Sources are never modified or deleted; outputs use collision-safe names; incomplete temps are cleaned on cancel/failure
- Rejects symbolic links and unsafe archive paths; verifies the ZIP with 7-Zip after creation
- EN/FA localization with RTL for Persian
- Unit + integration tests cover planning, structure, duplicates, Unicode/Persian names, password ZIPs, integrity, and cancellation cleanup
- Verified: `npm run typecheck`, `npm test` (138 tests), `npm run build`

## Status

| Phase | Description | Status |
|-------|-------------|--------|
| 1 | Electron foundation & floating orb | **Complete** |
| 2 | Premium orb UI & animations | **Complete** |
| 3 | Drag-and-drop & file detection | **Complete** |
| 4 | Recommendation engine | **Complete** |
| 5 | Image conversion | **Complete** |
| 6 | Audio & video conversion | **Complete** |
| 7 | Document & archive conversion | **Complete** |
| 8 | Batch processing & history | **Complete** |
| 9 | Settings & localization | **Complete** |
| 10 | Cross-platform testing & packaging | **Complete** |

## Phase 1 — Implemented

- Electron + React + TypeScript + Vite + Tailwind + Framer Motion foundation
- Transparent, frameless, always-on-top floating orb window
- Soft fade-in / fade-out show/hide animations
- Draggable orb (`-webkit-app-region`)
- Remembers last screen position (SQLite via sql.js)
- Multi-monitor safe bounds clamping
- System tray with show / hide / reset / quit
- Global shortcut (default `Ctrl+Shift+O` / `Cmd+Shift+O`)
- Right-click context menu on the orb
- Secure preload bridge (`contextIsolation`, no `nodeIntegration`)
- Validated IPC allowlists
- Settings persistence via SQLite (sql.js WASM — no native compile required)
- Auto-start preference wiring (Windows / macOS; Linux documented)
- Platform notes for Linux Wayland limitations

## Phase 2 — Implemented

- SVG-based glass orb with specular highlight, sheen and subtle noise
- State-driven palettes (idle/hover/dragover/detecting/converting/success/error)
- Breathing idle animation, brighter hover glow, expanding receive rings
- Scanning and progress arcs for busy states
- Particle field intensity tied to settings (`low` / `medium` / `high`)
- Orbiting micro-sparks and soft contact shadow
- Dev-only state cycler dots for reviewing animations
- Smooth Framer Motion entrance / state transitions

## Phase 3 — Implemented

- Drag-and-drop onto the floating orb (multi-file and folders)
- Orb expands into receiving state on drag-over
- Format detection via magic bytes + MIME + extension
- Signature refinement for RIFF / ISO BMFF / ZIP / EBML families
- Extension mismatch warnings (signature always wins)
- Lightweight image metadata (PNG/JPEG/GIF/BMP/WebP dimensions, alpha)
- Detection panel with confidence, size, warnings
- Secure path resolution via `webUtils.getPathForFile`
- Validated IPC for detect/analyze; dropped folders expand to top-level files, and one invalid path no longer cancels the rest of the batch
- Unit tests for signatures and mismatch detection

## Phase 4 — Implemented

- Compatibility graph module (only valid conversion edges)
- Ranking module with usage / quality / transparency / size heuristics
- Recommendation engine producing explained, scored outputs
- Recommendation panel UI with selectable formats
- Detection → recommendations workflow
- Unit tests for PNG/WAV/DOCX recommendation ranking and invalid pairs

## Phase 5 — Implemented

- Modular conversion adapter interface + manager
- Sharp-based image adapter (PNG, JPG, WebP, AVIF, TIFF, GIF, SVG→raster, BMP/HEIC input)
- HEIC/HEIF photos decode locally, then convert to JPG, PNG, WebP, AVIF, or TIFF
- Quality, resize, transparency, and metadata settings
- Real conversion IPC with cancellation support
- Progress / success panels (open file, open folder, convert again)
- Output path collision avoidance (`file (1).ext`)
- Integration tests that verify actual WebP/JPEG output signatures
- Note: BMP encode not supported by Sharp (input only)

## Phase 6 — Implemented

- Bundled `ffmpeg-static` + `ffprobe-static` (safe `spawn` with argument arrays)
- Audio adapter: MP3, WAV, FLAC, AAC, OGG, M4A (+ extract audio from video)
- Video adapter: MP4, MOV, MKV, WebM, AVI (+ GIF→MP4)
- FFprobe media metadata during file analysis (duration, codecs, dimensions)
- Audio/video settings panels (bitrate, sample rate, channels, resolution, FPS)
- Real-time FFmpeg progress parsing + cancellation via process kill
- `asarUnpack` entries for packaged Electron builds
- Integration tests that generate media with FFmpeg and verify converted output

## Phase 7 — Implemented

- Document adapter with native engines:
  - TXT → PDF (`pdf-lib`)
  - PDF → TXT / PNG / JPG (`pdfjs-dist` + `@napi-rs/canvas`)
  - DOCX → TXT (OOXML via JSZip)
  - XLSX ↔ CSV / CSV → TXT (`xlsx`)
- LibreOffice headless integration when installed (`soffice`) for DOCX/ODT/PPTX/XLSX → PDF and related office conversions
- Archive adapter via bundled `7zip-bin` (ZIP / 7Z / TAR / GZ) plus RAR extract via `node-unrar-js` (RAR→ZIP/7Z/TAR; RAR creation not supported)
- Document & archive settings panels
- Clear `MISSING_ENGINE` when LibreOffice is required but absent
- Integration tests for TXT→PDF, PDF→TXT, DOCX→TXT, CSV↔XLSX, ZIP→7Z

## Phase 8 — Implemented

- Parallel job queue with per-file progress (concurrency follows the resource profile)
- Sharp and FFmpeg use multiple threads; Performance mode uses more cores and faster encoder presets
- Batch start for multi-file drops (shared output format)
- Pause / resume / cancel batch / retry failed jobs
- Collision-safe output paths per job
- SQLite persistence for `conversion_jobs`, `conversion_history`, `recent_files`
- History panel (open/folder/delete/clear) via orb context menu
- Batch progress panel UI
- Unit tests for queue behavior and IPC allowlists

## Phase 9 — Implemented

- Settings panel for language, theme, orb size, animation intensity, defaults, shortcut, and resource usage
- About panel with local-first privacy messaging
- English / Persian (`en` / `fa`) via i18next with RTL/LTR document direction
- Light / dark / system theme (renderer class + Electron `nativeTheme`)
- Directory picker IPC for default output folder
- Resource usage profile lightly wired to orb animation intensity and FFmpeg thread caps
- Locale key-parity unit tests

## Phase 10 — Implemented

- Production `electron-vite` build verified (main / preload / renderer)
- Packaging readiness checks for FFmpeg, FFprobe, 7-Zip, sql.js WASM, and icons
- `electron-builder` targets:
  - Windows: NSIS setup (`ORB Converter-Setup-…`) + portable (`ORB Converter-Portable-…`) via `dist:win`
  - macOS: DMG (`dist:mac`)
  - Linux: AppImage + deb (`dist:linux`)
- Native/binary modules unpacked from asar (`sharp`, `@napi-rs/canvas`, `ffmpeg-static`, `ffprobe-static`, `7zip-bin`)
- sql.js WASM + tray icon copied to `extraResources`
- Local Windows builds skip code signing (`signAndEditExecutable: false`) to avoid symlink privilege failures
- CI script: `npm run ci` (typecheck + tests + build)

## Smart Quick Actions

Click the idle orb to open a glass radial menu (right-click still opens the classic context menu).

| Action | Behavior |
|--------|----------|
| **Add Files** | Native multi-file picker → existing detect/analyze workflow |
| **Open Folder** | Folder picker → **top-level** supported files only (no recursion) |
| **History** | Existing SQLite history panel |
| **Quick Convert** | File picker → match latest compatible success profile → confirm → real conversion |
| **Recent Files** | Re-run detection on recent paths; missing files marked inaccessible |
| **Settings** | Existing settings panel |
| **Pin** | Keep the radial menu open (`quickActionsPinned` in settings) |
| **Hide** | Hide the floating orb window |

Profiles from successful conversions are stored in SQLite (`quick_convert_profiles`). English and Persian labels are localized with RTL support. Drag-and-drop onto the orb still takes priority over opening the menu.

## Requirements

- Node.js 20+ (22+ recommended)
- npm 10+
- Windows 10/11 x64, macOS (Apple Silicon / Intel), or Linux x64

### Platform notes

- **Windows**: Transparent always-on-top windows work well. Prefer the NSIS installer or portable build from `release/`.
- **macOS**: Orb uses a `panel`-style window and floating level; visible on all workspaces. Build on macOS for signed DMGs.
- **Linux / Wayland**: Some compositors limit transparency and always-on-top. Set `ORB_DISABLE_GPU=1` if the window renders incorrectly.

### Engines

| Engine | Used for | Notes |
|--------|----------|-------|
| Sharp | Images | Bundled via npm |
| heic-decode | HEIC / HEIF photos | WASM decoder; Sharp prebuilt binaries cannot decode HEVC |
| FFmpeg / FFprobe | Video & audio | Bundled via `ffmpeg-static` / `ffprobe-static` |
| LibreOffice | Office documents | Optional system install (`soffice`) |
| 7-Zip | Archives (extract + Create ZIP) | Bundled via `7zip-bin`; ZIP AES-256 via `-mem=AES256` |
| sql.js | Settings / history | WASM shipped in app resources |

## Development

```bash
npm install
npm run dev
```

### Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Electron in development |
| `npm run build` | Build main / preload / renderer |
| `npm test` | Run unit + integration tests |
| `npm run typecheck` | TypeScript checks |
| `npm run ci` | typecheck + test + production build |
| `npm run icons` | Generate `icon.ico` from `icon.png` |
| `npm run pack` | Build unpacked app directory |
| `npm run dist:win` | Windows NSIS + portable packages |
| `npm run dist:mac` | macOS DMG |
| `npm run dist:linux` | Linux AppImage + deb |
| `npm run dist` | Package for the current host platform |

Artifacts are written to `release/`.

### Default shortcut

Toggle orb visibility: **Ctrl+Shift+O** (Windows/Linux) or **Cmd+Shift+O** (macOS).

## Architecture

```
src/
  main/           Electron main process (window, tray, IPC, storage)
  preload/        Secure contextBridge API
  renderer/       React UI (orb + panels)
  shared/         Shared types & IPC channel contracts
  services/       Detection, recommendation, conversion, queue
```

Security baseline:

- `contextIsolation: true`
- `nodeIntegration: false`
- `sandbox: true` in renderer
- IPC channel allowlists
- Path validation for open/reveal operations
- No unrestricted filesystem API exposed to the renderer

## License

MIT — see [LICENSE](./LICENSE).
