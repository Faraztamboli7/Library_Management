"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, X } from "lucide-react";

export default function RoleSidebar({
  brandName = "Sahyadri Library",
  brandSubtitle = "Library Management System",
  homeHref = "/admin",
  navGroups = [],
  collapsed = false,
  mobileOpen = false,
  onCloseMobile,
  onSignOut,
  signOutLabel = "Sign Out",
}) {
  const pathname = usePathname();

  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-slate-950/45 backdrop-blur-[1px] lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[270px] flex-col overflow-hidden bg-gradient-to-b from-[#003F3D] via-[#004A47] to-[#005C58] text-white shadow-xl transition-all duration-200 ease-out ${
          collapsed ? "lg:w-[80px]" : "lg:w-[270px]"
        } ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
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
        <div className="relative z-10 flex items-center justify-between px-4 pb-4 pt-5">
          {!collapsed ? (
            <Link
              href={homeHref}
              onClick={onCloseMobile}
              className="flex min-w-0 items-center gap-3"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-0.5 ring-1 ring-white/25">
                <img src="/images/sahyadri-logo.jpg" alt={brandName} className="h-full w-full rounded-lg object-contain" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[16px] font-bold tracking-tight text-white">
                  {brandName}
                </span>
                <span className="mt-0.5 block truncate text-[10.5px] font-medium text-[#A8DCD5]">
                  {brandSubtitle}
                </span>
              </span>
            </Link>
          ) : (
            <Link
              href={homeHref}
              onClick={onCloseMobile}
              aria-label={`${brandName} home`}
              className="mx-auto flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-white p-0.5 ring-1 ring-white/25"
            >
              <img src="/images/sahyadri-logo.jpg" alt={brandName} className="h-full w-full rounded-lg object-contain" />
            </Link>
          )}

          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="hide-scrollbar relative z-10 min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 py-2">
          {navGroups.map((group) => (
            <div key={group.label} className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === homeHref
                    ? pathname === item.href
                    : pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onCloseMobile}
                    title={collapsed ? item.label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={`group flex items-center gap-3 rounded-full px-3.5 py-2.5 text-[13.5px] transition-all duration-150 ${
                      active
                        ? "bg-gradient-to-r from-[#A8DCD5]/30 to-[#A8DCD5]/10 font-semibold text-white shadow-[0_2px_12px_rgba(0,0,0,0.14)] ring-1 ring-white/25"
                        : "font-medium text-white/85 hover:bg-white/10 hover:text-white"
                    } ${collapsed ? "justify-center px-0" : ""}`}
                  >
                    <Icon
                      className={`h-[18px] w-[18px] shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                        active ? "text-white" : "text-[#A8DCD5]/90 group-hover:text-white"
                      }`}
                      strokeWidth={1.9}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Sign Out Footer */}
        <div className="relative z-10 border-t border-white/10 p-3.5">
          <button
            type="button"
            onClick={onSignOut}
            className={`flex w-full items-center gap-3 rounded-xl border border-white/20 bg-white/5 px-3.5 py-2.5 text-[13.5px] font-medium text-white/90 transition hover:bg-white/15 hover:text-white ${
              collapsed ? "justify-center px-0" : ""
            }`}
          >
            <LogOut className="h-[18px] w-[18px] shrink-0 text-[#A8DCD5]" strokeWidth={2} />
            {!collapsed && <span>{signOutLabel}</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
