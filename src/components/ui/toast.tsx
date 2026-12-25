"use client";

import { create } from "zustand";
import { cn } from "@/lib/utils";

type ToastKind = "success" | "error" | "info";
interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

const useToasts = create<{ toasts: Toast[]; push: (t: Omit<Toast, "id">) => void; dismiss: (id: number) => void }>((set) => ({
  toasts: [],
  push: (t) => {
    const id = Date.now() + Math.random();
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...t, id }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), t.kind === "error" ? 6000 : 3000);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}));

export const toast = {
  success: (message: string) => useToasts.getState().push({ kind: "success", message }),
  error: (message: string) => useToasts.getState().push({ kind: "error", message }),
  info: (message: string) => useToasts.getState().push({ kind: "info", message }),
};

export function Toaster() {
  const { toasts, dismiss } = useToasts();
  return (
    <div className="no-print pointer-events-none fixed bottom-4 left-1/2 z-[60] flex w-[92vw] max-w-sm -translate-x-1/2 flex-col gap-2" aria-live="polite">
      {toasts.map((t) => (
        <button
          key={t.id}
          onClick={() => dismiss(t.id)}
          className={cn(
            "pointer-events-auto rounded-lg px-4 py-3 text-left text-sm font-medium text-white shadow-lg",
            t.kind === "success" && "bg-green-700",
            t.kind === "error" && "bg-red-700",
            t.kind === "info" && "bg-slate-800",
          )}
        >
          {t.message}
        </button>
      ))}
    </div>
  );
}
