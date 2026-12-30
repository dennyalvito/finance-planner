import { useEffect, useRef, useState } from "react"
import {
  CameraIcon,
  ImageIcon,
  ReceiptTextIcon,
  SmartphoneIcon,
  XIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { parseReceipt } from "@/domain/receipt"
import type { ScanDraft, ScanSource } from "@/domain/receipt"

export function ReceiptScanner({
  onRead,
  onCancel,
}: {
  onRead: (draft: ScanDraft) => void
  onCancel: () => void
}) {
  const [job, setJob] = useState<{ file: File; source: ScanSource }>()
  const [error, setError] = useState("")
  const [progress, setProgress] = useState<number>()
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  const chosenSource = useRef<ScanSource>("receipt")
  function choose(file: File | undefined, kind: ScanSource) {
    if (!file) return
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 12 * 1024 * 1024
    ) {
      setError("Choose a JPG, PNG or WebP image up to 12 MB.")
      return
    }
    setProgress(undefined)
    setError("")
    setJob({ file, source: kind })
  }
  useEffect(() => {
    if (!job) return
    const task = new AbortController()
    const fail = (message: string) => {
      if (task.signal.aborted) return
      task.abort()
      setError(message)
      setJob(undefined)
    }
    const timer = setTimeout(
      () =>
        fail(
          "This is taking too long. Try a smaller image or enter the details yourself."
        ),
      60000
    )
    async function scan({ file, source }: NonNullable<typeof job>) {
      try {
        const { readReceipt } = await import("./read-receipt")
        task.signal.throwIfAborted()
        const text = await readReceipt(file, task.signal, setProgress)
        task.signal.throwIfAborted()
        const draft = parseReceipt(text, source)
        if (!draft.amount && !draft.date && !draft.merchant) {
          fail("No details found. Try a clearer photo with the total in view.")
          return
        }
        onRead(draft)
      } catch {
        fail(
          navigator.onLine
            ? "Couldn’t read this image. Try another photo or enter the details yourself."
            : "Connect to the internet to load the scanner, or enter details yourself."
        )
      }
    }
    void scan(job)
    return () => {
      clearTimeout(timer)
      task.abort()
    }
  }, [job, onRead])

  return (
    <div className="grid gap-3 pb-3">
      <div className="grid justify-items-center gap-2 rounded-xl bg-muted p-5 text-center">
        <ReceiptTextIcon className="size-8 text-primary" aria-hidden />
        <p className="font-medium">
          {job
            ? progress === undefined
              ? "Preparing scanner…"
              : "Reading image…"
            : "Keep the total and date in view"}
        </p>
        {job && progress !== undefined && (
          <Progress aria-label="Reading progress" value={progress} />
        )}
        <p className="text-xs text-muted-foreground">
          Coin reads the image on this device. It won’t upload or save the
          photo.
        </p>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {!job && (
        <>
          <input
            ref={camera}
            hidden
            type="file"
            aria-label="Take receipt photo"
            accept="image/*"
            capture="environment"
            onChange={(e) => {
              choose(e.target.files?.[0], "receipt")
              e.target.value = ""
            }}
          />
          <input
            ref={gallery}
            hidden
            type="file"
            aria-label="Choose image"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              choose(e.target.files?.[0], chosenSource.current)
              e.target.value = ""
            }}
          />
          <Button
            type="button"
            className="h-11"
            onClick={() => camera.current?.click()}
          >
            <CameraIcon />
            Take photo
          </Button>
          <Button
            type="button"
            className="h-11"
            variant="outline"
            onClick={() => {
              chosenSource.current = "receipt"
              gallery.current?.click()
            }}
          >
            <ImageIcon />
            Choose receipt
          </Button>
          <Button
            type="button"
            className="h-11"
            variant="outline"
            onClick={() => {
              chosenSource.current = "screenshot"
              gallery.current?.click()
            }}
          >
            <SmartphoneIcon />
            Choose screenshot
          </Button>
        </>
      )}
      <Button variant="ghost" type="button" onClick={onCancel}>
        <XIcon />
        {job ? "Cancel scan" : "Enter manually"}
      </Button>
    </div>
  )
}
