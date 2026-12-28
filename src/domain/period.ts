export type PeriodPreset = "day" | "week" | "month" | "year" | "custom"
export type TransactionPeriod = "all" | PeriodPreset

export type DateRange = {
  from: string
  to: string
}

export function dateKey(date: Date, timeZone?: string) {
  if (timeZone) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date)
    const values = Object.fromEntries(
      parts.map(({ type, value }) => [type, value])
    )
    return [values.year, values.month, values.day].join("-")
  }
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-")
}

export function getPeriodRange(
  period: PeriodPreset,
  customRange: DateRange,
  now = new Date(),
  timeZone?: string
): DateRange {
  if (period === "custom" && customRange.from && customRange.to) {
    return customRange
  }
  if (period === "custom") period = "month"

  const from = new Date(dateKey(now, timeZone) + "T12:00:00Z")
  const to = new Date(from)

  if (period === "week") {
    const mondayOffset = (from.getUTCDay() + 6) % 7
    from.setUTCDate(from.getUTCDate() - mondayOffset)
    to.setUTCDate(to.getUTCDate() - mondayOffset + 6)
  } else if (period === "month") {
    from.setUTCDate(1)
    to.setUTCMonth(to.getUTCMonth() + 1, 0)
  } else if (period === "year") {
    from.setUTCMonth(0, 1)
    to.setUTCMonth(11, 31)
  }

  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  }
}
