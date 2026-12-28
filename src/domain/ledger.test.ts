import { describe, expect, it } from "vitest"
import { dateKey, getPeriodRange } from "@/domain/period"
import {
  planImport,
  transactionCsv,
  ledgerJson,
  transactionSchema,
  matchesTransaction,
} from "@/domain/ledger"
import type { FinanceSnapshot } from "@/data/finance-repository.types"
import type { FinanceTransaction } from "@/domain/finance"

const t: FinanceTransaction = {
  id: "guest-1",
  type: "expense",
  date: "2026-09-01",
  note: "Lunch",
  amount: 12000,
  merchant: "Cafe",
  categoryId: "food",
  createdAt: 0,
}
const budget = {
  id: "limit",
  amount: 300000,
  month: "2026-09",
  categoryId: "food",
  updatedAt: 0,
}
const account: FinanceSnapshot = {
  categories: [{ id: "food", type: "expense", name: "Food", isCustom: false }],
  transactions: [],
  budgets: [],
}

describe("ledger", () => {
  it("rejects invalid dates, unsafe IDR and unsupported sources", () => {
    for (const patch of [
      { date: "2026-02-29" },
      { amount: 0 },
      { amount: 0.1 },
      { amount: 2 ** 53 },
      { source: "unknown" },
    ]) {
      expect(transactionSchema.safeParse({ ...t, ...patch }).success).toBe(
        false
      )
    }
  })
  it("skips demos, mismatched categories, duplicate ids and budgets but keeps repeat purchases", () => {
    const result = planImport(
      {
        ...account,
        transactions: [
          t,
          t,
          { ...t, id: "guest-2" },
          { ...t, isDemo: true },
          { ...t, type: "income" },
        ],
        budgets: [budget],
      },
      { ...account, budgets: [budget] }
    )
    expect(result).toMatchObject({
      existing: 2,
      demos: 1,
      invalid: 1,
      plan: { budgets: [] },
    })
    expect(result.plan.transactions.map((row) => row.id)).toEqual([
      "guest-1",
      "guest-2",
    ])
  })
  it("recognizes already imported ids and source references", () => {
    const guest = {
      ...account,
      transactions: [t, { ...t, id: "second", reference: "R1" }],
    }
    const cloud = {
      ...account,
      transactions: [{ ...t, id: "cloud", reference: "R1", guestId: t.id }],
    }
    expect(planImport(guest, cloud).plan.transactions).toHaveLength(0)
  })
  it("exports spreadsheet-safe fields and isolates JSON from other workspaces", () => {
    const data = {
      ...account,
      transactions: [{ ...t, note: ' =1,"x"\nnew line' }],
      guest: { secret: "not exported" },
    }
    expect(transactionCsv(data)).toContain(`"' =1,""x""\nnew line"`)
    expect(JSON.parse(ledgerJson(data))).toEqual({
      ...account,
      transactions: data.transactions,
      currency: "IDR",
      version: 1,
    })
  })
  it("matches formatted amounts, notes, category and merchant", () => {
    for (const q of ["Rp 12.000", "lunch", "Food", "cAf"])
      expect(matchesTransaction(t, "Food", q)).toBe(true)
    expect(matchesTransaction(t, "Food", "2000")).toBe(false)
  })
  it("handles dates near midnight in Jakarta and Monday across a year", () => {
    const date = new Date("2024-12-31T18:30:00Z")
    expect(dateKey(date, "Asia/Jakarta")).toBe("2025-01-01")
    expect(
      getPeriodRange("week", { from: "", to: "" }, date, "Asia/Jakarta")
    ).toEqual({ from: "2024-12-30", to: "2025-01-05" })
    expect(getPeriodRange("month", { from: "", to: "" }, date, "UTC")).toEqual({
      from: "2024-12-01",
      to: "2024-12-31",
    })
  })
})
