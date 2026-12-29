import { describe, expect, it } from "vitest"
import {
  allowance,
  monthDate,
  nextPayday,
  simulate,
  spendingHistory,
  shiftDate,
  planSchema,
} from "./wellbeing"
import type { FinanceTransaction } from "./finance"

const start = "2026-01-09"
const plan = planSchema.parse({
  funds: 5000000,
  income: 0,
  start,
  initialNet: -20000,
  initialSpent: 20000,
  payday: 25,
  savings: 1000000,
  floor: 500000,
  showPace: true,
  showHabits: true,
  bills: [{ name: "Rent", day: 10, amount: 1500000, paid: false }],
})
function expense(amount: number, date = start): FinanceTransaction {
  return {
    id: date + amount,
    date,
    type: "expense",
    amount,
    categoryId: "food",
    note: "",
    createdAt: 0,
  }
}
const initial = expense(20000)
describe("pay cycle", () => {
  it("uses the confirmed balance, excludes future entries and never forecasts a salary credit", () => {
    const result = allowance(
      { ...plan, income: 9999999 },
      [initial, expense(999999, "2026-01-18")],
      start
    )!
    expect(result).toMatchObject({ daily: 125000, free: 2000000, days: 16 })
    expect(simulate(result, 800000, 105000)).toMatchObject({
      left: 1200000,
      daily: 75000,
      status: "Think twice",
    })
    expect(simulate(result, 2000001, 0).status).toBe("Over budget")
    expect(simulate(result, 20000, 50000).status).toBe("Comfortable")
  })
  it("debits today's allowance once and spreads the remainder tomorrow", () => {
    const rows = [initial, expense(50000)]
    expect(allowance(plan, rows, start)?.daily).toBe(75000)
    expect(allowance(plan, rows, shiftDate(start, 1))?.daily).toBe(130000)
    expect(allowance(plan, rows, "2026-01-25")).toBeNull()
  })
  it("supports short months and year boundaries", () => {
    expect(nextPayday("2024-01-31", 31)).toBe("2024-02-29")
    expect(nextPayday("2026-12-31", 31)).toBe("2027-01-31")
    expect(monthDate("2026-02", 31)).toBe("2026-02-28")
  })
  it("releases paid bills and reports shortfalls", () => {
    expect(allowance({ ...plan, funds: 100 }, [initial], start)?.daily).toBe(0)
    expect(
      allowance(
        { ...plan, bills: plan.bills.map((b) => ({ ...b, paid: true })) },
        [initial],
        start
      )?.reserved
    ).toBe(1500000)
  })
  it("uses calendar days and ignores future records in habit estimates", () => {
    const rows = [
      expense(1, shiftDate(start, -14)),
      expense(2, shiftDate(start, -9)),
      expense(2, shiftDate(start, -8)),
      expense(2, shiftDate(start, -7)),
      expense(70),
      expense(500, shiftDate(start, 1)),
    ]
    expect(spendingHistory(rows, start)).toMatchObject({
      daily: 10,
      quiet: 6,
      previous: 6,
      spike: { amount: 70 },
    })
  })
})
