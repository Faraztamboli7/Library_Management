"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  ChevronDown,
  LogOut,
  ChevronLeft,
  Moon,
  Search,
  Sun,
  UserCircle,
} from "lucide-react";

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
  onSignOut,
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);

  const results = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return [];
    return modules
      .filter((module) => module.label.toLowerCase().includes(normalizedQuery))
      .slice(0, 6);
  }, [modules, query]);

  const initials = userName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  useEffect(() => {
    const storedTheme = window.localStorage.getItem("sahyadri-dashboard-theme");
    const enabled = storedTheme === "dark";
    setDarkMode(enabled);
    document.documentElement.dataset.theme = enabled ? "dark" : "light";
    document.documentElement.classList.toggle("dark", enabled);
  }, []);

  useEffect(() => {
    const handleOutside = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const toggleTheme = () => {
    const nextDarkMode = !darkMode;
    setDarkMode(nextDarkMode);
    window.localStorage.setItem("sahyadri-dashboard-theme", nextDarkMode ? "dark" : "light");
    document.documentElement.dataset.theme = nextDarkMode ? "dark" : "light";
    document.documentElement.classList.toggle("dark", nextDarkMode);
  };

  const openFirstResult = (event) => {
    event.preventDefault();
    if (!results.length) return;
    router.push(results[0].href);
    setQuery("");
    setSearchOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full shrink-0 items-center justify-between gap-3 border-b border-[#E5EEEE] bg-white px-4 transition-colors dark:border-[#1E3534] dark:bg-[#112222] sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          className="rounded-xl p-2 text-[#101828] transition hover:bg-[#F0F8F8] hover:text-[#005F5B] dark:text-slate-200 dark:hover:bg-[#1A3130]"
          aria-label="Toggle navigation"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <h1 className="truncate text-sm font-semibold text-[#101828] dark:text-white sm:text-base lg:hidden">
          {title}
        </h1>
      </div>

      <form
        onSubmit={openFirstResult}
        className="relative hidden w-full max-w-[440px] flex-1 md:block"
        role="search"
      >
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onFocus={() => setSearchOpen(true)}
          onBlur={() => window.setTimeout(() => setSearchOpen(false), 120)}
          placeholder="Search across modules..."
          aria-label="Search across modules"
          className="h-10 w-full rounded-full border border-[#E5EEEE] bg-[#F4F8F8] pl-10 pr-4 text-[13px] text-[#101828] outline-none transition placeholder:text-slate-400 focus:border-[#005F5B] focus:bg-white focus:ring-4 focus:ring-[#005F5B]/10 dark:border-[#223B3A] dark:bg-[#182E2D] dark:text-white"
        />
        {searchOpen && query.trim() && (
          <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-2xl border border-[#E5EEEE] bg-white p-1.5 shadow-xl dark:border-[#1E3534] dark:bg-[#112222]">
            {results.length ? (
              results.map((result) => {
                const Icon = result.icon;
                return (
                  <Link
                    key={result.href}
                    href={result.href}
                    onMouseDown={() => {
                      setQuery("");
                      setSearchOpen(false);
                    }}
                    className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-[#101828] transition hover:bg-[#E6F4F2] hover:text-[#005F5B] dark:text-slate-200 dark:hover:bg-[#182E2D]"
                  >
                    <Icon className="h-4 w-4 text-[#005F5B] dark:text-[#A8DCD5]" />
                    {result.label}
                  </Link>
                );
              })
            ) : (
              <p className="px-3 py-3 text-xs text-slate-500">No matching modules.</p>
            )}
          </div>
        )}
      </form>

      <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
        {leading}
        <Link
          href={notificationHref}
          className="relative flex h-9 w-9 items-center justify-center rounded-full text-[#101828] transition hover:bg-[#F0F8F8] hover:text-[#005F5B] dark:text-slate-200 dark:hover:bg-[#1A3130]"
          aria-label={`Notifications${notificationCount ? `, ${notificationCount} unread` : ""}`}
          title="Notifications"
        >
          <Bell className="h-[18px] w-[18px]" strokeWidth={2} />
          {notificationCount > 0 && (
            <span className="absolute right-0.5 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white dark:ring-[#112222]">
              {notificationCount > 9 ? "9+" : notificationCount}
            </span>
          )}
        </Link>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={darkMode ? "Switch to light theme" : "Switch to dark theme"}
          title={darkMode ? "Switch to light theme" : "Switch to dark theme"}
          className="flex h-9 w-9 items-center justify-center rounded-full text-[#101828] transition hover:bg-[#F0F8F8] hover:text-[#005F5B] dark:text-slate-200 dark:hover:bg-[#1A3130]"
        >
          {darkMode ? (
            <Moon className="h-[18px] w-[18px]" strokeWidth={2} />
          ) : (
            <Sun className="h-[18px] w-[18px]" strokeWidth={2} />
          )}
        </button>

        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => setProfileOpen((prev) => !prev)}
            aria-expanded={profileOpen}
            className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 transition hover:bg-[#F0F8F8] dark:hover:bg-[#1A3130] sm:gap-2"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#D9F0EC] text-xs font-bold text-[#005F5B] dark:bg-[#1A3B39] dark:text-[#A8DCD5]">
              {initials || "LO"}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 top-12 z-50 w-52 overflow-hidden rounded-2xl border border-[#E5EEEE] bg-white shadow-xl dark:border-[#1E3534] dark:bg-[#112222]">
              <div className="border-b border-[#E5EEEE] px-4 py-3 dark:border-[#1E3534]">
                <p className="truncate text-xs font-semibold text-[#101828] dark:text-white">
                  {userName}
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {userRole}
                </p>
              </div>
              <div className="p-1.5">
                <Link
                  href={profileHref}
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#101828] hover:bg-[#F0F8F8] dark:text-slate-200 dark:hover:bg-[#182E2D]"
                >
                  <UserCircle className="h-4 w-4 text-[#005F5B] dark:text-[#A8DCD5]" />
                  My Profile
                </Link>
                {onSignOut && (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onSignOut();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
