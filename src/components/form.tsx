"use client";
import { useId, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useI18n } from "@/i18n/client";
import type { FormState } from "@/lib/form";

type FieldProps = { name: string; label: string; hint?: string; state?: FormState; multiline?: boolean } & ComponentProps<"input"> &
  Pick<ComponentProps<"textarea">, "rows">;

export function Field({ name, label, hint, state, multiline, defaultValue, ...rest }: FieldProps) {
  const { t } = useI18n();
  const id = useId();
  const error = state?.errors?.[name];
  const value = state?.values?.[name] ?? defaultValue;
  const shared = {
    id, name, defaultValue: value, "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-e` : hint ? `${id}-h` : undefined,
  };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {multiline ? <textarea key={value as string} {...shared} maxLength={rest.maxLength} /> : <input key={value as string} {...shared} {...rest} />}
      {error ? <p className="error" id={`${id}-e`}>{t(error)}</p> : hint && <p className="muted small" id={`${id}-h`}>{hint}</p>}
    </div>
  );
}

export function Submit({ children, className = "btn main" }: { children: ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return <button className={className} disabled={pending}>{children}</button>;
}

export function Message({ state }: { state: FormState }) {
  const { t } = useI18n();
  return state.message ? <p className={`note ${state.ok ? "good" : "bad"}`} role={state.ok ? "status" : "alert"}>{t(state.message)}</p> : null;
}
