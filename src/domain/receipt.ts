import type { FinanceTransaction } from "./finance"

export type ScanSource = "receipt" | "screenshot"
export type ScanDraft = {
  source: ScanSource
  merchant: string
  date: string
  amount?: number
}

const months = [
  "jan",
  "feb",
  "mar",
  "apr",
  "mei|may",
  "jun",
  "jul",
  "agu|ags|aug",
  "sep",
  "okt|oct",
  "nov",
  "des|dec",
]

function readDate(text: string) {
  const iso = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/)
  const local = text.match(
    /\b(\d{1,2})[ ./-]([a-z]{3,9}|\d{1,2})[ ./-](20\d{2}|\d{2})\b/i
  )
  if (!iso && !local) return ""
  const day = Number(iso?.[3] ?? local?.[1])
  const raw = (iso?.[2] ?? local?.[2] ?? "").toLowerCase()
  const month =
    Number(raw) ||
    1 + months.findIndex((m) => m.split("|").includes(raw.slice(0, 3)))
  const year = 2000 + Number((iso?.[1] ?? local?.[3] ?? "").slice(-2))
  const date = new Date(Date.UTC(year, month - 1, day))
  return month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    date.getUTCMonth() === month - 1
    ? date.toISOString().slice(0, 10)
    : ""
}

// Only accept whole rupiah. A reference number or cash tendered isn't a total.
function money(value: string) {
  const digits = value
    .trim()
    .replace(/^(?:rp\.?|idr)\s*/i, "")
    .replace(/,-$/, "")
    .replace(/[,.]00$/, "")
  if (!/^(?:\d{1,12}|\d{1,3}([., ])\d{3}(?:\1\d{3})*)$/.test(digits)) return
  const amount = Number(digits.replace(/\D/g, ""))
  if (amount > 0 && amount < 1e12) return amount
}

const totalLabel =
  /^(grand\s*total|total\s*(?:pembayaran|bayar|belanja|tagihan|transaksi|transfer|harga|payment|amount|paid|akhir)|jumlah\s*(?:bayar|transfer|pembayaran)|amount\s*(?:paid|due)|total|nominal)\b\s*[:=]?\s*/i
const storeLabel =
  /^(?:nama (?:merchant|toko|penerima)|merchant|toko(?=\s*[:=])|penerima|dibayar ke|pembayaran ke|tujuan|kepada|to)(?:\s*[:=]\s*|\s+|$)/i
function storeName(line: string) {
  if (
    !/[a-z]{2}/i.test(line) ||
    line.length > 120 ||
    /\d{5}|@|https?:|\b(?:no|tgl|date|tanggal|kasir|invoice|nota|struk|receipt|telp|jl|jalan|npwp|qris|saldo|rp|idr|transfer|transaksi|berhasil|sukses|payment|total|tax|pajak|bukti|ref|admin|wib)\b/i.test(
      line
    )
  )
    return ""
  return line
}

export function parseReceipt(text: string, source: ScanSource): ScanDraft {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
  let rank = 0
  const candidates = new Set<number>()
  let merchant = ""
  for (const [i, line] of lines.entries()) {
    if (storeLabel.test(line))
      merchant ||= storeName(line.replace(storeLabel, "") || lines[i + 1] || "")
    const label = line.match(totalLabel)
    const currency = /^(?:rp\.?|idr)\s*\d/i.test(line)
    if (!label && !currency) continue
    if (
      currency &&
      /^(?:saldo|balance|tunai|cash|kembali(?:an)?|biaya admin|subtotal)\b\D*$/i.test(
        lines[i - 1] ?? ""
      )
    )
      continue
    const value = label
      ? line.slice(label[0].length) || lines[i + 1] || ""
      : line
    const amount = money(value)
    if (!amount) continue
    const priority = !label ? 1 : /^(total|nominal)$/i.test(label[1]) ? 2 : 3
    if (priority < rank) continue
    if (priority > rank) candidates.clear()
    rank = priority
    candidates.add(amount)
  }
  if (!merchant && source === "receipt") merchant = storeName(lines[0] ?? "")
  return {
    source,
    merchant,
    date: readDate(lines.join("\n")),
    amount: candidates.size === 1 ? [...candidates][0] : undefined,
  }
}

export function possibleDuplicate(
  rows: FinanceTransaction[],
  entry: Pick<FinanceTransaction, "type" | "date" | "amount">
) {
  return rows.some(
    (row) =>
      !row.isDemo &&
      row.type === entry.type &&
      row.date === entry.date &&
      row.amount === entry.amount
  )
}
