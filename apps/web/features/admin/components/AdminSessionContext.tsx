"use client";

import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from "react";
import type { ServerAdminSession } from "@/lib/server/admin-session";

export type ToastMessage = {
  id: string;
  tone: "default" | "success" | "destructive" | "warning";
  title: string;
  description?: string;
};

type AdminContextValue = {
  session: ServerAdminSession;
  isOwner: boolean;
  notify: (toast: Omit<ToastMessage, "id">) => void;
};

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminContextProvider({
  session,
  children,
}: {
  session: ServerAdminSession;
  children: ReactNode;
}) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((toast: Omit<ToastMessage, "id">) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 5_000);
  }, []);

  const value = useMemo<AdminContextValue>(
    () => ({
      session,
      isOwner: session.user.role === "owner",
      notify,
    }),
    [session, notify],
  );

  return (
    <AdminContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto rounded-lg border px-4 py-3 text-sm shadow-xl backdrop-blur-sm ${
              toast.tone === "destructive"
                ? "border-destructive/60 bg-card text-red-200"
                : toast.tone === "success"
                  ? "border-emerald-500/50 bg-card text-emerald-200"
                  : toast.tone === "warning"
                    ? "border-amber-500/50 bg-card text-amber-200"
                    : "border-border bg-card text-foreground"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{toast.title}</p>
                {toast.description ? (
                  <p className="mt-1 text-xs opacity-90">{toast.description}</p>
                ) : null}
              </div>
              <button
                type="button"
                className="text-xs opacity-70 hover:opacity-100"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== toast.id))}
              >
                关闭
              </button>
            </div>
          </div>
        ))}
      </div>
    </AdminContext.Provider>
  );
}

export function useAdminSession() {
  const ctx = useContext(AdminContext);
  if (!ctx) {
    throw new Error("useAdminSession must be used inside AdminContextProvider");
  }
  return ctx;
}
