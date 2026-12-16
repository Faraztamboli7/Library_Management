"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  BookOpen,
  Users,
  ArrowLeftRight,
  CalendarCheck,
  Wallet,
  BarChart3,
  Settings,
  LogOut,
  X,
} from "lucide-react";

export const SIDEBAR_NAV_ITEMS = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { label: "Books", href: "/admin/books", icon: BookOpen },
  { label: "Members", href: "/admin/students", icon: Users },
  { label: "Issue / Return", href: "/admin/memberships", icon: ArrowLeftRight },
  { label: "Reservations", href: "/admin/study-halls", icon: CalendarCheck },
  { label: "Fines & Payments", href: "/admin/finance", icon: Wallet },
  { label: "Reports", href: "/admin/reports", icon: BarChart3 },
  { label: "Settings", href: "/admin/settings", icon: Settings },
];

export default function Sidebar({ mobileOpen, onCloseMobile, onSignOut }) {
  const pathname = usePathname();

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/45 backdrop-blur-[1px] lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[250px] flex-col overflow-hidden bg-gradient-to-b from-[#003F3D] via-[#004A47] to-[#005C58] text-white shadow-xl transition-transform duration-200 ease-out ${
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        {/* Decorative bottom wave matching reference UI */}
        <svg
          aria-hidden="true"
          viewBox="0 0 250 140"
          className="pointer-events-none absolute bottom-0 left-0 h-32 w-full opacity-20"
          preserveAspectRatio="none"
        >
          <path
            d="M0,65 C55,20 110,95 170,55 C210,30 232,45 250,60 L250,140 L0,140 Z"
            fill="#A8DCD5"
          />
          <path
            d="M0,95 C60,65 130,125 250,80 L250,140 L0,140 Z"
            fill="#002D2B"
          />
        </svg>

        {/* Brand Header */}
        <div className="relative z-10 flex items-center justify-between px-5 pb-5 pt-6">
          <Link href="/admin" className="flex items-center gap-3" onClick={onCloseMobile}>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25 backdrop-blur-xs">
              <BookOpen className="h-5 w-5 text-white" strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[17px] font-bold tracking-tight text-white">
                LibraryPro
              </p>
              <p className="truncate text-[11px] font-medium text-[#A8DCD5]">
                Library Management System
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="relative z-10 flex-1 space-y-1.5 overflow-y-auto px-3.5 py-2">
          {SIDEBAR_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onCloseMobile}
                className={`group flex items-center gap-3.5 rounded-full px-4 py-2.5 text-[13.5px] font-medium transition-all duration-150 ${
                  active
                    ? "bg-gradient-to-r from-[#A8DCD5]/30 to-[#A8DCD5]/10 text-white shadow-[0_2px_12px_rgba(0,0,0,0.14)] ring-1 ring-white/25"
                    : "text-white/85 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon
                  className={`h-[18px] w-[18px] shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                    active ? "text-white" : "text-[#A8DCD5]/90 group-hover:text-white"
                  }`}
                  strokeWidth={1.9}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Sign Out Footer */}
        <div className="relative z-10 border-t border-white/10 p-4">
          <button
            type="button"
            onClick={onSignOut}
            className="flex w-full items-center gap-3 rounded-xl border border-white/20 bg-white/5 px-4 py-2.5 text-[13.5px] font-medium text-white/90 transition-colors hover:bg-white/15 hover:text-white"
          >
            <LogOut className="h-4 w-4 shrink-0 text-[#A8DCD5]" strokeWidth={2} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
