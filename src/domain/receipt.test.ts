import { describe, expect, it } from "vitest"
import { parseReceipt, possibleDuplicate } from "./receipt"
import type { FinanceTransaction } from "./finance"

describe("Indonesian receipt drafts", () => {
  it("uses the final amount instead of subtotal, tender or change", () => {
    expect(
      parseReceipt(
        "KOPI PAGI\n21/07/2026 10:42\nSubtotal 45.000\nPPN 4.500\nGrand Total Rp 49.500,00\nTunai 100.000\nKembali 50.500",
        "receipt"
      )
    ).toEqual({
      source: "receipt",
      merchant: "KOPI PAGI",
      date: "2026-07-21",
      amount: 49500,
    })
  })
  it("recognizes labelled screenshot fields and totals on the next line", () => {
    expect(
      parseReceipt(
        "Transfer Berhasil\nPenerima: Sari\n2 Agu 2025\nNominal Rp50.000\nTotal Pembayaran\nRp 52,500.00\nSaldo Rp 800.000",
        "screenshot"
      )
    ).toMatchObject({
      source: "screenshot",
      merchant: "Sari",
      amount: 52500,
      date: "2025-08-02",
    })
  })
  it("leaves unclear values blank instead of guessing from IDs or balances", () => {
    expect(
      parseReceipt(
        "Bukti transfer\nRef 89798232\n31/02/2026\nSaldo Rp 999.999\nRp 25.000\nRp 30.000",
        "screenshot"
      )
    ).toMatchObject({ merchant: "", amount: undefined, date: "" })
  })
  it("preserves store names and ignores balances on a separate line", () => {
    expect(
      parseReceipt("Toko Sari\nSaldo akhir\nRp 45.000", "receipt")
    ).toMatchObject({ merchant: "Toko Sari", amount: undefined })
    expect(parseReceipt("Penerima\nSari", "screenshot").merchant).toBe("Sari")
  })
  it.each(["10.000,50", "10,23", "-25000", "1234567890123456", "0"])(
    "rejects invalid totals %s",
    (value) => {
      expect(parseReceipt("Total " + value, "receipt").amount).toBeUndefined()
    }
  )
  it("matches an ISO date, a short local date and full month names", () => {
    for (const date of ["2026-12-09", "09.12.26", "9 Desember 2026"])
      expect(parseReceipt(date, "receipt").date).toBe("2026-12-09")
  })
  it("flags same-day matches of the same type only, excluding examples", () => {
    const row: FinanceTransaction = {
      id: "test",
      date: "2026-07-12",
      type: "expense",
      amount: 50000,
      note: "",
      categoryId: "food",
      createdAt: 1,
    }
    expect(possibleDuplicate([row], row)).toBe(true)
    expect(possibleDuplicate([row], { ...row, type: "income" })).toBe(false)
    expect(possibleDuplicate([row], { ...row, date: "2026-07-13" })).toBe(false)
    expect(possibleDuplicate([{ ...row, isDemo: true }], row)).toBe(false)
  })
})
