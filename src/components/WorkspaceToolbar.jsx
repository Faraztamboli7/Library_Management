"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Check,
  CheckCheck,
  ChevronDown,
  LogOut,
  ChevronLeft,
  Moon,
  Search,
  Sun,
  UserCircle,
} from "lucide-react";

function formatRelativeTime(iso) {
  if (!iso) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

export default function WorkspaceToolbar({
  title,
  modules = [],
  notificationHref,
  notificationCount: initialCount = 0,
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
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(initialCount);

  const profileRef = useRef(null);
  const notifRef = useRef(null);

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

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications?limit=15", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setNotifications(data.notifications ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    const storedTheme = window.localStorage.getItem("sahyadri-dashboard-theme");
    const enabled = storedTheme === "dark";
    setDarkMode(enabled);
    document.documentElement.dataset.theme = enabled ? "dark" : "light";
    document.documentElement.classList.toggle("dark", enabled);
  }, []);

  useEffect(() => {
    fetchNotifications();

    let eventSource;
    try {
      eventSource = new EventSource("/api/notifications/stream");
      eventSource.addEventListener("notification", (event) => {
        try {
          const incoming = JSON.parse(event.data);
          setNotifications((prev) => {
            if (prev.some((n) => n.id === incoming.id)) return prev;
            return [incoming, ...prev].slice(0, 20);
          });
          setUnreadCount((c) => c + 1);
        } catch {
          // Ignore malformed event
        }
      });
    } catch {
      // SSE unsupported fallback
    }

    const handleRefreshEvent = () => fetchNotifications();
    window.addEventListener("librarypro:notifications-updated", handleRefreshEvent);

    return () => {
      eventSource?.close();
      window.removeEventListener("librarypro:notifications-updated", handleRefreshEvent);
    };
  }, [fetchNotifications]);

  useEffect(() => {
    const handleOutside = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setNotifOpen(false);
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

  const markAsRead = async (notificationId, event) => {
    event?.stopPropagation();
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, is_read: true } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
    try {
      await fetch("/api/notifications/read", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId }),
      });
      window.dispatchEvent(new Event("librarypro:notifications-updated"));
    } catch {
      // Non-blocking
    }
  };

  const markAllAsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
    try {
      await fetch("/api/notifications/read", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
      window.dispatchEvent(new Event("librarypro:notifications-updated"));
    } catch {
      // Non-blocking
    }
  };

  const handleNotificationClick = async (n) => {
    if (!n.is_read) {
      await markAsRead(n.id);
    }
    setNotifOpen(false);
    const fallbackHref = notificationHref?.replace(/\/notifications\/?$/, "") || "/";
    const destination =
      n.action_url && n.action_url !== notificationHref
        ? n.action_url
        : fallbackHref;
    router.push(destination);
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

        {/* Notification Bell + Real-Time Popup */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            className="relative flex h-9 w-9 items-center justify-center rounded-full text-[#101828] transition hover:bg-[#F0F8F8] hover:text-[#005F5B] dark:text-slate-200 dark:hover:bg-[#1A3130]"
            aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
            aria-expanded={notifOpen}
            title="Notifications"
          >
            <Bell className="h-[18px] w-[18px]" strokeWidth={2} />
            {unreadCount > 0 && (
              <span className="absolute right-0.5 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white dark:ring-[#112222]">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-12 z-50 w-80 overflow-hidden rounded-2xl border border-[#E5EEEE] bg-white shadow-xl dark:border-[#1E3534] dark:bg-[#112222] sm:w-96">
              <div className="flex items-center justify-between border-b border-[#E5EEEE] px-4 py-3 dark:border-[#1E3534]">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#101828] dark:text-white">
                    Notifications
                  </span>
                  {unreadCount > 0 && (
                    <span className="rounded-full bg-[#E6F4F2] px-2 py-0.5 text-[10px] font-bold text-[#005F5B] dark:bg-[#183534] dark:text-[#A8DCD5]">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllAsRead}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#005F5B] hover:underline dark:text-[#A8DCD5]"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark All as Read
                  </button>
                )}
              </div>

              <div className="max-h-80 divide-y divide-[#F0F6F6] overflow-y-auto dark:divide-[#1E3534]">
                {notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center text-xs text-slate-400">
                    You&apos;re all caught up! No notifications yet.
                  </div>
                ) : (
                  notifications.slice(0, 8).map((n) => (
                    <div
                      key={n.id}
                      onClick={() => handleNotificationClick(n)}
                      className={`flex cursor-pointer items-start justify-between gap-2.5 px-4 py-3 transition-colors hover:bg-[#F5FBFB] dark:hover:bg-[#162C2B] ${
                        n.is_read
                          ? "bg-white dark:bg-[#112222]"
                          : "bg-[#F0F8F8]/70 dark:bg-[#162C2B]/70"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {!n.is_read && (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500" />
                          )}
                          <p className="truncate text-xs font-semibold text-[#101828] dark:text-white">
                            {n.title}
                          </p>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-4 text-slate-500 dark:text-slate-400">
                          {n.message}
                        </p>
                        <p className="mt-1 text-[10px] text-slate-400">
                          {formatRelativeTime(n.published_at)}
                        </p>
                      </div>
                      {!n.is_read && (
                        <button
                          type="button"
                          onClick={(e) => markAsRead(n.id, e)}
                          title="Mark as read"
                          className="shrink-0 rounded-lg border border-[#E5EEEE] bg-white p-1.5 text-[#005F5B] transition hover:bg-[#E6F4F2] dark:border-[#244240] dark:bg-[#182E2D] dark:text-[#A8DCD5]"
                        >
                          <Check className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>

              <Link
                href={notificationHref}
                onClick={() => setNotifOpen(false)}
                className="block border-t border-[#E5EEEE] py-2.5 text-center text-xs font-semibold text-[#005F5B] transition hover:bg-[#F0F8F8] dark:border-[#1E3534] dark:text-[#A8DCD5] dark:hover:bg-[#182E2D]"
              >
                View All Notifications
              </Link>
            </div>
          )}
        </div>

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
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotifOpen(false);
            }}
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
