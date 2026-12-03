"use client";
import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { buttonClass } from "./primitives";
import { cn } from "@/lib/utils";

export type ActionResult = { ok: boolean; message?: string } | null;
type Action = (prev: ActionResult, formData: FormData) => Promise<ActionResult>;

/** Form bound to a server action, with inline success/error feedback (aria-live). */
export function ActionForm({
  action, children, className, resetOnSuccess, confirm,
}: { action: Action; children: React.ReactNode; className?: string; resetOnSuccess?: boolean; confirm?: string }) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <form
      ref={ref}
      action={formAction}
      className={className}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {children}
      {state?.message && (
        <p role="status" aria-live="polite" className={cn("mt-3 text-sm", state.ok ? "text-emerald-300" : "text-red-300")}>
          {state.message}
        </p>
      )}
    </form>
  );
}

export function SubmitButton({ children, variant = "primary", className, pendingText, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger"; pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={buttonClass(variant, className)} {...rest}>
      {pending ? pendingText ?? "Saving…" : children}
    </button>
  );
}
