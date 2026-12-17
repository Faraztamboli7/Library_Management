"use client";
import React, { useEffect, useRef, useState } from "react";
import { X, Loader2, AlertTriangle, Check, ChevronDown } from "lucide-react";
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
export function StatCard({ title, value, subtitle, icon: Icon, trend, color = "blue", dashboardStyle = false, }) {
    const palette = {
        blue: "bg-[#E0F2FE] text-[#01526D] border-[#BAE6FD]",
        emerald: "bg-emerald-100 text-emerald-800 border-emerald-200",
        amber: "bg-amber-50 text-amber-700 border-amber-100",
        rose: "bg-rose-50 text-rose-700 border-rose-100",
        indigo: "bg-sky-50 text-sky-700 border-sky-100",
        slate: "bg-slate-100 text-slate-700 border-slate-200",
        violet: "bg-violet-50 text-violet-700 border-violet-100",
    };
    return (<div className={`rounded-2xl border bg-white p-4 transition-all hover:-translate-y-0.5 ${
      dashboardStyle
        ? "admin-dashboard-stat border-[#dcefed] shadow-[0_5px_18px_rgba(15,118,110,0.07)] hover:shadow-[0_10px_24px_rgba(15,118,110,0.12)]"
        : "border-[#E2E8F0] shadow-[0_2px_6px_rgba(15,23,42,0.04)] hover:shadow-[0_8px_20px_rgba(15,23,42,0.08)]"
    }`}>
      <div className={`flex gap-3 ${dashboardStyle ? "items-center" : "items-start justify-between"}`}>
        <div className={dashboardStyle ? "order-2 min-w-0 flex-1" : ""}>
          <p className={`text-xs font-medium ${dashboardStyle ? "text-[#102A43]" : "uppercase tracking-wider text-[#64748B]"}`}>{title}</p>
          <p className={`mt-1.5 text-2xl font-bold ${dashboardStyle ? "text-[#102A43]" : "text-[#0F172A]"}`}>{value}</p>
          {subtitle && <p className={`mt-1 text-xs ${dashboardStyle ? "text-[#64748B]" : "text-[#64748B]"}`}>{subtitle}</p>}
          {trend && <p className="mt-1 text-xs font-medium text-emerald-700">{trend}</p>}
        </div>
        <div className={`shrink-0 border ${
          dashboardStyle
            ? "order-1 rounded-full border-[#d5efeb] bg-[#DDF4F1] p-3 text-[#0F766E]"
            : `rounded-xl p-2.5 ${palette[color]}`
        }`}>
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
export function PageHeader({ title, subtitle, description, actions, dashboardStyle = false, }) {
    const supportingText = subtitle ?? description;
    return (<div className={`mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${dashboardStyle ? "dashboard-page-header" : ""}`}>
      <div>
        <h1 className={`text-xl font-bold tracking-tight sm:text-2xl ${
          dashboardStyle ? "border-l-4 border-[#0D9488] pl-4 text-[#102A43]" : "text-slate-900"
        }`}>{title}</h1>
        {supportingText && <p className={`mt-1 text-sm ${dashboardStyle ? "pl-4 text-[#526B78]" : "text-slate-600"}`}>{supportingText}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>);
}
export function StyledDropdown({ value, options, onChange, label, className = "", triggerClassName = "", required = false, disabled = false }) {
    const [open, setOpen] = useState(false);
    const [invalid, setInvalid] = useState(false);
    const containerRef = useRef(null);
    const triggerRef = useRef(null);
    const selectedOption = options.find((option) => option.value === value) ?? options[0];

    useEffect(() => {
        if (!open || disabled) return undefined;
        const selectedElement = containerRef.current?.querySelector('[role="option"][aria-selected="true"]');
        (selectedElement ?? containerRef.current?.querySelector('[role="option"]'))?.focus();
        const handlePointerDown = (event) => {
            if (!containerRef.current?.contains(event.target)) setOpen(false);
        };
        const handleKeyDown = (event) => {
            if (event.key === "Escape") {
                setOpen(false);
                triggerRef.current?.focus();
            }
        };
        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [open, disabled]);

    return (
      <div ref={containerRef} className={`relative ${className}`}>
        <button
          ref={triggerRef}
          type="button"
          aria-label={label}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-required={required || undefined}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          onClick={() => setOpen((current) => !current)}
          onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setOpen(true);
              }
          }}
          className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border bg-white px-3 py-2 text-left text-sm text-[#0B3D33] transition ${triggerClassName} ${
            invalid
              ? "border-rose-500 ring-2 ring-rose-100"
              : open
              ? "border-[#0B3D33] ring-2 ring-[#0B3D33]/15"
              : "border-[#d5e2dd] hover:border-[#9bbdb1]"
          } disabled:cursor-not-allowed disabled:bg-[#F0F8F8] disabled:text-slate-400`}
        >
          <span className="truncate">{selectedOption?.label ?? ""}</span>
          <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 text-[#0B3D33] transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {required && (
          <select
            aria-hidden="true"
            className="sr-only"
            tabIndex={-1}
            required
            disabled={disabled}
            value={value}
            onChange={(event) => {
                onChange(event.target.value);
                setInvalid(false);
            }}
            onInvalid={(event) => {
                event.preventDefault();
                setInvalid(true);
                triggerRef.current?.focus();
            }}
          >
            {options.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        )}
        {open && !disabled && (
          <div
            role="listbox"
            aria-label={label}
            className="absolute right-0 top-full z-40 mt-2 max-h-64 min-w-full w-max max-w-[min(22rem,85vw)] overflow-y-auto rounded-xl border border-[#d5e2dd] bg-white p-1.5 shadow-[0_12px_30px_rgba(11,61,51,0.16)]"
          >
            {options.map((option) => {
                const selected = option.value === value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onKeyDown={(event) => {
                        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
                        event.preventDefault();
                        const optionElements = Array.from(containerRef.current?.querySelectorAll('[role="option"]') ?? []);
                        const currentIndex = optionElements.indexOf(event.currentTarget);
                        const direction = event.key === "ArrowDown" ? 1 : -1;
                        const nextIndex = (currentIndex + direction + optionElements.length) % optionElements.length;
                        optionElements[nextIndex]?.focus();
                    }}
                    onClick={() => {
                        onChange(option.value);
                        setInvalid(false);
                        setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition ${
                      selected
                        ? "bg-[#e4f2ed] font-semibold text-[#0B3D33]"
                        : "text-slate-700 hover:bg-[#f1f8f5] hover:text-[#0B3D33]"
                    }`}
                  >
                    <span className="truncate">{option.label}</span>
                    {selected && <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-[#0B3D33]" />}
                  </button>
                );
            })}
          </div>
        )}
      </div>
    );
}
export function Modal({ open, onClose, title, children, maxWidth = "max-w-lg", className = "" }) {
    if (!open)
        return null;
    return (<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className={`w-full ${maxWidth} ${className} max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl`}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4">
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
            <X className="h-5 w-5"/>
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>);
}
export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = "Confirm", loading = false, className = "" }) {
    if (!open)
        return null;
    return (<Modal open={open} onClose={onClose} title={title} maxWidth="max-w-md" className={className}>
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
    return (<div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-slate-500">
      <Loader2 className="h-7 w-7 animate-spin text-blue-600"/>
      <p className="mt-2 text-sm font-medium">{label}</p>
    </div>);
}
export function EmptyState({ title, description, action, }) {
    return (<div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <p className="text-sm font-semibold text-slate-800">{title}</p>
      {description && <p className="mt-1 max-w-md text-xs text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>);
}
