import type { DateRange } from "./period"

export type TransactionType = "income" | "expense"

export type Category = {
  id: string
  name: string
  type: TransactionType
  isCustom: boolean
}

export type FinanceTransaction = {
  id: string
  type: TransactionType
  amount: number
  categoryId: string
  date: string
  note: string
  createdAt: number
  isDemo?: boolean
  guestId?: string
  merchant?: string
  reference?: string
  source?: "manual" | "email" | "receipt" | "screenshot" | "csv" | "recurring"
}

export type NewTransaction = Omit<
  FinanceTransaction,
  "id" | "createdAt" | "isDemo" | "guestId"
>

export type Budget = {
  id: string
  categoryId: string
  amount: number
  month: string
  updatedAt: number
}

export type LedgerSummary = {
  income: number
  expenses: number
  net: number
  savingsRate: number
}

export type CashFlowPoint = {
  key: string
  label: string
  income: number
  expense: number
}

export type CategorySpending = {
  categoryId: string
  name: string
  value: number
}

export type CategoryCashFlow = CategorySpending & {
  type: TransactionType
}

export function formatRupiah(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value)
}

export function formatCompactRupiah(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value)
}

export function summarizeLedger(
  transactions: FinanceTransaction[]
): LedgerSummary {
  const income = transactions.reduce(
    (total, transaction) =>
      transaction.type === "income" ? total + transaction.amount : total,
    0
  )
  const expenses = transactions.reduce(
    (total, transaction) =>
      transaction.type === "expense" ? total + transaction.amount : total,
    0
  )

  return {
    income,
    expenses,
    net: income - expenses,
    savingsRate: income > 0 ? ((income - expenses) / income) * 100 : 0,
  }
}

export function monthKey(date: Date | string) {
  if (typeof date === "string") return date.slice(0, 7)
  const value = date
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}`
}

export function buildCashFlowSeries(
  transactions: FinanceTransaction[],
  { from, to }: DateRange
): CashFlowPoint[] {
  const cursor = new Date(from)
  const end = new Date(to)
  const daily = end.getTime() - cursor.getTime() < 62 * 86400000
  const keyLength = daily ? 10 : 7
  const labels = new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC",
    month: "short",
    day: daily ? "numeric" : undefined,
    year: from.slice(0, 4) !== to.slice(0, 4) ? "2-digit" : undefined,
  })
  const points = new Map<string, CashFlowPoint>()
  if (!daily) cursor.setUTCDate(1)
  while (cursor <= end) {
    const key = cursor.toISOString().slice(0, keyLength)
    points.set(key, {
      key,
      label: labels.format(cursor),
      income: 0,
      expense: 0,
    })
    if (daily) cursor.setUTCDate(cursor.getUTCDate() + 1)
    else cursor.setUTCMonth(cursor.getUTCMonth() + 1)
  }
  for (const transaction of transactions) {
    if (transaction.date < from || transaction.date > to) continue
    const point = points.get(transaction.date.slice(0, keyLength))
    if (point) point[transaction.type] += transaction.amount
  }
  return Array.from(points.values())
}

export function buildCategorySpending(
  transactions: FinanceTransaction[],
  categories: Category[]
): CategorySpending[] {
  const totals = new Map<string, number>()

  for (const transaction of transactions) {
    if (transaction.type !== "expense") continue
    totals.set(
      transaction.categoryId,
      (totals.get(transaction.categoryId) ?? 0) + transaction.amount
    )
  }

  return [...totals.entries()]
    .map(([categoryId, value]) => ({
      categoryId,
      name:
        categories.find((category) => category.id === categoryId)?.name ??
        "Other",
      value,
    }))
    .sort((left, right) => right.value - left.value)
}

export function buildCategoryCashFlow(
  transactions: FinanceTransaction[],
  categories: Category[]
): CategoryCashFlow[] {
  const totals = new Map<
    string,
    { categoryId: string; type: TransactionType; value: number }
  >()

  for (const transaction of transactions) {
    const key = `${transaction.type}:${transaction.categoryId}`
    const current = totals.get(key)
    totals.set(key, {
      categoryId: transaction.categoryId,
      type: transaction.type,
      value: (current?.value ?? 0) + transaction.amount,
    })
  }

  return [...totals.values()]
    .map((item) => ({
      ...item,
      name:
        categories.find((category) => category.id === item.categoryId)?.name ??
        "Other",
    }))
    .sort((left, right) => right.value - left.value)
}

export function calculateBudgetProgress(
  transactions: FinanceTransaction[],
  budgets: Budget[],
  month = monthKey(new Date())
) {
  const activeBudgets = budgets.filter((budget) => budget.month === month)
  const categoryIds = new Set(activeBudgets.map((budget) => budget.categoryId))
  const limit = activeBudgets.reduce(
    (total, budget) => total + budget.amount,
    0
  )
  const spent = transactions.reduce((total, transaction) => {
    const belongsToBudget =
      transaction.type === "expense" &&
      monthKey(transaction.date) === month &&
      categoryIds.has(transaction.categoryId)
    return belongsToBudget ? total + transaction.amount : total
  }, 0)

  return {
    limit,
    spent,
    remaining: Math.max(limit - spent, 0),
    percentage: limit > 0 ? Math.min((spent / limit) * 100, 100) : 0,
    configured: activeBudgets.length > 0,
  }
}
