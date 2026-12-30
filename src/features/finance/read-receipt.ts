import { createWorker, OEM, PSM } from "tesseract.js"
import workerPath from "tesseract.js/dist/worker.min.js?url"
import corePath from "tesseract.js-core/tesseract-core-lstm.wasm.js?url"

// Limit the image passed to WASM, especially for high-resolution phone photos.
async function prepare(file: File) {
  const image = await createImageBitmap(file)
  try {
    const scale = Math.min(2, 1600 / image.width, 2600 / image.height)
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Image unavailable")
    context.fillStyle = "white"
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.filter = "grayscale(1) contrast(1.25)"
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas
  } finally {
    image.close()
  }
}

export async function readReceipt(
  file: File,
  signal: AbortSignal,
  progress: (n: number) => void
) {
  const canvas = await prepare(file)
  signal.throwIfAborted()
  const worker = await createWorker("ind", OEM.LSTM_ONLY, {
    langPath: "/ocr",
    workerPath,
    corePath,
    workerBlobURL: false,
    cacheMethod: "none",
    logger: (message) => {
      if (!signal.aborted && message.status === "recognizing text")
        progress(Math.round(message.progress * 100))
    },
    // Errors are handled by the scanner, never print document text to the console.
    errorHandler: () => undefined,
  })
  const stop = () => void worker.terminate()
  signal.addEventListener("abort", stop, { once: true })
  try {
    signal.throwIfAborted()
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK })
    const result = await worker.recognize(canvas)
    return result.data.text
  } finally {
    signal.removeEventListener("abort", stop)
    await worker.terminate()
  }
}
