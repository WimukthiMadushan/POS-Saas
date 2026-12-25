"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import * as cart from "@/lib/pos/cart";
import type { Product } from "@/lib/db/schema";

interface CartStore extends cart.CartState {
  add: (p: Product, qtyMilli?: number) => void;
  setQty: (lineId: string, qtyMilli: number) => void;
  step: (lineId: string, dir: 1 | -1) => void;
  remove: (lineId: string) => void;
  setPrice: (lineId: string, cents: number) => void;
  setLineDiscount: (lineId: string, cents: number) => void;
  setBillDiscount: (cents: number) => void;
  clear: () => void;
  hold: (label?: string) => void;
  resume: (id: string) => void;
  discardHeld: (id: string) => void;
}

/** Cart + held bills, persisted on this device so a page reload or power cut loses nothing. */
export const useCart = create<CartStore>()(
  persist(
    (set) => ({
      ...cart.emptyCart,
      add: (p, q) => set((s) => cart.addProduct(s, p, q)),
      setQty: (id, q) => set((s) => cart.setQty(s, id, q)),
      step: (id, d) => set((s) => cart.stepQty(s, id, d)),
      remove: (id) => set((s) => cart.removeLine(s, id)),
      setPrice: (id, c) => set((s) => cart.setLinePrice(s, id, c)),
      setLineDiscount: (id, c) => set((s) => cart.setLineDiscount(s, id, c)),
      setBillDiscount: (c) => set((s) => cart.setBillDiscount(s, c)),
      clear: () => set((s) => cart.clearCart(s)),
      hold: (label) => set((s) => cart.holdCurrent(s, label)),
      resume: (id) => set((s) => cart.resumeHeld(s, id)),
      discardHeld: (id) => set((s) => cart.discardHeld(s, id)),
    }),
    {
      name: "kade-pos-cart",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ lines: s.lines, billDiscountCents: s.billDiscountCents, held: s.held }),
    },
  ),
);
