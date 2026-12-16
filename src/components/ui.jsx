"use client";
import React from "react";
import { X, Loader2, AlertTriangle } from "lucide-react";
function getOptionText(value) {
    if (typeof value === "string" || typeof value === "number")
        return String(value);
    if (Array.isArray(value))
        return value.map(getOptionText).join("");
    if (React.isValidElement(value))
        return getOptionText(value.props.children);
    return "";
}
function collectPillOptions(children) {
    const options = [];
    const visit = (nodes, groupLabel = "") => {
        React.Children.forEach(nodes, (child) => {
            if (!React.isValidElement(child))
                return;
            if (child.type === React.Fragment) {
                visit(child.props.children, groupLabel);
                return;
            }
            if (child.type === "optgroup") {
                visit(child.props.children, child.props.label ?? groupLabel);
                return;
            }
            if (child.type === "option") {
                const label = child.props.label ?? child.props.children;
                options.push({
                    value: String(child.props.value ?? getOptionText(label)),
                    label,
                    searchText: `${groupLabel} ${getOptionText(label)}`.toLocaleLowerCase(),
                    disabled: Boolean(child.props.disabled),
                });
            }
        });
    };
    visit(children);
    return options;
}
export function PillSelect({
    children,
    value,
    onChange,
    required = false,
    disabled = false,
    className = "",
    name,
    id,
    "aria-label": ariaLabel,
    "aria-labelledby": labelledBy,
}) {
    const groupId = React.useId();
    const [query, setQuery] = React.useState("");
    const allOptions = collectPillOptions(children);
    const placeholderOption = required && allOptions[0]?.value === "" ? allOptions[0] : null;
    const options = placeholderOption ? allOptions.slice(1) : allOptions;
    const selectedValue = String(value ?? "");
    const selectedOption = options.find((option) => option.value === selectedValue);
    const searchable = options.length > 10;
    const matchingOptions = query.trim()
        ? options.filter((option) => option.searchText.includes(query.trim().toLocaleLowerCase()))
        : options.slice(0, 8);
    const visibleOptions = matchingOptions.slice(0, 12);
    if (selectedOption && !visibleOptions.some((option) => option.value === selectedOption.value))
        visibleOptions.unshift(selectedOption);
    const layoutClasses = className.split(/\s+/).filter((className) =>
        className === "w-full" || className.startsWith("max-w-") || className.startsWith("sm:max-w-") || className.startsWith("sm:min-w-")
    );

    return (
        <div className={`min-w-0 ${layoutClasses.join(" ")}`}>
            {searchable && (
                <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    aria-label={`Search ${ariaLabel ?? "options"}`}
                    placeholder={`Search ${ariaLabel ?? "options"}...`}
                    disabled={disabled}
                    className="mb-2 w-full rounded-xl border border-[#E5EEEE] bg-white px-3 py-2 text-xs text-[#101828] outline-none transition focus:border-[#005F5B] focus:ring-2 focus:ring-[#005F5B]/15 disabled:bg-[#F0F8F8]"
                />
            )}
            <div className="sr-only" aria-hidden="true">
                {options.map((option, index) => {
                    const inputId = `${groupId}-${index}`;
                    return (
                        <input
                            key={`${option.value}-${index}`}
                            id={inputId}
                            type="radio"
                            name={name ?? groupId}
                            value={option.value}
                            checked={selectedValue === option.value}
                            required={required}
                            disabled={disabled || option.disabled}
                            tabIndex={-1}
                            onChange={(event) => onChange?.(event)}
                        />
                    );
                })}
            </div>
            <div
                id={id}
                className="flex flex-wrap gap-2"
                role="group"
                aria-label={labelledBy ? undefined : ariaLabel ?? "Select an option"}
                aria-labelledby={labelledBy}
            >
                {visibleOptions.map((option) => {
                    const optionIndex = options.indexOf(option);
                    const isSelected = selectedValue === option.value;
                    return (
                        <button
                            key={`${option.value}-${optionIndex}`}
                            type="button"
                            disabled={disabled || option.disabled}
                            aria-pressed={isSelected}
                            onClick={() => {
                                document.getElementById(`${groupId}-${optionIndex}`)?.click();
                                setQuery("");
                            }}
                            className={`inline-flex min-h-8 items-center justify-center rounded-full border px-3 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#01526D] disabled:cursor-not-allowed disabled:opacity-50 ${
                                isSelected
                                    ? "border-[#01526D] bg-[#E0F2FE] font-semibold text-[#01526D]"
                                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                            }`}
                        >
                            {option.label}
                        </button>
                    );
                })}
                {visibleOptions.length === 0 && (
                    <span className="py-1.5 text-xs text-slate-500">No matching options.</span>
                )}
            </div>
            {searchable && (
                <p className="mt-1.5 text-[11px] text-slate-500">
                    {query.trim() && matchingOptions.length > visibleOptions.length
                        ? `Showing ${visibleOptions.length} of ${matchingOptions.length} matches. Refine your search.`
                        : !query.trim() && options.length > visibleOptions.length
                            ? `Showing the first ${visibleOptions.length} options. Search to find more.`
                            : null}
                </p>
            )}
            {required && !options.length && (
                <input
                    type="text"
                    required
                    value=""
                    readOnly
                    aria-label={ariaLabel ?? "Required selection"}
                    className="sr-only"
                />
            )}
            {placeholderOption && !selectedOption && (
                <p className="mt-1.5 text-[11px] text-slate-500">{getOptionText(placeholderOption.label)}</p>
            )}
        </div>
    );
}
export function StatCard({ title, value, subtitle, icon: Icon, trend, color = "blue", }) {
    const palette = {
        blue: "bg-[#E6F4F2] text-[#005F5B] border-[#CBE6E2]",
        emerald: "bg-emerald-50 text-emerald-700 border-emerald-200",
        amber: "bg-amber-50 text-amber-700 border-amber-200",
        rose: "bg-rose-50 text-rose-700 border-rose-200",
        indigo: "bg-[#E6F4F2] text-[#005F5B] border-[#CBE6E2]",
        slate: "bg-slate-100 text-slate-700 border-slate-200",
        violet: "bg-[#E6F4F2] text-[#005F5B] border-[#CBE6E2]",
    };
    return (<div className="rounded-[16px] border border-[#E5EEEE] bg-white p-4 shadow-[0_4px_20px_-4px_rgba(0,63,61,0.06)] transition-all hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-6px_rgba(0,63,61,0.12)] dark:border-[#1E3534] dark:bg-[#112222]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">{title}</p>
          <p className="mt-1.5 text-2xl font-bold text-[#101828] dark:text-white">{value}</p>
          {subtitle && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
          {trend && <p className="mt-1 text-xs font-medium text-emerald-600">{trend}</p>}
        </div>
        <div className={`rounded-full border p-3 ${palette[color] ?? palette.blue}`}>
          <Icon className="h-5 w-5"/>
        </div>
      </div>
    </div>);
}
export function StatusBadge({ status }) {
    const s = (status || "").toLowerCase();
    let cls = "bg-slate-100 text-slate-700 border-slate-200";
    if (["active", "approved", "available", "completed", "paid", "verified", "published", "present", "checked_in"].includes(s)) {
        cls = "bg-emerald-50 text-emerald-700 border-emerald-200";
    }
    else if (["pending", "booked", "reserved", "in_progress", "half_day", "partially_paid"].includes(s)) {
        cls = "bg-amber-50 text-amber-700 border-amber-200";
    }
    else if (["occupied", "issued", "overdue", "rejected", "expired", "cancelled", "lost", "damaged", "failed", "terminated", "unpaid"].includes(s)) {
        cls = "bg-rose-50 text-rose-700 border-rose-200";
    }
    else if (["maintenance", "inactive", "frozen", "vacated", "checked_out", "draft"].includes(s)) {
        cls = "bg-slate-100 text-slate-600 border-slate-200";
    }
    return (<span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${cls}`}>
      {s.replace(/_/g, " ")}
    </span>);
}
export function PageHeader({ title, actions, }) {
    return (<div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <div className="h-7 w-1 rounded-full bg-[#005F5B] dark:bg-[#A8DCD5]" />
        <h1 className="text-xl font-bold tracking-tight text-[#101828] dark:text-white sm:text-2xl">{title}</h1>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>);
}
export function Modal({ open, onClose, title, children, maxWidth = "max-w-lg", }) {
    if (!open)
        return null;
    return (<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className={`w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E5EEEE] bg-white shadow-xl dark:border-[#1E3534] dark:bg-[#112222]`}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#E5EEEE] bg-white px-5 py-4 dark:border-[#1E3534] dark:bg-[#112222]">
          <h3 className="text-base font-semibold text-[#101828] dark:text-white">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="rounded-lg p-1 text-slate-400 hover:bg-[#F0F8F8] hover:text-slate-600 dark:hover:bg-[#182E2D]">
            <X className="h-5 w-5"/>
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>);
}
export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = "Confirm", loading = false, }) {
    if (!open)
        return null;
    return (<Modal open={open} onClose={onClose} title={title} maxWidth="max-w-md">
      <div className="flex items-start gap-3">
        <div className="rounded-full bg-amber-100 p-2 text-amber-700">
          <AlertTriangle className="h-5 w-5"/>
        </div>
        <p className="text-sm text-slate-600">{message}</p>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
          Cancel
        </button>
        <button onClick={onConfirm} disabled={loading} className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-50">
          {loading && <Loader2 className="h-4 w-4 animate-spin"/>}
          {confirmLabel}
        </button>
      </div>
    </Modal>);
}
export function LoadingState({ label = "Loading data..." }) {
    return (<div className="flex flex-col items-center justify-center rounded-[16px] border border-[#E5EEEE] bg-white py-16 text-slate-500 shadow-[0_4px_20px_-4px_rgba(0,63,61,0.06)] dark:border-[#1E3534] dark:bg-[#112222] dark:text-slate-400">
      <Loader2 className="h-7 w-7 animate-spin text-[#005F5B] dark:text-[#A8DCD5]"/>
      <p className="mt-2 text-sm font-medium">{label}</p>
    </div>);
}
export function EmptyState({ title, description, action, }) {
    return (<div className="flex flex-col items-center justify-center rounded-[16px] border border-dashed border-[#CBE6E2] bg-white px-6 py-12 text-center dark:border-[#244240] dark:bg-[#112222]">
      <p className="text-sm font-semibold text-[#101828] dark:text-white">{title}</p>
      {description && <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>);
}
