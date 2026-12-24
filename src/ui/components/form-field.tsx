import { useId, type ComponentProps, type ReactNode } from "react";

type FormFieldProps = ComponentProps<"input"> & {
  label: string;
  error?: string;
  hint?: ReactNode;
  /** Button at the right end of the input */ action?: ReactNode;
};

export function FormField({ label, error, hint, action, ...input }: FormFieldProps) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={error || hint ? `${id}-note` : undefined}
          className={`field ${action ? "pr-11" : ""}`}
          {...input}
        />
        {action && <div className="absolute inset-y-0 right-0.5 flex items-center">{action}</div>}
      </div>
      {(error || hint) && (
        <p id={`${id}-note`} className={`mt-1.5 text-xs leading-relaxed ${error ? "text-danger" : "text-muted"}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
