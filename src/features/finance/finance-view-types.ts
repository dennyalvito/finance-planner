import type {
  PeriodPreset,
  DateRange,
  TransactionPeriod,
} from "@/domain/period"
import type { Budget, Category, FinanceTransaction } from "@/domain/finance"

export type {
  PeriodPreset,
  DateRange,
  TransactionPeriod,
} from "@/domain/period"
export { getPeriodRange, dateKey } from "@/domain/period"

export type CoinView =
  "overview" | "transactions" | "budgets" | "preferences" | "profile"

export type FinanceViewProps = {
  categories: Category[]
  transactions: FinanceTransaction[]
  budgets: Budget[]
}

export const periodOptions: Array<{ value: PeriodPreset; label: string }> = [
  { value: "day", label: "Today" },
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
  { value: "year", label: "This year" },
  { value: "custom", label: "Custom" },
]

export const transactionPeriodOptions: Array<{
  value: TransactionPeriod
  label: string
}> = [{ value: "all", label: "All dates" }, ...periodOptions]

export function dateFromKey(value: string) {
  if (!value) return undefined
  const [year, month, day] = value.split("-").map(Number)
  return new Date(year, month - 1, day)
}

export function formatPeriodDate(value: string) {
  const date = dateFromKey(value)
  if (!date) return "Select date"

  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

export function getPeriodLabel(period: PeriodPreset, range: DateRange) {
  if (period !== "custom") {
    return periodOptions.find((option) => option.value === period)?.label ?? ""
  }
  if (!range.from || !range.to) return "Custom period"

  const format = (date: string) =>
    new Date(`${date}T00:00:00`).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
    })

  return `${format(range.from)} – ${format(range.to)}`
}
