"use client";
import { useState } from "react";
import { Field, Input } from "@/components/ui/primitives";

export function ColorSetting({ name, label, value }: { name: string; label: string; value: string }) {
  const [v, setV] = useState(value);
  return (
    <Field label={label}>
      <span className="flex gap-2">
        <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(v) ? v : "#000000"} onChange={(e) => setV(e.target.value)}
          aria-label={`${label} colour picker`} className="h-10 w-12 shrink-0 cursor-pointer border border-line bg-bg" />
        <Input name={name} value={v} onChange={(e) => setV(e.target.value)} pattern="#[0-9a-fA-F]{6}" className="font-mono" />
      </span>
    </Field>
  );
}
