import { InputHTMLAttributes } from 'react';

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  error?: string;
};

export function Input({ label, hint, error, id, name, ...props }: Props) {
  const inputId = id ?? name ?? label.toLowerCase().replace(/[^a-z0-9]+/g, '-');

  return (
    <label htmlFor={inputId} className="block space-y-1.5 text-sm font-medium text-ink">
      <span>{label}</span>
      <input
        id={inputId}
        name={name}
        aria-invalid={error ? 'true' : undefined}
        className={`w-full rounded-xl border bg-white px-3.5 py-3 font-normal outline-none transition placeholder:text-gray-400 focus:ring-2 ${
          error
            ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100'
            : 'border-line focus:border-brand focus:ring-indigo-100'
        }`}
        {...props}
      />
      {error && (
        <span role="alert" className="block text-xs font-normal text-rose-600">
          {error}
        </span>
      )}
      {!error && hint && <span className="block text-xs font-normal text-muted">{hint}</span>}
    </label>
  );
}
