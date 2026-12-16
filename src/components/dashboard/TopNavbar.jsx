"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  Bell,
  Sun,
  Moon,
  ChevronDown,
  Menu,
  UserCircle,
  Settings,
  LogOut,
  BookOpen,
  Users,
  CheckCheck,
} from "lucide-react";

const SAMPLE_SEARCH_ITEMS = [
  { type: "Book", title: "Clean Code", subtitle: "Robert C. Martin • Available", href: "/admin/books" },
  { type: "Book", title: "Effective Java", subtitle: "Joshua Bloch • Due 18 Dec", href: "/admin/books" },
  { type: "Book", title: "Data Structures & Algorithms", subtitle: "Narasimha Karumanchi", href: "/admin/books" },
  { type: "Member", title: "Rohit Deshmukh", subtitle: "ID #LIB-2048 • Renewed", href: "/admin/students" },
  { type: "Member", title: "Alex Kumar", subtitle: "ID #LIB-1982 • Active", href: "/admin/students" },
  { type: "Member", title: "Sneha Patil", subtitle: "ID #LIB-2104 • Active", href: "/admin/students" },
];

const INITIAL_NOTIFICATIONS = [
  {
    id: 1,
    title: "2 books due for return soon",
    detail: "Effective Java & Clean Code due within 4 days",
    time: "10m ago",
    unread: true,
  },
  {
    id: 2,
    title: "Membership renewed",
    detail: "Rohit Deshmukh renewed Annual Plan",
    time: "2h ago",
    unread: true,
  },
  {
    id: 3,
    title: "New catalog batch added",
    detail: "18 computer science titles indexed",
    time: "Yesterday",
    unread: false,
  },
];

