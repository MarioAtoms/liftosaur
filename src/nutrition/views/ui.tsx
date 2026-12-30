import { InputHTMLAttributes, JSX, ReactNode, useEffect, useId, useRef } from "react";
import { IconCross, IconLeft, IconRight } from "./icons";
import { SheetStack_push } from "./sheetStack";

type IButtonKind = "primary" | "secondary" | "quiet" | "danger";

const BUTTON_CLASSES: Record<IButtonKind, string> = {
  primary: "bg-button-primarybackground text-button-primarylabel",
  secondary: "bg-background-default text-text-purple border border-border-purple",
  quiet: "bg-background-neutral text-text-primary",
  danger: "bg-background-default text-text-error border border-border-neutral",
};

interface IButtonProps {
  children: ReactNode;
  onClick?: () => void;
  kind?: IButtonKind;
  name: string;
  disabled?: boolean;
  small?: boolean;
  wide?: boolean;
  label?: string;
}

export function Button(props: IButtonProps): JSX.Element {
  const size = props.small ? "min-h-10 px-3 text-sm" : "min-h-12 px-4 text-base";
  return (
    <button
      type="button"
      data-testid={props.name}
      aria-label={props.label}
      disabled={props.disabled}
      onClick={props.onClick}
      className={`${size} ${BUTTON_CLASSES[props.kind ?? "secondary"]} ${props.wide ? "w-full" : ""} inline-flex items-center justify-center gap-2 rounded-lg font-semibold disabled:opacity-40`}
    >
      {props.children}
    </button>
  );
}

export function IconButton(props: {
  name: string;
  label: string;
  onClick: () => void;
  children: ReactNode;
  className?: string;
  pressed?: boolean;
}): JSX.Element {
  return (
    <button
      type="button"
      data-testid={props.name}
      aria-label={props.label}
      title={props.label}
      aria-pressed={props.pressed}
      onClick={props.onClick}
      className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${props.className ?? "text-text-secondary"}`}
    >
      {props.children}
    </button>
  );
}

export function Chip(props: {
  name: string;
  selected?: boolean;
  onClick: () => void;
  children: ReactNode;
}): JSX.Element {
  return (
    <button
      type="button"
      data-testid={props.name}
      aria-pressed={props.selected ?? false}
      onClick={props.onClick}
      className={`min-h-10 shrink-0 rounded-full border px-3 text-sm whitespace-nowrap ${
        props.selected
          ? "border-border-purple bg-background-purpledark font-semibold text-text-purple"
          : "border-border-neutral bg-background-default text-text-primary"
      }`}
    >
      {props.children}
    </button>
  );
}

export function ChipRow(props: { children: ReactNode; label?: string }): JSX.Element {
  return (
    <div role="group" aria-label={props.label} className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1">
      {props.children}
    </div>
  );
}

const INPUT_CLASS =
  "min-h-12 w-full rounded-lg border border-form-inputstroke bg-form-inputbg px-3 text-base text-text-primary";

export function Field(
  props: Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "name"> & {
    label: string;
    name: string;
    onText: (value: string) => void;
    hint?: string;
    hideLabel?: boolean;
  }
): JSX.Element {
  const { label, name, onText, hint, hideLabel, ...rest } = props;
  const id = useId();
  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className={hideLabel ? "sr-only" : "mb-1 block text-xs text-text-secondary"}>
        {label}
      </label>
      <input
        {...rest}
        id={id}
        data-testid={name}
        className={INPUT_CLASS}
        onChange={(event) => onText(event.target.value)}
      />
      {hint != null && <p className="mt-1 text-xs text-text-secondary">{hint}</p>}
    </div>
  );
}

export function NumberField(props: {
  label: string;
  name: string;
  value: string;
  onText: (value: string) => void;
  hint?: string;
  placeholder?: string;
  autoFocus?: boolean;
}): JSX.Element {
  return <Field {...props} inputMode="decimal" autoComplete="off" onFocus={(event) => event.target.select()} />;
}

export function TextArea(props: {
  label: string;
  name: string;
  value: string;
  rows?: number;
  onText: (value: string) => void;
  hint?: string;
}): JSX.Element {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs text-text-secondary">
        {props.label}
      </label>
      <textarea
        id={id}
        data-testid={props.name}
        rows={props.rows ?? 3}
        value={props.value}
        className={`${INPUT_CLASS} py-2`}
        onChange={(event) => props.onText(event.target.value)}
      />
      {props.hint != null && <p className="mt-1 text-xs text-text-secondary">{props.hint}</p>}
    </div>
  );
}

export function Select(props: {
  label: string;
  name: string;
  value: string;
  options: [string, string][];
  onChange: (value: string) => void;
  hideLabel?: boolean;
}): JSX.Element {
  const id = useId();
  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className={props.hideLabel ? "sr-only" : "mb-1 block text-xs text-text-secondary"}>
        {props.label}
      </label>
      <select
        id={id}
        data-testid={props.name}
        value={props.value}
        className={INPUT_CLASS}
        onChange={(event) => props.onChange(event.target.value)}
      >
        {props.options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Toggle(props: {
  label: string;
  name: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: string;
}): JSX.Element {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-border-neutral py-2">
      <span className="min-w-0 flex-1">
        <span className="block text-base">{props.label}</span>
        {props.hint != null && <span className="block text-xs text-text-secondary">{props.hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        data-testid={props.name}
        checked={props.checked}
        onChange={(event) => props.onChange(event.target.checked)}
        className="h-6 w-6 shrink-0 accent-[var(--color-button-primarybackground)]"
      />
    </label>
  );
}

export function LinkRow(props: { name: string; title: string; detail?: string; onClick: () => void }): JSX.Element {
  return (
    <button
      type="button"
      data-testid={props.name}
      onClick={props.onClick}
      className="flex min-h-14 w-full items-center gap-3 border-b border-border-neutral py-2 text-left"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-base">{props.title}</span>
        {props.detail != null && <span className="block text-xs text-text-secondary">{props.detail}</span>}
      </span>
      <IconRight size={18} className="text-icon-neutralsubtle" />
    </button>
  );
}

export function Heading(props: { children: ReactNode; right?: ReactNode }): JSX.Element {
  return (
    <div className="mt-6 mb-2 flex items-center justify-between gap-2">
      <h2 className="text-base font-bold">{props.children}</h2>
      {props.right}
    </div>
  );
}

export function Card(props: { children: ReactNode; name?: string }): JSX.Element {
  return (
    <section data-testid={props.name} className="rounded-2xl bg-background-subtlecardpurple p-4">
      {props.children}
    </section>
  );
}

export function Notice(props: {
  children: ReactNode;
  name?: string;
  tone?: "neutral" | "warning" | "error";
}): JSX.Element {
  const tone = props.tone ?? "neutral";
  const color =
    tone === "error"
      ? "bg-background-lighterror text-text-error"
      : tone === "warning"
        ? "bg-background-cardyellow text-text-cardyellow"
        : "bg-background-neutral text-text-primary";
  return (
    <div
      data-testid={props.name}
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-lg px-3 py-2 text-sm ${color}`}
    >
      {props.children}
    </div>
  );
}

