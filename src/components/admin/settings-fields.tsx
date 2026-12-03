import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { saveSettings } from "@/app/admin/actions/settings";

/** A settings form: fields are named "section.key"; `sections` lists every section it edits. */
export function SettingsForm({ sections, children, submit = "Save" }: { sections: string[]; children: React.ReactNode; submit?: string }) {
  return (
    <ActionForm action={saveSettings} className="space-y-4">
      <input type="hidden" name="__sections" value={sections.join(",")} />
      {children}
      <SubmitButton>{submit}</SubmitButton>
    </ActionForm>
  );
}

export function TextSetting({ name, label, value, hint, type = "text", long }: { name: string; label: string; value: string | number; hint?: string; type?: string; long?: boolean }) {
  return (
    <Field label={label} hint={hint}>
      {long ? <Textarea name={name} defaultValue={String(value)} rows={6} /> : <Input name={name} type={type} defaultValue={String(value)} />}
    </Field>
  );
}

export function BoolSetting({ name, label, value, hint }: { name: string; label: string; value: boolean; hint?: string }) {
  return <Checkbox name={name} label={label} hint={hint} defaultChecked={value} />;
}

export function SelectSetting({ name, label, value, options, hint }: { name: string; label: string; value: string; options: [string, string][]; hint?: string }) {
  return (
    <Field label={label} hint={hint}>
      <Select name={name} defaultValue={value}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </Select>
    </Field>
  );
}

export { ColorSetting } from "./color-input";
