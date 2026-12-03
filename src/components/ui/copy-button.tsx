"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { buttonClass } from "./primitives";

export function CopyButton({ value, label = "Copy link", className }: { value: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={buttonClass("secondary", className)}
      onClick={async () => {
        const text = value.startsWith("/") ? `${window.location.origin}${value}` : value;
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          window.prompt("Copy this link:", text);
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }}
    >
      {copied ? <Check className="size-4 text-emerald-400" /> : <Copy className="size-4" />}
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </button>
  );
}
