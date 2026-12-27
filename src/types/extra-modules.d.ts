declare module 'heic-decode' {
  interface HeicDecodeResult {
    width: number
    height: number
    data: Uint8ClampedArray
  }

  function decode(options: { buffer: Buffer | Uint8Array }): Promise<HeicDecodeResult>
  export default decode
}

declare module '7zip-bin' {
  export const path7za: string
  export const path7x: string
}

declare module 'pdfjs-dist/legacy/build/pdf.mjs' {
  export function getDocument(src: unknown): {
    promise: Promise<{
      numPages: number
      getPage(pageNumber: number): Promise<{
        getViewport(params: { scale: number }): { width: number; height: number }
        getTextContent(): Promise<{ items: Array<{ str?: string }> }>
        render(params: {
          canvasContext: any
          viewport: { width: number; height: number }
        }): { promise: Promise<void> }
      }>
    }>
  }
}
