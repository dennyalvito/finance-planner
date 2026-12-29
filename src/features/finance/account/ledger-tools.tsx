import { useMoneyDisplay } from "@/features/finance/money-display"
import { useState } from "react"
import {
  CloudUploadIcon,
  FileJsonIcon,
  FileSpreadsheetIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardDescription,
  CardFooter,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogHeader,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog"
import { ledgerJson, transactionCsv, planImport } from "@/domain/ledger"
import { dateKey } from "@/features/finance/finance-view-types"
import type { useFinance } from "@/features/finance/use-finance"

function download(format: "csv" | "json", contents: string) {
  const csv = format === "csv"
  const file = new Blob([csv ? "\uFEFF" : "", contents], {
    type: csv ? "text/csv;charset=utf-8" : "application/json",
  })
  const link = document.createElement("a")
  link.href = URL.createObjectURL(file)
  link.download = `coin-${dateKey(new Date())}.${format}`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

type Workspace = ReturnType<typeof useFinance>

export function LedgerTools({ finance }: { finance: Workspace }) {
  const { formatRupiah } = useMoneyDisplay()
  const [review, setReview] = useState<ReturnType<typeof planImport>>()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const signedIn = finance.storage === "cloud"
  const blocked =
    !finance.canMutate || finance.isRefreshing || finance.isLoading
  const plan = review?.plan
  const count = finance.transactions.length
  const categories = new Map(finance.categories.map((c) => [c.id, c.name]))

  async function confirm() {
    if (!plan || blocked || busy) return
    setBusy(true)
    setFailed(false)
    try {
      const result = await finance.importGuest(plan)
      toast.success(
        `Imported ${result.transactions} transactions and ${result.budgets} budgets`
      )
      setReview(undefined)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Download data</CardTitle>
          <CardDescription>
            Keep these files private. They include all amounts, even when
            hidden.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <Button
            variant="outline"
            className="h-auto justify-start gap-3 py-3 text-left"
            disabled={finance.isLoading || !count}
            onClick={() => download("csv", transactionCsv(finance))}
          >
            <FileSpreadsheetIcon aria-hidden="true" />
            <span className="grid">
              <span>Transactions CSV</span>
              <span className="text-xs font-normal text-muted-foreground">
                {count} {count === 1 ? "transaction" : "transactions"}
              </span>
            </span>
          </Button>
          <Button
            variant="outline"
            className="h-auto justify-start gap-3 py-3 text-left"
            disabled={finance.isLoading}
            onClick={() => download("json", ledgerJson(finance))}
          >
            <FileJsonIcon aria-hidden="true" />
            <span className="grid">
              <span>Transactions & budgets (JSON)</span>
              <span className="text-xs font-normal text-muted-foreground">
                Includes categories. No daily budget.
              </span>
            </span>
          </Button>
        </CardContent>
        {signedIn && (
          <CardFooter>
            <Button
              variant="outline"
              disabled={blocked}
              onClick={() => {
                setFailed(false)
                setReview(planImport(finance.guest, finance))
              }}
            >
              <CloudUploadIcon data-icon="inline-start" />
              Import guest data
            </Button>
          </CardFooter>
        )}
      </Card>
      <Dialog
        open={!!review}
        onOpenChange={(open) => {
          if (!open && !busy) setReview(undefined)
        }}
      >
        {review && plan && (
          <DialogContent
            showCloseButton={!busy}
            className="max-h-[85svh] overflow-y-auto sm:max-w-md"
          >
            <DialogHeader>
              <DialogTitle>Import guest data?</DialogTitle>
              <DialogDescription>
                Copy transactions and budgets to your account. Your device keeps
                a copy. Existing budgets won’t change.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-2">
              <p className="font-medium">
                {plan.transactions.length} transactions · {plan.budgets.length}{" "}
                budgets
              </p>
              {review.existing + review.demos + review.invalid > 0 && (
                <p className="text-xs text-muted-foreground">
                  {review.existing} already saved · {review.demos} examples ·{" "}
                  {review.invalid} unsupported
                </p>
              )}
              <ul className="max-h-[36svh] divide-y overflow-auto">
                {plan.transactions.map((t) => (
                  <li
                    key={t.id}
                    className="flex items-center justify-between gap-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate">
                        {t.merchant || t.note || categories.get(t.categoryId)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {t.date} · {categories.get(t.categoryId)}
                      </p>
                    </div>
                    <span className="shrink-0 tabular-nums">
                      {t.type === "expense" ? "−" : "+"}
                      {formatRupiah(t.amount)}
                    </span>
                  </li>
                ))}
                {plan.budgets.map((b) => (
                  <li
                    key={b.month + b.categoryId}
                    className="flex justify-between gap-2 py-2"
                  >
                    <span>
                      {b.month} · {categories.get(b.categoryId)} limit
                    </span>
                    <span>{formatRupiah(b.amount)}</span>
                  </li>
                ))}
              </ul>
              {failed && (
                <p role="alert" className="text-destructive">
                  Check your connection and try again. We’ll skip anything
                  already imported.
                </p>
              )}
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline" disabled={busy}>
                  Cancel
                </Button>
              </DialogClose>
              <Button
                disabled={
                  blocked ||
                  busy ||
                  !(plan.transactions.length + plan.budgets.length)
                }
                onClick={() => void confirm()}
              >
                {busy ? "Importing…" : "Confirm import"}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </>
  )
}
