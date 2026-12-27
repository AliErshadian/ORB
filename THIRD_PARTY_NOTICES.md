# Third-party notices

ORB Converter application source is MIT-licensed. See [LICENSE](./LICENSE).

The Windows, macOS, and Linux packages also redistribute third-party engines
and libraries. Those components keep their own licenses. Full texts shipped
with the app live in [`licenses/`](./licenses).

## Bundled engines

| Component | Role | License | Source / notes |
|-----------|------|---------|----------------|
| FFmpeg 6.0 (`ffmpeg-static`, gyan.dev essentials) | Audio and video conversion | GPL-3.0-or-later | https://github.com/FFmpeg/FFmpeg/commit/ea3d24bbe3 — [`licenses/FFmpeg-GPL-3.0.txt`](./licenses/FFmpeg-GPL-3.0.txt), [`licenses/FFmpeg-BUILD.txt`](./licenses/FFmpeg-BUILD.txt) |
| FFprobe (`ffprobe-static`) | Media probing | GPL-3.0-or-later for the FFprobe binary; MIT for the npm wrapper | [`licenses/ffprobe-static-MIT.txt`](./licenses/ffprobe-static-MIT.txt) |
| 7-Zip 21.07 (`7zip-bin`) | Archive extract/create | LGPL, with BSD and unRAR restriction on some code; MIT for the npm wrapper | https://www.7-zip.org/license.txt — [`licenses/7-Zip-LGPL.txt`](./licenses/7-Zip-LGPL.txt), [`licenses/7zip-bin-MIT.txt`](./licenses/7zip-bin-MIT.txt) |
| libheif / libheif-js | HEIC/HEIF decode | LGPL-3.0 | [`licenses/libheif-LGPL-3.0.txt`](./licenses/libheif-LGPL-3.0.txt), [`licenses/libheif-js-LGPL-3.0.txt`](./licenses/libheif-js-LGPL-3.0.txt) |
| UnRAR via `node-unrar-js` | RAR extraction only | MIT wrapper plus UnRAR restriction | [`licenses/node-unrar-js-MIT.txt`](./licenses/node-unrar-js-MIT.txt), [`licenses/UnRAR.txt`](./licenses/UnRAR.txt) |
| Sharp / libvips | Image conversion and compression | Apache-2.0 (Sharp); libvips is LGPL-3.0-or-later | [`licenses/Sharp-Apache-2.0.txt`](./licenses/Sharp-Apache-2.0.txt) |
| Electron | Desktop runtime | MIT, plus Chromium licenses shipped as `LICENSE.electron.txt` and `LICENSES.chromium.html` | https://github.com/electron/electron |

## Other application libraries

These packages are used by the app and keep the licenses declared in their
own `package.json` / `LICENSE` files, including MIT, ISC, Apache-2.0, and
BSD variants:

- React, React DOM, Zustand, Framer Motion, i18next, react-i18next, clsx
- sql.js
- `@napi-rs/canvas`
- `heic-decode`
- `exceljs-hardened`
- `pdf-lib`, `pdfjs-dist`
- `jszip`

LibreOffice is optional and is **not** bundled. If installed on the machine,
it is used as a separate system program for office-document conversion.

## Corresponding source

GPL and LGPL components are redistributed as unmodified upstream binaries or
libraries. Corresponding source is available from the project links above
and from the npm packages used to build ORB Converter:

- `ffmpeg-static@5.2.0`
- `ffprobe-static@3.1.0`
- `7zip-bin@5.2.0`
- `libheif-js`
- `sharp@0.35.6`