export default function TopNavbar({
  onOpenMobileMenu,
  darkMode,
  onToggleDarkMode,
  userEmail = "owner@librarypro.in",
  userName = "Library Owner",
  onSignOut,
}) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState(INITIAL_NOTIFICATIONS);

  const notifRef = useRef(null);
  const profileRef = useRef(null);
  const searchRef = useRef(null);

  const unreadCount = notifications.filter((n) => n.unread).length;

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredSearch = searchQuery.trim()
    ? SAMPLE_SEARCH_ITEMS.filter(
        (item) =>
          item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          item.subtitle.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : [];

  const markAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#E5EEEE] bg-white px-4 transition-colors dark:border-[#1E3534] dark:bg-[#112222] sm:px-7">
      {/* Left: Mobile Menu Button */}
      <div className="flex items-center gap-3 lg:w-32">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="rounded-xl p-2 text-[#101828] hover:bg-[#F0F8F8] dark:text-slate-200 dark:hover:bg-[#1A3130] lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>

      {/* Center: Global Search Bar */}
      <div ref={searchRef} className="relative mx-2 flex-1 max-w-md">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search books, members..."
            className="h-10 w-full rounded-full border border-[#E5EEEE] bg-[#F4F8F8] pl-10 pr-4 text-[13px] text-[#101828] placeholder:text-slate-400 transition-colors focus:border-[#005F5B] focus:bg-white focus:outline-none dark:border-[#223B3A] dark:bg-[#182E2D] dark:text-white dark:placeholder:text-slate-400"
          />
        </div>

        {searchFocused && searchQuery.trim().length > 0 && (
          <div className="absolute left-0 right-0 top-12 z-50 overflow-hidden rounded-2xl border border-[#E5EEEE] bg-white shadow-lg dark:border-[#1E3534] dark:bg-[#112222]">
            {filteredSearch.length === 0 ? (
              <div className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                No books or members matching &ldquo;{searchQuery}&rdquo;
              </div>
            ) : (
              <div className="divide-y divide-[#F0F6F6] dark:divide-[#1E3534]">
                {filteredSearch.map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setSearchFocused(false);
                      setSearchQuery("");
                      router.push(item.href);
                    }}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[#F0F8F8] dark:hover:bg-[#182E2D]"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E6F4F2] text-[#005F5B] dark:bg-[#1A3736] dark:text-[#A8DCD5]">
                      {item.type === "Book" ? (
                        <BookOpen className="h-4 w-4" />
                      ) : (
                        <Users className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-[#101828] dark:text-white">
                        {item.title}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {item.subtitle}
                      </p>
                    </div>
                    <span className="rounded-full bg-[#F0F8F8] px-2 py-0.5 text-[10px] font-semibold text-[#005F5B] dark:bg-[#1A3736] dark:text-[#A8DCD5]">
                      {item.type}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right: Notification, Theme Toggle, Profile */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Notification Bell */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            aria-label="Notifications"
            className="relative flex h-9 w-9 items-center justify-center rounded-full text-[#101828] transition-colors hover:bg-[#F0F8F8] dark:text-slate-200 dark:hover:bg-[#1A3130]"
          >
            <Bell className="h-[18px] w-[18px]" strokeWidth={2} />
            {unreadCount > 0 && (
              <span className="absolute right-1 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white dark:ring-[#112222]">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-11 z-50 w-80 overflow-hidden rounded-2xl border border-[#E5EEEE] bg-white shadow-xl dark:border-[#1E3534] dark:bg-[#112222]">
              <div className="flex items-center justify-between border-b border-[#E5EEEE] px-4 py-3 dark:border-[#1E3534]">
                <span className="text-xs font-semibold text-[#101828] dark:text-white">
                  Notifications ({unreadCount} unread)
                </span>
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#005F5B] hover:underline dark:text-[#A8DCD5]"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all read
                </button>
              </div>
              <div className="divide-y divide-[#F1F6F6] dark:divide-[#1E3534]">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`px-4 py-3 transition-colors ${
                      n.unread
                        ? "bg-[#F5FBFB] dark:bg-[#162C2B]"
                        : "bg-white dark:bg-[#112222]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-[#101828] dark:text-white">
                        {n.title}
                      </p>
                      <span className="shrink-0 text-[10px] text-slate-400">{n.time}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {n.detail}
                    </p>
                  </div>
                ))}
              </div>
              <Link
                href="/admin/notifications"
                onClick={() => setNotifOpen(false)}
                className="block border-t border-[#E5EEEE] py-2.5 text-center text-xs font-semibold text-[#005F5B] hover:bg-[#F0F8F8] dark:border-[#1E3534] dark:text-[#A8DCD5] dark:hover:bg-[#182E2D]"
              >
                View all notifications
              </Link>
            </div>
          )}
        </div>

        {/* Light / Dark Mode Toggle */}
        <button
          type="button"
          onClick={onToggleDarkMode}
          aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
          title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
          className="flex h-9 w-9 items-center justify-center rounded-full text-[#101828] transition-colors hover:bg-[#F0F8F8] dark:text-slate-200 dark:hover:bg-[#1A3130]"
        >
          {darkMode ? (
            <Moon className="h-[18px] w-[18px]" strokeWidth={2} />
          ) : (
            <Sun className="h-[18px] w-[18px]" strokeWidth={2} />
          )}
        </button>

        {/* User Profile Avatar & Dropdown */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotifOpen(false);
            }}
            className="flex items-center gap-1.5 rounded-full py-1 pl-1 pr-2 transition-colors hover:bg-[#F0F8F8] dark:hover:bg-[#1A3130]"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#D9F0EC] text-xs font-bold text-[#005F5B] dark:bg-[#1A3B39] dark:text-[#A8DCD5]">
              LO
            </div>
            <ChevronDown className="h-4 w-4 text-slate-500 dark:text-slate-400" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 top-12 z-50 w-56 overflow-hidden rounded-2xl border border-[#E5EEEE] bg-white shadow-xl dark:border-[#1E3534] dark:bg-[#112222]">
              <div className="border-b border-[#E5EEEE] px-4 py-3 dark:border-[#1E3534]">
                <p className="text-xs font-semibold text-[#101828] dark:text-white">
                  {userName}
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {userEmail}
                </p>
              </div>
              <div className="p-1.5">
                <Link
                  href="/admin/profile"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#101828] hover:bg-[#F0F8F8] dark:text-slate-200 dark:hover:bg-[#182E2D]"
                >
                  <UserCircle className="h-4 w-4 text-[#005F5B] dark:text-[#A8DCD5]" />
                  My Profile
                </Link>
                <Link
                  href="/admin/settings"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#101828] hover:bg-[#F0F8F8] dark:text-slate-200 dark:hover:bg-[#182E2D]"
                >
                  <Settings className="h-4 w-4 text-[#005F5B] dark:text-[#A8DCD5]" />
                  Settings
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onSignOut?.();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
