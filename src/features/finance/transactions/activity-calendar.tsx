import { useMoneyDisplay } from "@/features/finance/money-display"
import { useState } from "react"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { summarizeLedger } from "@/domain/finance"
import type { FinanceTransaction } from "@/domain/finance"
import { dateKey } from "@/domain/period"
import { monthDate } from "@/domain/wellbeing"
import type { Plan } from "@/domain/wellbeing"
import { formatPeriodDate } from "../finance-view-types"

export function MonthSwitch({
  month,
  change,
  max,
}: {
  month: string
  change: (key: string) => void
  max?: string
}) {
  const label = new Date(month + "-01T00:00:00Z").toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })
  return (
    <div className="flex items-center justify-between gap-2">
      <Button
        aria-label="Previous month"
        size="icon"
        variant="outline"
        onClick={() => change(monthDate(month, 1, -1).slice(0, 7))}
      >
        <ChevronLeftIcon />
      </Button>
      <strong>{label}</strong>
      <Button
        aria-label="Next month"
        size="icon"
        disabled={!!max && month >= max}
        variant="outline"
        onClick={() => change(monthDate(month, 1, 1).slice(0, 7))}
      >
        <ChevronRightIcon />
      </Button>
    </div>
  )
}

export function ActivityCalendar({
  rows,
  plan,
  select,
  selected,
  add,
}: {
  rows: FinanceTransaction[]
  plan?: Plan | null
  select: (day: string) => void
  selected: string
  add?: (day: string) => void
}) {
  const { formatRupiah, formatCompactRupiah } = useMoneyDisplay()
  const today = dateKey(new Date())
  const [month, setMonth] = useState((selected || today).slice(0, 7))
  const offset = (new Date(month + "-01T00:00:00Z").getUTCDay() + 6) % 7
  const count = Number(monthDate(month, 31).slice(-2))
  const groups = new Map<string, FinanceTransaction[]>()
  for (const row of rows) {
    if (!row.date.startsWith(month)) continue
    const list = groups.get(row.date) ?? []
    list.push(row)
    groups.set(row.date, list)
  }
  const days = Array.from({ length: count }, (_, i) => {
    const key = monthDate(month, i + 1)
    const events =
      plan?.bills
        .filter((b) => monthDate(month, b.day) === key)
        .map((b) => b.name) ?? []
    if (plan && monthDate(month, plan.payday) === key) events.unshift("Payday")
    return { key, events, ...summarizeLedger(groups.get(key) ?? []) }
  })
  const peak = Math.max(1, ...days.map((d) => d.expenses))
  const active = days.find((d) => d.key === selected)
  const compact = (value: number) =>
    formatCompactRupiah(value).replace(/Rp|\s/g, "")
  return (
    <div className="grid min-w-0 gap-3">
      <MonthSwitch
        month={month}
        change={(m) => {
          setMonth(m)
          select(m === today.slice(0, 7) ? today : m + "-01")
        }}
      />
      <div className="grid grid-cols-7 gap-1 text-center text-xs">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
          <span key={d} className="text-muted-foreground">
            {d}
          </span>
        ))}
        {days.map((d, i) => (
          <button
            key={d.key}
            type="button"
            aria-label={d.key}
            aria-pressed={selected === d.key}
            title={d.events.join(", ")}
            onClick={() => select(d.key)}
            style={{
              gridColumnStart: i === 0 ? offset + 1 : undefined,
              backgroundColor: d.expenses
                ? "color-mix(in srgb, var(--destructive) " +
                  (6 + (24 * d.expenses) / peak) +
                  "%, transparent)"
                : undefined,
            }}
            className="relative flex min-h-14 min-w-0 flex-col items-center rounded-lg bg-muted/50 py-1 hover:bg-muted aria-pressed:ring-2 aria-pressed:ring-primary"
          >
            <span className={today === d.key ? "font-bold text-primary" : ""}>
              {i + 1}
            </span>
            {d.events.length > 0 && (
              <span className="absolute top-1 right-1 size-1 rounded-full bg-primary" />
            )}
            {d.income > 0 && (
              <span className="w-full truncate text-[10px] text-emerald-400">
                +{compact(d.income)}
              </span>
            )}
            {d.expenses > 0 && (
              <span className="w-full truncate text-[10px] text-red-300">
                −{compact(d.expenses)}
              </span>
            )}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Darker red marks higher spending.{" "}
        {plan && "Gold dots mark scheduled bills and payday."}
      </p>
      {active && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <b>{formatPeriodDate(selected)}</b>
            <p>
              +{formatRupiah(active.income)} · −{formatRupiah(active.expenses)}
            </p>
            <p className="break-all text-primary">
              {active.events.join(" · ")}
            </p>
          </div>
          {add && (
            <Button size="sm" variant="outline" onClick={() => add(selected)}>
              Add on this date
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
