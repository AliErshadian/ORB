# ORB Converter — Test Plan

**Product:** ORB Converter `0.1.0`  
**Date:** 2026-12-05  
**Legend:** ✅ automated in repo · 🟡 partial / limited · ❌ not automated (manual / OS CI required)

---

## 1. Conversion matrix

### 1.1 Images (Sharp)

| Case | Steps | Expected | Automation |
|------|-------|----------|------------|
| PNG → WebP | Convert sample PNG; check signature | Valid WebP, size > 0 | ✅ `image-conversion.test.ts` |
| PNG → JPEG | Flatten alpha; check JPEG SOI | Valid JPEG | ✅ |
| Unsupported pair | `supports('png','docx')` | false | ✅ |
| PNG → AVIF / TIFF / GIF | Convert real assets | Valid output signatures | ❌ |
| SVG → PNG | Rasterize sample SVG | Valid PNG | ❌ |
| stripMetadata on/off | EXIF fixture round-trip | Metadata stripped or kept | 🟡 logic unit-covered indirectly |
| Unicode filename | `تصویر.png` → WebP | Output exists beside source | ❌ |
| Large image (50+ MP) | Convert; watch RSS | Completes or clear OOM error | ❌ |
| Cancel mid-encode | Start → Cancel | `CANCELLED`, no orphan sharp | 🟡 cancel plumbing exists |

### 1.2 Audio (FFmpeg)

| Case | Steps | Expected | Automation |
|------|-------|----------|------------|
| WAV → MP3 | Generate WAV; convert | MPEG frame header | ✅ `media-conversion.test.ts` |
| Probe WAV | ffprobe metadata | Duration/codecs present | ✅ |
| FLAC/AAC/OGG/M4A pairs | Convert samples | Valid containers | ❌ |
| Extract audio from MP4 | Video → MP3 | Audio-only output | ❌ |
| Cancel mid-encode | Kill during long WAV | Process exits; job cancelled | ❌ manual |
| Progress monotonic | Observe IPC progress | 0→1 without NaN | ❌ |

### 1.3 Video (FFmpeg)

| Case | Steps | Expected | Automation |
|------|-------|----------|------------|
| Short MP4 → WebM | Generate + convert | Output exists | ✅ |
| GIF → MP4 | Sample GIF | Valid MP4 | ❌ |
| Resolution/bitrate settings | Custom width/fps | Applied (ffprobe) | ❌ |
| Large / long file | 1GB+ / 30min | Completes; UI responsive | ❌ |
| Timeout stuck encode | Forced hang | SIGTERM then SIGKILL | 🟡 code path fixed; no auto test |

### 1.4 Documents

| Case | Steps | Expected | Automation |
|------|-------|----------|------------|
| TXT → PDF | Native | PDF opens / size > 0 | ✅ `document-archive.test.ts` |
| PDF → TXT | Native | Text extracted | ✅ |
| DOCX → TXT | Native | Text extracted | ✅ |
| CSV ↔ XLSX | Native | Data preserved | ✅ |
| PDF → PNG multipage | settle siblings | No overwrite of existing page files | ✅ `document-multipage.test.ts` |
| DOCX → PDF via LibreOffice | Install soffice | Exit 0; correct basename | 🟡 output picker unit-tested |
| Missing LibreOffice | Uninstall / unset PATH | `MISSING_ENGINE` message | ❌ manual |
| Password PDF | Locked PDF | Clear failure (not crash) | ❌ |

### 1.5 Archives

| Case | Steps | Expected | Automation |
|------|-------|----------|------------|
| ZIP → 7Z | Convert | Output exists | ✅ |
| Zip-Slip tree | Symlink/junction escape | Rejected | ✅ `path-safety.test.ts` |
| Extract size / file caps | Oversized tree | Rejected | ✅ |
| Password ZIP | Encrypted archive | Clear error | ❌ |
| Unicode paths in archive | Non-ASCII entry names | Round-trip | ❌ |

---

## 2. Batch processing

