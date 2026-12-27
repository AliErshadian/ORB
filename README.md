<div align="center">
  <img src="./resources/icons/icon-256.png" alt="ORB Converter" width="112" height="112" />
  <h1>ORB Converter</h1>
  <p>A local-first floating file conversion assistant. A glowing orb stays above your windows. Drop files onto it to detect, convert, compress, or pack them into a ZIP — all on your machine.</p>
  <p><strong>No uploads. No cloud processing.</strong></p>
  <p>
    <img alt="Platforms" src="https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux-6366f1" />
    <img alt="Batch size" src="https://img.shields.io/badge/batch-up%20to%20500%20files-22d3ee" />
    <img alt="Languages" src="https://img.shields.io/badge/UI-English%20%2F%20Persian-a855f7" />
    <img alt="License" src="https://img.shields.io/badge/license-MIT-34d399" />
  </p>
  <p><a href="./README.html"><strong>Open the styled HTML README</strong></a></p>
</div>

## Features

<table>
  <tr>
    <td><strong>Always-on-top orb</strong><br/>Drag-and-drop, tray controls, and a global shortcut</td>
    <td><strong>Signature detection</strong><br/>Reads magic bytes, then recommends valid outputs</td>
  </tr>
  <tr>
    <td><strong>Convert, compress, ZIP</strong><br/>One file or a batch of up to 500</td>
    <td><strong>Parallel jobs</strong><br/>Per-file progress, pause, resume, cancel, and retry</td>
  </tr>
  <tr>
    <td><strong>History and Quick Convert</strong><br/>Recent files and the last successful profile</td>
    <td><strong>Local engines</strong><br/>Bundled image, media, and archive tools; optional LibreOffice</td>
  </tr>
</table>

## How to use

1. Show the orb with <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>O</kbd> (Windows/Linux) or <kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>O</kbd> (macOS), or from the tray.
2. Drop files or a folder onto the orb, or click the idle orb and choose **Add Files** / **Open Folder**.
3. Pick an action:
   - **Convert Format** — choose a recommended output and settings
   - **Compress File** — re-encode in the same format without overwriting the original
   - **Create ZIP Archive** — pack files and folders into a ZIP
4. Watch progress, then open the result or its folder.

Drop extra files onto the action panel to add them to the current batch. Folders expand to top-level supported files.

### Quick Actions

Click the idle orb to open the radial menu. Right-click still opens the classic context menu.

| Action | What it does |
|--------|----------------|
| **Add Files** | Pick one or more files |
| **Open Folder** | Load top-level supported files from a folder |
| **History** | Open conversion history |
| **Quick Convert** | Reuse the last compatible successful conversion |
| **Recent Files** | Re-detect recently used paths |
| **Settings** | Language, theme, shortcut, output folder, resource usage |
| **Pin** | Keep the radial menu open |
| **Hide** | Hide the orb |

## Convert

ORB detects the real format from magic bytes, then offers only conversions the engines can run.

| Category | Inputs | Typical outputs |
|----------|--------|-----------------|
| Images | PNG, JPG, WebP, AVIF, TIFF, GIF, BMP, SVG, HEIC/HEIF | PNG, JPG, WebP, AVIF, TIFF, GIF |
| Audio | MP3, WAV, FLAC, AAC, OGG, M4A | MP3, WAV, FLAC, AAC, OGG, M4A |
| Video | MP4, MOV, MKV, WebM, AVI; GIF → MP4 | MP4, MOV, MKV, WebM, AVI; extract audio |
| Documents | PDF, DOCX, ODT, TXT, XLSX, CSV, PPTX | PDF, TXT, PNG/JPG, CSV, XLSX, ODT |
| Archives | ZIP, 7Z, TAR, GZ, RAR | ZIP, 7Z, TAR, GZ |

Notes:

- HEIC/HEIF photos decode locally, then convert to JPG, PNG, WebP, AVIF, or TIFF
- BMP and HEIC are input-only
- RAR can be extracted and converted to ZIP, 7Z, or TAR; RAR creation is unsupported
- Office conversions such as DOCX/ODT/PPTX/XLSX → PDF need LibreOffice installed (`soffice`)
- Outputs never overwrite an existing file; collisions become `name (1).ext`

