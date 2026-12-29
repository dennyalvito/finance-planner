import { AmountsHidden } from "./money-display"
import { SpendingPlan, usePlan } from "./spending-plan"
import { EyeIcon, EyeOffIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react"
import type { ReactNode } from "react"
import { Outlet, useLocation } from "@tanstack/react-router"
import { toast } from "sonner"

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import type {
  NewTransaction,
  Category,
  FinanceTransaction,
} from "@/domain/finance"
import { useAuth } from "@/features/auth/auth-provider"
import { SignInDialog } from "@/features/auth/sign-in-dialog"
import {
  AppHeader,
  CoinSidebar,
  getView,
  MobileDock,
} from "@/features/finance/account/account-navigation"
import {
  BudgetsView,
  PreferencesView,
  ProfileView,
} from "@/features/finance/account/account-views"
import { BudgetDialog } from "@/features/finance/budget-dialog"
import { CloudWorkspaceStatus } from "@/features/finance/cloud-workspace-status"
import type {
  DateRange,
  PeriodPreset,
} from "@/features/finance/finance-view-types"
import { OverviewView } from "@/features/finance/overview/overview-view"
import { TransactionDialog } from "@/features/finance/transaction-dialog"
import { TransactionsView } from "@/features/finance/transactions/transaction-history"
import { useFinance } from "@/features/finance/use-finance"

type Preset = Partial<NewTransaction>
type CoinAppContextValue = ReturnType<typeof useFinance> & {
  planState: ReturnType<typeof usePlan>
  openBudget: (categoryId?: string) => void
  openSignIn: () => void
  openTransaction: (transaction?: FinanceTransaction, preset?: Preset) => void
  overviewCustomRange: DateRange
  overviewPeriod: PeriodPreset
  overviewPeriodOpen: boolean
  setOverviewCustomRange: (range: DateRange) => void
  setOverviewPeriod: (period: PeriodPreset) => void
  setOverviewPeriodOpen: (open: boolean) => void
  requestSignOut: () => void
}

type TransactionOverlayContextValue = {
  openTransaction: (transaction?: FinanceTransaction, preset?: Preset) => void
}

const CoinAppContext = createContext<CoinAppContextValue | null>(null)
const TransactionOverlayContext =
  createContext<TransactionOverlayContextValue | null>(null)

function useCoinApp() {
  const context = useContext(CoinAppContext)

  if (!context) {
    throw new Error("Coin route pages must render inside CoinApp.")
  }

  return context
}

function useTransactionOverlay() {
  const context = useContext(TransactionOverlayContext)

  if (!context) {
    throw new Error(
      "Transaction actions must render inside TransactionOverlayProvider."
    )
  }

  return context
}

function TransactionOverlayProvider({
  categories,
  rows,
  children,
  disabled,
  onCreateCategory,
  onAdd,
  onUpdate,
}: {
  categories: Category[]
  rows: FinanceTransaction[]
  children: ReactNode
  disabled: boolean
  onCreateCategory: (
    name: string,
    type: FinanceTransaction["type"]
  ) => Promise<Category>
  onAdd: ReturnType<typeof useFinance>["addTransaction"]
  onUpdate: ReturnType<typeof useFinance>["updateTransaction"]
}) {
  const [open, setOpen] = useState(false)
  const [preset, setPreset] = useState<Preset>()
  const [transaction, setTransaction] = useState<FinanceTransaction>()
  const openTransaction = useCallback(
    (nextTransaction?: FinanceTransaction, initial?: Preset) => {
      setPreset(initial)
      setTransaction(nextTransaction)
      setOpen(true)
    },
    []
  )
  const handleOpenChange = useCallback((nextOpen: boolean) => {
    setOpen(nextOpen)
    if (!nextOpen) setTransaction(undefined)
  }, [])
  const handleSubmit = useCallback(
    (draft: Parameters<typeof onAdd>[0]) =>
      transaction ? onUpdate(transaction.id, draft) : onAdd(draft),
    [onAdd, onUpdate, transaction]
  )
  const value = useMemo(() => ({ openTransaction }), [openTransaction])

  return (
    <TransactionOverlayContext.Provider value={value}>
      {children}
      <TransactionDialog
        open={open}
        onOpenChange={handleOpenChange}
        categories={categories}
        transaction={transaction}
        preset={preset}
        rows={rows}
        disabled={disabled}
        onCreateCategory={onCreateCategory}
        onSubmit={handleSubmit}
      />
    </TransactionOverlayContext.Provider>
  )
}

export function CoinApp() {
  const finance = useFinance()
  const auth = useAuth()

  return (
    <TransactionOverlayProvider
      key={auth.user?.id ?? auth.status}
      rows={finance.transactions}
      categories={finance.categories}
      disabled={!finance.canMutate}
      onCreateCategory={finance.createCategory}
      onAdd={finance.addTransaction}
      onUpdate={finance.updateTransaction}
    >
      <CoinAppShell finance={finance} />
    </TransactionOverlayProvider>
  )
}

function CoinAppShell({ finance }: { finance: ReturnType<typeof useFinance> }) {
  const { signOut, user, status } = useAuth()
  const planState = usePlan(user?.id, finance.isOnline && status !== "loading")
  const [hidden, hide] = useState(false)
  const pathname = useLocation({
    select: (location) => location.pathname,
  })
  const view = getView(pathname)
  const [isInteractive, setIsInteractive] = useState(false)
  const [budgetOpen, setBudgetOpen] = useState(false)
  const [budgetCategoryId, setBudgetCategoryId] = useState<string>()
  const [signInOpen, setSignInOpen] = useState(false)
  const [overviewPeriod, setOverviewPeriod] = useState<PeriodPreset>("month")
  const [overviewPeriodOpen, setOverviewPeriodOpen] = useState(false)
  const [overviewCustomRange, setOverviewCustomRange] = useState<DateRange>(
    () => ({ from: "", to: "" })
  )
  const { openTransaction } = useTransactionOverlay()
  const appReady = isInteractive && !finance.isLoading
  const showReadOnlyMessage = useCallback(() => {
    toast.error("Connect to the internet to make changes.")
  }, [])
  const openEditableTransaction = useCallback(
    (transaction?: FinanceTransaction, preset?: Preset) => {
      if (hidden && (transaction || preset?.amount))
        return void toast.info("Show amounts to edit or repeat a transaction.")
      if (!finance.canMutate) {
        showReadOnlyMessage()
        return
      }
      openTransaction(transaction, preset)
    },
    [hidden, finance.canMutate, openTransaction, showReadOnlyMessage]
  )
  const openNewTransaction = useCallback(
    () => openEditableTransaction(),
    [openEditableTransaction]
  )
  const openBudget = useCallback(
    (categoryId?: string) => {
      if (hidden) return void toast.info("Show amounts to edit a budget.")
      if (!finance.canMutate) {
        showReadOnlyMessage()
        return
      }
      setBudgetCategoryId(categoryId)
      setBudgetOpen(true)
    },
    [hidden, finance.canMutate, showReadOnlyMessage]
  )
  const openSignIn = useCallback(() => setSignInOpen(true), [])
  const requestSignOut = useCallback(() => {
    void signOut()
      .then(() => {
        toast.success("Signed out. Guest data stays on this device.")
      })
      .catch((error: unknown) => {
        toast.error(
          error instanceof Error
            ? error.message
            : "Couldn’t sign out. Try again."
        )
      })
  }, [signOut])
  const contextValue = useMemo(
    () => ({
      ...finance,
      planState,
      openBudget,
      openSignIn,
      openTransaction: openEditableTransaction,
      overviewCustomRange,
      overviewPeriod,
      overviewPeriodOpen,
      setOverviewCustomRange,
      setOverviewPeriod,
      setOverviewPeriodOpen,
      requestSignOut,
    }),
    [
      finance,
      planState,
      openBudget,
      openEditableTransaction,
      openSignIn,
      overviewCustomRange,
      overviewPeriod,
      overviewPeriodOpen,
      requestSignOut,
    ]
  )

  useEffect(() => {
    setIsInteractive(true)
  }, [])

  return (
    <CoinAppContext.Provider value={contextValue}>
      <SidebarProvider>
        <CoinSidebar
          view={view}
          onAdd={openNewTransaction}
          onSignIn={openSignIn}
          onSignOut={requestSignOut}
          canMutate={finance.canMutate}
        />
        <SidebarInset
          data-app-ready={appReady ? "true" : "false"}
          aria-busy={!appReady}
          inert={!appReady}
          className="min-w-0 pb-24 md:pb-0"
        >
          <AppHeader
            privacy={
              <Button
                variant="ghost"
                size="icon"
                aria-label={hidden ? "Show amounts" : "Hide amounts"}
                onClick={() => hide(!hidden)}
              >
                {hidden ? <EyeOffIcon /> : <EyeIcon />}
              </Button>
            }
            view={view}
            onAdd={openNewTransaction}
            canMutate={finance.canMutate}
          />
          <AmountsHidden.Provider value={hidden}>
            <div
              key={view}
              data-testid="route-stage"
              data-view={view}
              className="coin-route-enter mx-auto flex w-full max-w-384 flex-1 flex-col px-4 py-5 sm:px-6 md:py-7 xl:px-8"
            >
              <div className="flex flex-col gap-5">
                <CloudWorkspaceStatus
                  state={finance.cloudState}
                  issue={finance.issue}
                  isRefreshing={finance.isRefreshing}
                  hasSnapshot={finance.hasCloudSnapshot}
                  onRetry={() => void finance.retryCloud()}
                />
                {finance.cloudState !== "loading" &&
                  !(
                    (finance.cloudState === "error" ||
                      finance.cloudState === "offline") &&
                    !finance.hasCloudSnapshot
                  ) && <Outlet />}
              </div>
            </div>
          </AmountsHidden.Provider>
        </SidebarInset>

        <MobileDock
          view={view}
          onAdd={openNewTransaction}
          canMutate={finance.canMutate}
        />
        <BudgetDialog
          open={budgetOpen}
          onOpenChange={setBudgetOpen}
          categories={finance.categories}
          budgets={finance.budgets}
          initialCategoryId={budgetCategoryId}
          disabled={!finance.canMutate}
          onSubmit={finance.saveBudget}
          onDelete={finance.deleteBudget}
        />
        <SignInDialog open={signInOpen} onOpenChange={setSignInOpen} />
      </SidebarProvider>
    </CoinAppContext.Provider>
  )
}

export function OverviewPage() {
  const finance = useCoinApp()

  return (
    <>
      <SpendingPlan
        state={finance.planState}
        rows={finance.transactions}
        categories={finance.categories}
        canMutate={finance.canMutate}
        purchase={(amount, note) =>
          finance.openTransaction(undefined, { amount, note, type: "expense" })
        }
      />
      <OverviewView
        categories={finance.categories}
        transactions={finance.transactions}
        budgets={finance.budgets}
        onAdd={() => finance.openTransaction()}
        onEdit={finance.openTransaction}
        onBudget={finance.openBudget}
        onDelete={finance.deleteTransaction}
        onClearDemo={finance.clearDemoTransactions}
        canMutate={finance.canMutate}
        period={finance.overviewPeriod}
        periodOpen={finance.overviewPeriodOpen}
        customRange={finance.overviewCustomRange}
        onPeriodOpenChange={finance.setOverviewPeriodOpen}
        onPeriodChange={finance.setOverviewPeriod}
        onCustomRangeChange={finance.setOverviewCustomRange}
      />
    </>
  )
}

export function TransactionsPage() {
  const finance = useCoinApp()

  return (
    <TransactionsView
      plan={finance.planState.plan}
      onPreset={(preset) => finance.openTransaction(undefined, preset)}
      categories={finance.categories}
      transactions={finance.transactions}
      onAdd={() => finance.openTransaction()}
      onEdit={finance.openTransaction}
      onDelete={finance.deleteTransaction}
      onClearDemo={finance.clearDemoTransactions}
      canMutate={finance.canMutate}
    />
  )
}

export function BudgetsPage() {
  const finance = useCoinApp()

  return (
    <BudgetsView
      categories={finance.categories}
      transactions={finance.transactions}
      budgets={finance.budgets}
      onBudget={finance.openBudget}
      canMutate={finance.canMutate}
    />
  )
}

export function PreferencesPage() {
  const finance = useCoinApp()

  return (
    <PreferencesView
      finance={finance}
      categories={finance.categories}
      onSignIn={finance.openSignIn}
      onCreateCategory={finance.createCategory}
      onUpdateCategory={finance.updateCategory}
      onDeleteCategory={finance.deleteCategory}
      canMutate={finance.canMutate}
    />
  )
}

export function ProfilePage() {
  const finance = useCoinApp()

  return (
    <ProfileView
      onSignIn={finance.openSignIn}
      onSignOut={finance.requestSignOut}
    />
  )
}

export function SettingsPage() {
  return <PreferencesPage />
}
