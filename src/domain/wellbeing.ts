import { z } from "zod"
import { summarizeLedger } from "./finance"
import type { FinanceTransaction } from "./finance"

const money = z.number().int().nonnegative()
const day = z.number().int().min(1).max(31)
export const planSchema = z.object({
  start: z.iso.date(),
  funds: money,
  payday: day,
  income: money,
  savings: money,
  floor: money,
  initialNet: z.number().int(),
  initialSpent: money,
  bills: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(60),
        amount: money.positive(),
        day,
        paid: z.boolean(),
      })
    )
    .max(40),
  wish: z
    .object({ name: z.string().max(60), amount: money.positive() })
    .optional(),
  showHabits: z.boolean(),
  showPace: z.boolean(),
})
export type Plan = z.infer<typeof planSchema>

export function shiftDate(key: string, days: number) {
  const d = new Date(key + "T00:00:00Z")
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
export function monthDate(month: string, dayOfMonth: number, offset = 0) {
  const [y, m] = month.split("-").map(Number)
  const last = new Date(Date.UTC(y, m + offset, 0))
  last.setUTCDate(Math.min(dayOfMonth, last.getUTCDate()))
  return last.toISOString().slice(0, 10)
}
export function nextPayday(start: string, payday: number) {
  const same = monthDate(start, payday)
  return same > start ? same : monthDate(start, payday, 1)
}
function daysBetween(from: string, to: string) {
  return (Date.parse(to) - Date.parse(from)) / 86400000
}

export function cycleLedger(
  rows: FinanceTransaction[],
  start: string,
  today: string
) {
  return summarizeLedger(
    rows.filter((t) => !t.isDemo && t.date >= start && t.date <= today)
  )
}

export function allowance(p: Plan, rows: FinanceTransaction[], today: string) {
  const end = nextPayday(p.start, p.payday)
  if (today >= end || today < p.start) return null
  const days = daysBetween(today, end)
  const ledger = cycleLedger(rows, p.start, today)
  const spentToday =
    cycleLedger(rows, today, today).expenses -
    (today === p.start ? p.initialSpent : 0)
  const funds = p.funds + (ledger.net - p.initialNet)
  const bills = p.bills.flatMap((b) => {
    const due = monthDate(p.start, b.day)
    const date = due < p.start ? monthDate(p.start, b.day, 1) : due
    return date < end ? [{ ...b, date }] : []
  })
  const reserved = bills.reduce(
    (sum, b) => sum + (b.paid ? 0 : b.amount),
    p.savings + p.floor
  )
  const free = funds - reserved
  const daily = Math.max(0, Math.floor((free + spentToday) / days) - spentToday)
  const spent = Math.max(0, ledger.expenses - p.initialSpent)
  const remaining = Math.max(0, free)
  const pace =
    spent + remaining > 0 ? Math.round((100 * spent) / (spent + remaining)) : 0
  const elapsed = Math.round(
    (100 * (daysBetween(p.start, today) + 1)) / daysBetween(p.start, end)
  )
  if (
    ![
      funds,
      free,
      reserved,
      daily,
      spent,
      ledger.expenses,
      ledger.income,
    ].every(Number.isSafeInteger)
  )
    throw new Error("Amount outside supported range")
  return {
    end,
    days,
    bills,
    reserved,
    free,
    funds,
    daily: Math.min(remaining, daily),
    pace,
    elapsed,
    spentToday,
  }
}
export function spendingHistory(rows: FinanceTransaction[], today: string) {
  const since = shiftDate(today, -6)
  const before = shiftDate(today, -13)
  const expenses = rows.filter(
    (t) => !t.isDemo && t.type === "expense" && t.date <= today
  )
  const week = expenses.filter((t) => t.date >= since)
  const prior = expenses.filter((t) => t.date >= before && t.date < since)
  const spent = summarizeLedger(week).expenses
  const previous = summarizeLedger(prior).expenses
  const first = rows.reduce(
    (d, t) => (!t.isDemo && t.date < d ? t.date : d),
    today
  )
  const tracked = Math.min(7, daysBetween(first, today) + 1)
  const daily = Math.ceil(spent / tracked)
  const quiet = tracked - new Set(week.map((t) => t.date)).size
  const largest = week.reduce<FinanceTransaction | undefined>(
    (best, t) => (!best || best.amount < t.amount ? t : best),
    undefined
  )
  const spike =
    largest &&
    prior.length >= 3 &&
    largest.amount >= (2 * previous) / prior.length
      ? largest
      : undefined
  return {
    spent,
    previous,
    daily,
    quiet,
    tracked,
    spike,
    comparable: first <= before,
  }
}
export function simulate(
  plan: NonNullable<ReturnType<typeof allowance>>,
  price: number,
  average: number
) {
  const left = plan.free - price
  const daily = Math.max(0, Math.floor(left / plan.days))
  const status =
    left < 0
      ? "Over budget"
      : daily < average || price > plan.daily
        ? "Think twice"
        : "Comfortable"
  return { left, daily, status }
}
