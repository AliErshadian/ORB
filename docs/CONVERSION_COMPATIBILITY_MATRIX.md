# ORB Converter — Conversion Compatibility Matrix

**Date:** 2026-12-05  
**Legend**

| Symbol | Meaning |
|--------|---------|
| ✅ | Verified by automated integration test or packaging inspection in this audit |
| 🟡 | Implemented in code; limited/no hostile or large-file proof here |
| ❌ | Not implemented / missing engine / fails closed |
| ⚠️ | Works only with optional system dependency |

Sources of truth: `src/services/recommendation/compatibility.ts`, adapters under `src/services/conversion/adapters/`, tests under `tests/integration/`.

## Image (Sharp)

| Input → Output | Status | Evidence / notes |
|----------------|--------|------------------|
| PNG → WebP | ✅ | `tests/integration/image-conversion.test.ts` |
| PNG → JPEG | ✅ | same |
| Common raster family (WebP/AVIF/TIFF/GIF/SVG→raster) | 🟡 | Adapter supports; not every pair integration-tested |
| BMP encode | ❌ | Documented Sharp limitation (input only) |
| Unicode filenames | 🟡 | Path plumbing supports Unicode; no dedicated test |
| Cancel mid-encode | 🟡 | Manager cancel exists; light coverage |
| Transparency preserve | 🟡 | Settings exposed; partial tests |

## Audio (FFmpeg)

| Input → Output | Status | Evidence / notes |
|----------------|--------|------------------|
| WAV → MP3 | ✅ | media integration test (MPEG frame header check) |
| Other audio pairs (FLAC/AAC/OGG/M4A) | 🟡 | Adapter + codecs coded |
| Extract audio from video | 🟡 | Supported in adapter graph |
| Progress reporting | 🟡 | `parseFfmpegProgress` + stderr |
| Cancel / kill | 🟡 | SIGTERM then SIGKILL in runner |
| Packaged Windows ffmpeg binary | ✅ | Present under `app.asar.unpacked/node_modules/ffmpeg-static` |

## Video (FFmpeg)

| Input → Output | Status | Evidence / notes |
|----------------|--------|------------------|
| Short MP4 → WebM | ✅ | media integration test |
| MP4/MOV/MKV/WebM/AVI family | 🟡 | Adapter supports |
| GIF → MP4 | 🟡 | Coded path |
| Large files / long encodes | ❌ not proven | Performance audit gap |
| Hardware encoders | ❌ | Not targeted |

## Documents

| Input → Output | Status | Evidence / notes |
|----------------|--------|------------------|
| TXT → PDF | ✅ | document-archive integration |
| PDF → TXT | ✅ | same |
| DOCX → TXT | ✅ | JSZip path |
| CSV ↔ XLSX | ✅ | `xlsx` path — **security caveat** (see SECURITY_AUDIT) |
| DOCX/ODT/PPTX → PDF via LibreOffice | ⚠️/🟡 | Requires soffice; exit/output selection **unit-tested**; live soffice E2E not run on audit host |
| PDF → PNG/JPG | 🟡 | pdfjs + canvas; multipage settle uniquifies siblings (unit-tested) |
| Password PDFs | ❌ not proven | |
| Image stripMetadata | 🟡 | Logic corrected in adapter; no EXIF fixture E2E yet |

## Archives (7-Zip)

| Input → Output | Status | Evidence / notes |
|----------------|--------|------------------|
| ZIP → 7Z | ✅ | integration test |
| ZIP/7Z/TAR/GZ family | 🟡 | Adapter |
| Password archives | ❌ | No dedicated handling |
| Zip-Slip | ✅ mitigated | `assertSafeExtractedTree` after extract + unit tests |
| Extraction bomb | 🟡 | Soft 2 GiB cap; not fuzzed |
| Unicode paths | 🟡 | Untested E2E |

## Queue / batch semantics

| Behavior | Status | Evidence |
|----------|--------|----------|
| Sequential batch | ✅ | `job-queue.test.ts` |
| Pause stops **next** jobs only | ✅ asserted | Active job continues; cancel not called |
| Resume | ✅ | unit test |
| Cancel batch | ✅ | unit test |
| Retry failed | 🟡 | Queue method exists; history rows now use unique IDs (no PK collision) |
| Concurrent second batch while running | ✅ | Rejected with error / `BATCH_BUSY` |
| Restart mid-batch | 🟡 | Stale `running` rows marked failed on startup; no auto-resume |

## Integrity policy used in tests

Integration tests check **signatures / headers / round-trip content**, not merely process exit codes — required by audit rules.

## Gaps to close before production

1. Broaden integration matrix to every advertised edge in the compatibility graph.  
2. Unicode + long-path Windows tests.  
3. LibreOffice present/absent dual CI jobs.  
4. Replace or sandbox `xlsx`.  
5. Archive fuzz corpus (traversal, encryption, bombs).
