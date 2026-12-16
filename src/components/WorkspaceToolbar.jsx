"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, ChevronDown, Menu, Moon, Search, Sun } from "lucide-react";

export default function WorkspaceToolbar({
  title,
  modules = [],
  notificationHref,
  notificationCount = 0,
  profileHref,
  userName = "Library User",
  userRole,
  leading,
  onMenuClick,
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const results = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return [];
    return modules.filter((module) => module.label.toLowerCase().includes(normalizedQuery)).slice(0, 6);
  }, [modules, query]);
  const initials = userName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

  useEffect(() => {
    const storedTheme = window.localStorage.getItem("sahyadri-dashboard-theme");
    const enabled = storedTheme === "dark";
    setDarkMode(enabled);
    document.documentElement.dataset.theme = enabled ? "dark" : "light";
  }, []);

  const toggleTheme = () => {
    const nextDarkMode = !darkMode;
    setDarkMode(nextDarkMode);
    window.localStorage.setItem("sahyadri-dashboard-theme", nextDarkMode ? "dark" : "light");
    document.documentElement.dataset.theme = nextDarkMode ? "dark" : "light";
  };

  const openFirstResult = (event) => {
    event.preventDefault();
    if (!results.length) return;
    router.push(results[0].href);
    setQuery("");
    setSearchOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 flex h-[76px] shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button onClick={onMenuClick} className="rounded-xl p-2 text-slate-600 transition hover:bg-slate-100 hover:text-[#0B3D32]" aria-label="Toggle navigation">
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="truncate text-sm font-semibold text-slate-900 sm:text-base">{title}</h1>
      </div>

      <form onSubmit={openFirstResult} className="relative hidden w-full max-w-[460px] flex-1 md:block" role="search">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onFocus={() => setSearchOpen(true)}
          onBlur={() => window.setTimeout(() => setSearchOpen(false), 120)}
          placeholder="Search across modules..."
          aria-label="Search across modules"
          className="h-11 w-full rounded-full border border-slate-200 bg-slate-50/80 pl-10 pr-4 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#0F5144]/40 focus:bg-white focus:ring-4 focus:ring-[#0F5144]/5"
        />
        {searchOpen && query.trim() && (
          <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
            {results.length ? results.map((result) => {
              const Icon = result.icon;
              return <Link key={result.href} href={result.href} onMouseDown={() => { setQuery(""); setSearchOpen(false); }} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-700 transition hover:bg-emerald-50 hover:text-[#0B3D32]">
                <Icon className="h-4 w-4 text-[#0F5144]" />{result.label}
              </Link>;
            }) : <p className="px-3 py-3 text-xs text-slate-500">No matching modules.</p>}
          </div>
        )}
      </form>

      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        {leading}
        <Link href={notificationHref} className="relative rounded-xl p-2.5 text-slate-500 transition hover:bg-emerald-50 hover:text-[#0B3D32]" aria-label={`Notifications${notificationCount ? `, ${notificationCount} unread` : ""}`} title="Notifications">
          <Bell className="h-[18px] w-[18px]" />
          {notificationCount > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white">{notificationCount > 9 ? "9+" : notificationCount}</span>}
        </Link>
        <button type="button" onClick={toggleTheme} aria-label={darkMode ? "Switch to light theme" : "Switch to dark theme"} title={darkMode ? "Switch to light theme" : "Switch to dark theme"} className="rounded-xl p-2.5 text-slate-500 transition hover:bg-slate-100 hover:text-[#0B3D32]">
          {darkMode ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
        </button>
        <Link href={profileHref} className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-2.5 transition hover:border-[#0F5144]/30 hover:bg-emerald-50/40 sm:gap-2.5 sm:pl-1.5 sm:pr-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D8EEE8] text-[11px] font-bold text-[#0B3D32]">{initials || "LO"}</span>
          <span className="hidden min-w-0 text-left sm:block"><span className="block max-w-28 truncate text-xs font-semibold text-slate-800">{userName}</span><span className="block text-[10px] text-slate-500">{userRole}</span></span>
          <ChevronDown className="hidden h-3.5 w-3.5 text-slate-400 sm:block" />
        </Link>
      </div>
    </header>
  );
}
