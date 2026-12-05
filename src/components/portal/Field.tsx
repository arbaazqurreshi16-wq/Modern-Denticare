import { useId, type ReactNode } from "react";

export const control = "mt-1 min-h-12 w-full rounded-xl border border-slate-500 bg-white px-4 py-2 font-normal aria-[invalid=true]:border-2 aria-[invalid=true]:border-red-700";

type Props = { id: string; "aria-invalid": true | undefined; "aria-describedby": string | undefined; className: string };

/** A labelled control with its error message. */
export function Field({ label, error, children }: { label: string; error?: string; children: (props: Props) => ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="font-semibold">{label}</label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-error` : undefined, className: control })}
      {error && <p id={`${id}-error`} className="mt-1 text-sm font-semibold text-red-800">{error}</p>}
    </div>
  );
}

export function Alert({ message }: { message: string }) {
  return <p role="alert" className={message ? "rounded-xl bg-red-50 p-4 font-semibold text-red-800" : "sr-only"}>{message}</p>;
}
