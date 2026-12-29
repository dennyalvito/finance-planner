import { useMoneyDisplay } from "@/features/finance/money-display"
import { useEffect, useState } from "react"
import {
  ArrowRightIcon,
  InfoIcon,
  SlidersHorizontalIcon,
  WalletIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Drawer,
  DrawerTrigger,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerClose,
} from "@/components/ui/drawer"
import { Progress } from "@/components/ui/progress"
import type { FinanceTransaction, Category } from "@/domain/finance"
import { dateKey } from "@/domain/period"
import {
  allowance,
  cycleLedger,
  planSchema,
  simulate,
  spendingHistory,
  nextPayday,
} from "@/domain/wellbeing"
import type { Plan } from "@/domain/wellbeing"
import { readPlan, writePlan } from "@/data/plan-repository"
import { formatPeriodDate } from "./finance-view-types"
import { formatIdrAmountInput, parseIdrAmount } from "./idr-amount"

export function usePlan(userId: string | undefined, online: boolean) {
  const [plan, setPlan] = useState<Plan | null>()
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [retry, setRetry] = useState(0)
  const [today, setToday] = useState(() => dateKey(new Date()))
  useEffect(() => {
    const refresh = () => setToday(dateKey(new Date()))
    const timer = setInterval(refresh, 30000)
    window.addEventListener("focus", refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener("focus", refresh)
    }
  }, [])
  useEffect(() => {
    if (userId && !online) return
    let active = true
    setFailed(false)
    void readPlan(userId)
      .then((value) => {
        if (active) setPlan(value)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [userId, online, retry])
  async function save(value: Plan | null) {
    if (busy || (userId && !online)) return false
    setBusy(true)
    try {
      await writePlan(value, userId)
      setPlan(value)
      return true
    } catch {
      toast.error("Couldn’t save your daily budget. Try again.")
      return false
    } finally {
      setBusy(false)
    }
  }
  return {
    plan,
    failed,
    busy,
    today,
    save,
    reload: () => setRetry((v) => v + 1),
  }
}

type State = ReturnType<typeof usePlan>
type Props = {
  state: State
  rows: FinanceTransaction[]
  categories: Category[]
  canMutate: boolean
  purchase: (amount: number, note: string) => void
}
function Money({
  label,
  value,
  change,
  required = false,
}: {
  label: string
  value: number
  change: (v: number) => void
  required?: boolean
}) {
  return (
    <Field className="min-w-0 gap-1">
      <FieldLabel className="flex-col items-start">
        {label}
        <Input
          inputMode="numeric"
          placeholder="0"
          required={required}
          value={value < 0 ? "" : formatIdrAmountInput(String(value))}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            const raw = e.target.value.replace(/\D/g, "")
            if (raw.length <= 16) change(raw ? parseIdrAmount(raw) : -1)
          }}
        />
      </FieldLabel>
    </Field>
  )
}
function Day({
  label,
  value,
  change,
}: {
  label: string
  value: number
  change: (v: number) => void
}) {
  return (
    <Field>
      <FieldLabel className="flex-col items-start">
        {label}
        <Input
          type="number"
          inputMode="numeric"
          required
          min={1}
          max={31}
          value={value || ""}
          onChange={(e) => change(Number(e.target.value))}
        />
      </FieldLabel>
    </Field>
  )
}

function Setup({
  state,
  rows,
  done,
}: {
  state: State
  rows: FinanceTransaction[]
  done: () => void
}) {
  const { today, plan, busy } = state
  const current = plan && allowance(plan, rows, today)
  const [draft, set] = useState<Plan>(() => ({
    start: today,
    initialNet: 0,
    initialSpent: 0,
    payday: 25,
    income: 0,
    floor: 0,
    savings: 0,
    bills: [],
    showHabits: true,
    showPace: true,
    ...plan,
    funds: current?.funds ?? -1,
    ...(plan && !current
      ? { bills: plan.bills.map((b) => ({ ...b, paid: false })) }
      : {}),
  }))
  const [error, setError] = useState("")
  const [remove, setRemove] = useState(false)
  const amounts = [
    ["funds", "Money I have"],
    ["income", "Monthly income"],
    ["savings", "Savings"],
    ["floor", "Keep at least"],
  ] as const
  function bill(index: number, patch: Partial<Plan["bills"][number]>) {
    set({
      ...draft,
      bills: draft.bills.map((b, i) => (index === i ? { ...b, ...patch } : b)),
    })
  }
  async function submit() {
    const reset =
      !current || draft.funds !== current.funds || draft.payday !== plan.payday
    const ledger = cycleLedger(rows, today, today)
    const result = planSchema.safeParse({
      ...draft,
      income: Math.max(0, draft.income),
      floor: Math.max(0, draft.floor),
      savings: Math.max(0, draft.savings),
      ...(reset
        ? {
            start: today,
            initialNet: ledger.net,
            initialSpent: ledger.expenses,
          }
        : {}),
    })
    if (!result.success) {
      setError("Check your balance, dates and bill amounts. Use whole rupiah.")
      return
    }
    try {
      allowance(result.data, rows, today)
    } catch {
      setError("Total too large. Check the amounts.")
      return
    }
    if (await state.save(result.data)) done()
  }
  return (
    <form
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <FieldGroup className="grid grid-cols-2 gap-4">
        {amounts.map(([key, label]) => (
          <Money
            key={key}
            label={label}
            required={key === "funds"}
            value={draft[key]}
            change={(v) => set({ ...draft, [key]: v })}
          />
        ))}
        <Day
          label="Payday (1–31)"
          value={draft.payday}
          change={(v) => set({ ...draft, payday: v })}
        />
        <p className="self-end text-xs text-muted-foreground">
          Next payday
          <br />
          <strong className="text-sm text-foreground">
            {draft.payday > 0 && draft.payday <= 31
              ? formatPeriodDate(nextPayday(today, draft.payday))
              : "—"}
          </strong>
        </p>
      </FieldGroup>
      <p className="text-xs text-muted-foreground">
        Changing your balance or payday resets your daily budget.
      </p>
      <div className="grid gap-3">
        <div className="flex items-center justify-between">
          <strong className="text-sm">Bills</strong>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={draft.bills.length >= 40}
            onClick={() =>
              set({
                ...draft,
                bills: [
                  ...draft.bills,
                  {
                    name: "",
                    day: Number(today.slice(-2)),
                    amount: -1,
                    paid: false,
                  },
                ],
              })
            }
          >
            Add bill
          </Button>
        </div>
        {draft.bills.map((b, i) => (
          <div key={i} className="grid gap-2 rounded-xl bg-muted p-3">
            <Input
              required
              aria-label="Bill name"
              placeholder="Rent, internet…"
              maxLength={60}
              value={b.name}
              onChange={(e) => bill(i, { name: e.target.value })}
            />
            <div className="grid grid-cols-[2fr_1fr] gap-3">
              <Money
                label="Bill amount"
                required
                value={b.amount}
                change={(amount) => bill(i, { amount })}
              />
              <Day
                label="Due day"
                value={b.day}
                change={(day) => bill(i, { day })}
              />
            </div>
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={b.paid}
                  onChange={(e) => bill(i, { paid: e.target.checked })}
                />
                Paid this cycle
              </label>
              <Button
                variant="ghost"
                type="button"
                size="sm"
                onClick={() =>
                  set({
                    ...draft,
                    bills: draft.bills.filter((_, j) => j !== i),
                  })
                }
              >
                Remove
              </Button>
            </div>
          </div>
        ))}
        {draft.bills.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Record each bill as an expense, then mark it paid here. Bills repeat
            next month.
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        {(["showPace", "showHabits"] as const).map((k) => (
          <label key={k} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={draft[k]}
              onChange={(e) => set({ ...draft, [k]: e.target.checked })}
            />
            {k === "showPace" ? "Spending progress" : "Weekly summary"}
          </label>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button disabled={busy}>Save budget</Button>
      {plan && (
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={async () => {
            if (!remove) setRemove(true)
            else if (await state.save(null)) done()
          }}
        >
          {remove ? "Remove budget and saved purchase" : "Remove daily budget"}
        </Button>
      )}
    </form>
  )
}

function CheckPurchase({
  state,
  rows,
  done,
  purchase,
  canMutate,
}: Omit<Props, "categories"> & { done: () => void }) {
  const { formatRupiah: rp } = useMoneyDisplay()
  const { plan, today } = state
  const [price, setPrice] = useState(plan?.wish?.amount ?? -1)
  const [name, setName] = useState(plan?.wish?.name ?? "")
  const a = plan && allowance(plan, rows, today)
  if (!a) return <p>Update your daily budget first.</p>
  const history = spendingHistory(rows, today)
  const result =
    price > 0 && Number.isSafeInteger(price)
      ? simulate(a, price, history.daily)
      : null
  return (
    <div className="grid gap-4">
      <Money label="Purchase price" value={price} change={setPrice} />
      <Input
        aria-label="Purchase name"
        placeholder="What are you buying?"
        maxLength={60}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      {result && (
        <div className="grid gap-2 rounded-xl bg-muted p-4 text-sm">
          <strong className="text-xl">{result.status}</strong>
          <span>{result.left < 0 ? "Short by" : "Left until payday"}</span>
          <b className="text-2xl">{rp(Math.abs(result.left))}</b>
          <span>
            Per day · {rp(Math.floor(Math.max(a.free, 0) / a.days))} →{" "}
            {rp(result.daily)}
          </span>
          <span className="text-muted-foreground">
            {result.left < 0
              ? "You’d need money you set aside."
              : price > a.daily
                ? "That’s over today’s budget."
                : result.daily < history.daily
                  ? "You’d need to spend less each day."
                  : "Fits today’s budget."}
          </span>
        </div>
      )}
      <Button
        disabled={!result || !canMutate}
        onClick={() => {
          done()
          purchase(price, name)
        }}
      >
        Add expense <ArrowRightIcon />
      </Button>
      <Button
        variant="outline"
        disabled={!result || !canMutate || state.busy}
        onClick={async () => {
          if (await state.save({ ...plan, wish: { name, amount: price } }))
            done()
        }}
      >
        Save for later
      </Button>
      {plan.wish && (
        <Button
          variant="ghost"
          disabled={!canMutate || state.busy}
          onClick={async () => {
            if (await state.save({ ...plan, wish: undefined })) done()
          }}
        >
          Clear saved purchase
        </Button>
      )}
    </div>
  )
}
export function SpendingPlan(props: Props) {
  const { formatRupiah: rp, hidden } = useMoneyDisplay()
  const { state, rows, categories, canMutate } = props
  const { plan, today } = state
  const [panel, open] = useState<"setup" | "check">()
  const done = () => open(undefined)
  if (state.failed)
    return (
      <Button variant="outline" onClick={state.reload}>
        Reload daily budget
      </Button>
    )
  if (plan === undefined) return null
  let a
  try {
    a = plan && allowance(plan, rows, today)
  } catch {
    return <p>Amount too large. Check your transactions.</p>
  }
  const history = spendingHistory(rows, today)
  const projected = a ? a.free - history.daily * (a.days - 1) : 0
  const spike = history.spike
  const health = a
    ? Math.max(0, 100 - Math.max(0, a.pace - a.elapsed) - (a.free < 0 ? 50 : 0))
    : 0
  return (
    <>
      <Card className="overflow-hidden border-primary/25 bg-gradient-to-br from-primary/10 via-card to-card">
        <CardContent>
          {a && plan ? (
            <div className="grid gap-3 lg:grid-cols-[1.1fr_1fr]">
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <WalletIcon className="size-4 text-primary" />
                    Left today
                    <Drawer>
                      <DrawerTrigger asChild>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label="How is this calculated?"
                        >
                          <InfoIcon />
                        </Button>
                      </DrawerTrigger>
                      <DrawerContent className="mx-auto max-w-md">
                        <DrawerHeader>
                          <DrawerTitle>How much can I spend today?</DrawerTitle>
                          <DrawerDescription>
                            Based on your balance and the transactions you’ve
                            added since {formatPeriodDate(plan.start)}.
                          </DrawerDescription>
                        </DrawerHeader>
                        <div
                          className="grid gap-3 overflow-y-auto px-4 pb-4"
                          data-vaul-no-drag
                        >
                          <dl className="grid grid-cols-[1fr_auto] gap-2 text-sm tabular-nums [&_dd]:text-right">
                            <dt>Starting balance</dt>
                            <dd>{rp(plan.funds)}</dd>
                            <dt>Estimated balance now</dt>
                            <dd>{rp(a.funds)}</dd>
                            <dt>Savings</dt>
                            <dd>{rp(plan.savings)}</dd>
                            <dt>Keep at least</dt>
                            <dd>{rp(plan.floor)}</dd>
                            {a.bills.map((b, i) => (
                              <div
                                key={i}
                                className="col-span-2 flex justify-between gap-2"
                              >
                                <dt className="min-w-0 break-words">
                                  {b.name} · {formatPeriodDate(b.date)}
                                  {b.paid
                                    ? " · Paid"
                                    : b.date < today
                                      ? " · Overdue"
                                      : ""}
                                </dt>
                                <dd className="shrink-0">{rp(b.amount)}</dd>
                              </div>
                            ))}
                            <dt className="font-medium">Total set aside</dt>
                            <dd>{rp(a.reserved)}</dd>
                            <dt>Spent from today’s budget</dt>
                            <dd>{rp(a.spentToday)}</dd>
                            <dt className="font-semibold">Left today</dt>
                            <dd className="font-semibold">{rp(a.daily)}</dd>
                          </dl>
                          <p className="text-sm text-muted-foreground">
                            We set aside savings, unpaid bills due before payday
                            and the amount you want to keep. We divide the rest
                            across the {a.days} {a.days === 1 ? "day" : "days"}{" "}
                            before payday on {formatPeriodDate(a.end)}, then
                            subtract today’s spending.
                          </p>
                          {plan.income > 0 && (
                            <p>
                              Savings goal ·{" "}
                              {Math.round((plan.savings / plan.income) * 100)}%
                              of monthly income
                            </p>
                          )}
                          <DrawerClose asChild>
                            <Button variant="outline">Done</Button>
                          </DrawerClose>
                        </div>
                      </DrawerContent>
                    </Drawer>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={hidden || !canMutate}
                    onClick={() => open("setup")}
                  >
                    <SlidersHorizontalIcon />
                    Edit budget
                  </Button>
                </div>
                <strong
                  className="text-3xl tracking-tight text-primary tabular-nums"
                  data-testid="daily-allowance"
                >
                  {rp(a.daily)}
                </strong>
                <p className="text-sm">
                  {a.free < 0 ? (
                    <strong className="text-destructive">
                      Short by {rp(-a.free)}
                    </strong>
                  ) : (
                    <>
                      <b>{rp(a.free)}</b> until payday
                    </>
                  )}{" "}
                  · {a.days} {a.days === 1 ? "day" : "days"} left
                </p>
                <Button
                  className="mt-auto"
                  disabled={hidden}
                  onClick={() => open("check")}
                >
                  Can I afford it? <ArrowRightIcon />
                </Button>
                {plan.wish && (
                  <button
                    className="truncate text-left text-sm underline"
                    disabled={hidden}
                    onClick={() => open("check")}
                  >
                    Saved · {plan.wish.name || "Purchase"} ·{" "}
                    {rp(plan.wish.amount)}
                  </button>
                )}
              </div>
              <div className="grid content-start gap-3 text-sm empty:hidden">
                {plan.showPace && (
                  <details>
                    <summary className="cursor-pointer font-medium">
                      {a.free < 0
                        ? "Not enough for bills and savings"
                        : a.pace > a.elapsed
                          ? "Spending faster than planned"
                          : "Spending on track"}
                    </summary>
                    <div className="grid gap-2 pt-2 text-xs text-muted-foreground">
                      <p>
                        {a.pace}% spent · {a.elapsed}% of the way to payday
                      </p>
                      <Progress value={a.pace} aria-label="Budget spent" />
                      <p>
                        Plan score {health}/100 · You lose one point per
                        percentage point spent ahead of schedule, including paid
                        bills, and 50 if you can’t cover what you set aside.
                      </p>
                    </div>
                  </details>
                )}
                {plan.showHabits && (
                  <details className="border-t pt-3 text-xs text-muted-foreground [&_p]:mt-1">
                    <summary className="cursor-pointer text-sm font-medium text-foreground">
                      Last 7 days · {rp(history.spent)}
                    </summary>
                    <p>
                      {history.comparable && history.previous > 0
                        ? Math.round(
                            (history.spent / history.previous - 1) * 100
                          ) + "% change vs prior week · "
                        : ""}
                      {history.quiet} of {history.tracked} days without recorded
                      expenses
                    </p>
                    {spike && (
                      <p>
                        Unusually high ·{" "}
                        {spike.merchant ||
                          categories.find((c) => c.id === spike.categoryId)
                            ?.name}{" "}
                        {rp(spike.amount)} is at least twice last week’s average
                        purchase.
                      </p>
                    )}
                    {history.tracked >= 3 && (
                      <p>
                        At {rp(history.daily)} a day, you’d have {rp(projected)}{" "}
                        left before payday.{" "}
                        {projected < 0
                          ? "Aim to spend at most " + rp(a.daily) + " today."
                          : ""}
                      </p>
                    )}
                  </details>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-semibold">
                  {plan
                    ? "How much do you have now?"
                    : "How much can I spend today?"}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {plan
                    ? "Use what you have now, even if payday is late."
                    : "Set aside bills and savings first."}
                </p>
              </div>
              <Button
                disabled={hidden || !canMutate}
                onClick={() => open("setup")}
              >
                <WalletIcon />
                {plan ? "Update daily budget" : "Set up daily budget"}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
      <Dialog
        open={!!panel}
        onOpenChange={(v) => {
          if (!v && !state.busy) done()
        }}
      >
        <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {panel === "setup" ? "Daily budget" : "Can I afford it?"}
            </DialogTitle>
            <DialogDescription>
              {panel === "setup"
                ? "Enter what you have today. Coin won’t add your salary automatically."
                : "Checking a price won’t add a transaction."}
            </DialogDescription>
          </DialogHeader>
          {panel === "setup" && canMutate && (
            <Setup state={state} rows={rows} done={done} />
          )}
          {panel === "check" && <CheckPurchase {...props} done={done} />}
        </DialogContent>
      </Dialog>
    </>
  )
}