export function Empty(props: { children: ReactNode }): JSX.Element {
  return <p className="py-6 text-center text-sm text-text-secondary">{props.children}</p>;
}

export function ScreenHeader(props: { title: string; onBack?: () => void; right?: ReactNode }): JSX.Element {
  return (
    <header className="flex min-h-14 shrink-0 items-center gap-1 px-1">
      {props.onBack != null ? (
        <IconButton name="nutrition-back" label="Back" onClick={props.onBack}>
          <IconLeft />
        </IconButton>
      ) : (
        <span className="w-3" />
      )}
      <h1 className="min-w-0 flex-1 truncate text-lg font-bold">{props.title}</h1>
      {props.right}
    </header>
  );
}

export function Sheet(props: { title: string; name: string; onClose: () => void; children: ReactNode }): JSX.Element {
  const panel = useRef<HTMLDivElement>(null);
  const onClose = useRef(props.onClose);
  onClose.current = props.onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    if (!panel.current?.contains(document.activeElement)) {
      panel.current?.focus();
    }
    const release = SheetStack_push(() => onClose.current());
    return () => {
      release();
      previous?.focus?.();
    };
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" data-testid={props.name}>
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        className="absolute inset-0 h-full w-full cursor-default bg-black/50"
        onClick={props.onClose}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={props.title}
        tabIndex={-1}
        className="relative max-h-[88%] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-background-default px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-text-primary outline-none"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between bg-background-default pt-2">
          <h2 className="min-w-0 flex-1 text-lg font-bold">{props.title}</h2>
          <IconButton name="sheet-close" label="Close" onClick={props.onClose}>
            <IconCross />
          </IconButton>
        </div>
        {props.children}
      </div>
    </div>
  );
}

export function Stack(props: { children: ReactNode }): JSX.Element {
  return <div className="flex flex-col gap-3">{props.children}</div>;
}

export function Row(props: { children: ReactNode }): JSX.Element {
  return <div className="flex items-end gap-3">{props.children}</div>;
}
