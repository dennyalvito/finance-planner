import { useRef, useState } from "react"
import { Calendar } from "@/components/ui/calendar"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { dateFromKey, dateKey } from "./finance-view-types"
import type { DateRange } from "./finance-view-types"

function dayAt(x: number, y: number) {
  return document
    .elementFromPoint(x, y)
    ?.closest<HTMLButtonElement>("button[data-date]:enabled")?.dataset.date
}

function ordered(start: string, end: string) {
  return start <= end ? { from: start, to: end } : { from: end, to: start }
}

export function PeriodDateDialog({
  field,
  customRange,
  onFieldChange,
  onCustomRangeChange,
}: {
  field: "from" | "to" | null
  customRange: DateRange
  onFieldChange: (field: "from" | "to" | null) => void
  onCustomRangeChange: (range: DateRange) => void
}) {
  const today = new Date()
  const drag = useRef<{ id: number; start: string; moved: boolean } | null>(
    null
  )
  const [preview, setPreview] = useState<DateRange | null>(null)
  const range = preview ?? customRange
  const from = dateFromKey(range.from)
  const to = dateFromKey(range.to)
  function reset() {
    drag.current = null
    setPreview(null)
  }
  function close(next?: DateRange) {
    reset()
    if (next) onCustomRangeChange(next)
    onFieldChange(null)
  }
  return (
    <Dialog
      open={field !== null}
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent
        data-testid="period-date-dialog"
        className="w-auto max-w-[calc(100%-1.5rem)] gap-3"
      >
        <DialogHeader>
          <DialogTitle>
            {field === "to" ? "End date" : "Start date"}
          </DialogTitle>
          <DialogDescription>Tap a date or drag across days.</DialogDescription>
        </DialogHeader>
        <div
          data-vaul-no-drag=""
          className="select-none [&_button[data-date]]:touch-none"
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return
            const start = dayAt(e.clientX, e.clientY)
            if (start) drag.current = { id: e.pointerId, start, moved: false }
          }}
          onPointerMove={(e) => {
            const gesture = drag.current
            if (!gesture || gesture.id !== e.pointerId || !e.buttons) return
            const end = dayAt(e.clientX, e.clientY)
            if (!end || (!gesture.moved && end === gesture.start)) return
            if (!gesture.moved) {
              e.currentTarget.setPointerCapture(e.pointerId)
              gesture.moved = true
            }
            setPreview(ordered(gesture.start, end))
          }}
          onPointerUp={(e) => {
            const gesture = drag.current
            if (!gesture || gesture.id !== e.pointerId) return
            const end = dayAt(e.clientX, e.clientY)
            if (gesture.moved && end) close(ordered(gesture.start, end))
            else reset()
          }}
          onPointerCancel={reset}
          onLostPointerCapture={(e) => {
            if (e.target === e.currentTarget) reset()
          }}
        >
          <Calendar
            mode="range"
            selected={{ from: from ?? to, to: from ? to : undefined }}
            defaultMonth={
              dateFromKey(customRange[field ?? "from"]) ??
              dateFromKey(customRange.from) ??
              today
            }
            onSelect={(_, day) => {
              const key = dateKey(day)
              if (field === "from")
                close({
                  from: key,
                  to: customRange.to >= key ? customRange.to : "",
                })
              else if (field === "to") close(ordered(customRange.from, key))
            }}
            captionLayout="dropdown"
            startMonth={new Date(2000, 0, 1)}
            endMonth={today}
            disabled={{ after: today }}
            className="mx-auto"
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}