| ID | Case | Expected | Automation |
|----|------|----------|------------|
| B1 | Sequential two-job batch | Both completed | ✅ `job-queue.test.ts` |
| B2 | Pause while first running | Active continues; next paused | ✅ |
| B3 | Resume | Remaining complete | ✅ |
| B4 | Cancel batch | Queued cancelled; running aborted | ✅ partial |
| B5 | Retry failed | Failed → queued; history IDs unique | 🟡 code; limited tests |
| B6 | Second batch while busy | `BATCH_BUSY` / throw | ✅ |
| B7 | Duplicate output names | `file (1).ext` uniquify | 🟡 unit `uniqueOutputPath` |
| B8 | App restart mid-batch | Stale `running` → failed | 🟡 `markInterruptedJobsFailed` |

---

## 3. Large-file / performance

| ID | Case | Expected | Automation |
|----|------|----------|------------|
| L1 | 500MB+ video | Completes; progress updates; no UI freeze | ❌ |
| L2 | 100MB PNG | Completes or graceful fail | ❌ |
| L3 | 50-file batch | Sequential; memory stable | ❌ |
| L4 | Disk full | Clear error (ideal: ENOSPC) | ❌ |

---

## 4. Cancellation & recovery

| ID | Case | Expected | Automation |
|----|------|----------|------------|
| C1 | Cancel single conversion | AbortSignal → process kill | 🟡 |
| C2 | Quit during encode | No orphan ffmpeg/7z after quit | 🟡 **fixed in code**; manual verify Task Manager |
| C3 | Corrupt input | Non-zero fail, no crash | ❌ |
| C4 | Missing source mid-queue | Job failed; queue continues | ❌ |

---

## 5. UI / interaction

| ID | Case | Expected | Automation |
|----|------|----------|------------|
| U1 | Drag-drop multi-file | Detection panel | ❌ manual |
| U2 | Click orb → Quick Actions ring | Even circle around orb | ❌ manual (layout unit-tested) |
| U3 | Right-click context menu | Classic menu; DnD priority | ❌ |
| U4 | Escape dismisses menus | Closes unless pinned | ❌ |
| U5 | Settings open/close | Returns to compact orb | ❌ |
| U6 | EN ↔ FA + RTL | Layout mirrors; keys parity | ✅ locale parity |
| U7 | Themes dark/light/system | Class toggles | ❌ |
| U8 | Multi-monitor position restore | Clamped to work area | ❌ |
| U9 | Tray show/hide/quit | Works | ❌ |
| U10 | Global shortcut | Toggles visibility | ❌ |
| U11 | Keyboard / screen reader | Focusable actions, labels | 🟡 partial aria |

---

## 6. Security tests

| ID | Case | Expected | Automation |
|----|------|----------|------------|
| S1 | IPC arbitrary channel | Blocked | ✅ allowlist tests |
| S2 | Packaged `ELECTRON_RENDERER_URL` | Ignored | ✅ `renderer-url.test.ts` |
| S3 | Dev only loopback URL | Non-loopback rejected | ✅ |
| S4 | Path with `\0` / relative | Rejected | 🟡 validators in main |
| S5 | `openPath` on `.exe` | Rejected | 🟡 code; no unit test |
| S6 | Archive escape | Rejected | ✅ |
| S7 | Compromised renderer sender | Non-ORB webContents rejected | 🟡 code; no e2e |

---

## 7. Build & installation

| ID | Case | Expected | Automation |
|----|------|----------|------------|
| P1 | `npm run typecheck` | Pass | ✅ CI |
| P2 | `npm test` | Pass | ✅ CI |
| P3 | `npm run build` | Pass | ✅ CI |
| P4 | Packaging readiness (bins/icons/wasm) | Present | ✅ `packaging-readiness.test.ts` |
| P5 | `npm run dist:win` | Setup + Portable artifacts | ❌ this host (run when releasing) |
| P6 | Install → launch → convert → uninstall | Clean | ❌ |
| P7 | `dist:mac` / `dist:linux` on native OS | Launch + convert smoke | ❌ |
| P8 | `npm audit --omit=dev` | No High/Critical | ❌ currently fails |

---

## 8. Suggested CI stages

1. **PR:** `npm run ci` (typecheck + test + build)  
2. **Nightly Windows:** `dist:win` + smoke launch  
3. **Release:** macOS + Linux package jobs + signed artifacts + audit waiver review
