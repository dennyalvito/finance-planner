import { createContext, useContext } from "react"
import { formatCompactRupiah, formatRupiah } from "@/domain/finance"

export const AmountsHidden = createContext(false)
const visible = { hidden: false, formatCompactRupiah, formatRupiah }
const mask = () => "••••"
const masked = { hidden: true, formatCompactRupiah: mask, formatRupiah: mask }

// Mask only at render time. Filters and charts still use the original numbers.
export function useMoneyDisplay() {
  return useContext(AmountsHidden) ? masked : visible
}