## Compress

Same-format compression writes a new file and leaves the source untouched.

**Supported:** JPG/JPEG, PNG, WebP, AVIF, TIFF, GIF; MP3, AAC, OGG, M4A, FLAC, WAV; MP4, MOV, MKV, WebM, AVI; ZIP, 7Z, TAR; PDF.

**Not offered:** DOCX, XLSX, PPTX, ODT, CSV, TXT, SVG, BMP, HEIC, RAR, GZ. The UI explains why for each of these.

Presets: Recommended, Balanced, Maximum.

## Create ZIP Archive

- Mix files and folders, add more items, or remove items before creating
- Set archive name, output folder, compression level (Store / Fast / Normal / Maximum), and folder structure
- Optional AES-256 password through bundled 7-Zip
- Sources stay in place; incomplete temp files are removed on cancel or failure
- Symbolic links and unsafe archive paths are rejected; the finished ZIP is verified with 7-Zip

## Performance

Batch convert and compress run in parallel. Thread counts follow **Settings → Resource usage**:

| Profile | Batch jobs | Engine threads |
|---------|------------|----------------|
| Eco | 1 | 1 |
| Balanced | up to 4 | about half the CPU cores |
| Performance | up to 8 | all CPU cores, faster video presets |

Sharp, FFmpeg, and 7-Zip honor the same profile. LibreOffice conversions stay serialized.

## Requirements

- Node.js 20+ (22+ recommended)
- npm 10+
- Windows 10/11 x64, macOS (Apple Silicon or Intel), or Linux x64

LibreOffice is optional and only needed for office-document conversions that the built-in engines cannot handle.

### Platform notes

- **Windows:** Prefer the NSIS installer or portable build from `release/`
- **macOS:** Build the DMG on macOS. The orb uses a panel-style floating window
- **Linux / Wayland:** Some compositors limit transparency and always-on-top. Set `ORB_DISABLE_GPU=1` if the window renders incorrectly

### Engines

| Engine | Used for | Source |
|--------|----------|--------|
| Sharp | Images | Bundled |
| heic-decode | HEIC / HEIF photos | Bundled WASM decoder |
| FFmpeg / FFprobe | Audio and video | Bundled via `ffmpeg-static` / `ffprobe-static` |
| 7-Zip | Archives and Create ZIP | Bundled via `7zip-bin` |
| LibreOffice | Office documents | Optional system install |
| sql.js | Settings and history | Bundled WASM |

## Development

```bash
npm install
npm run dev
```

If Electron fails to start after install, approve the install scripts for Electron, esbuild, and `ffmpeg-static`, then reinstall.

### Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Electron in development |
| `npm run build` | Build main, preload, and renderer |
| `npm test` | Run unit and integration tests |
| `npm run typecheck` | TypeScript checks |
| `npm run ci` | Typecheck, test, and production build |
| `npm run icons` | Generate `icon.ico` from `icon.png` |
| `npm run pack` | Build an unpacked app directory |
| `npm run dist:win` | Windows NSIS + portable packages |
| `npm run dist:mac` | macOS DMG |
| `npm run dist:linux` | Linux AppImage + deb |
| `npm run dist` | Package for the current host platform |

Artifacts are written to `release/`.

## Architecture

```
src/
  main/           Electron main process (window, tray, IPC, storage)
  preload/        Secure contextBridge API
  renderer/       React UI (orb + panels)
  shared/         Shared types and IPC contracts
  services/       Detection, recommendation, conversion, queue
```

Security baseline:

- `contextIsolation: true`
- `nodeIntegration: false`
- Renderer sandbox enabled
- IPC channel allowlists
- Path validation for open and reveal operations

## License

ORB Converter source is MIT — see [LICENSE](./LICENSE).

Packaged builds also ship third-party engines with their own licenses,
including GPL FFmpeg/FFprobe, LGPL 7-Zip and libheif, Apache-2.0 Sharp, and
the UnRAR restriction for RAR extraction. See
[THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
