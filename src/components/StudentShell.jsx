"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  User,
  CreditCard,
  Armchair,
  BookOpen,
  BookMarked,
  UserCheck,
  Wallet,
  Lock,
  FileText,
  ListChecks,
  FileSpreadsheet,
  ClipboardCheck,
  TrendingUp,
  Bell,
  MessageSquare,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getStudentContext } from "@/lib/student-context";

const StudentCtx = createContext({ ctx: null, refreshCtx: () => {} });
export const useStudentContext = () => useContext(StudentCtx);

const NAV_GROUPS = [
  {
    label: "Learning",
    items: [
      { label: "Dashboard", href: "/student", icon: LayoutDashboard },
      { label: "Book catalog", href: "/student/books", icon: BookOpen },
      { label: "Issued books", href: "/student/issued-books", icon: BookMarked },
      { label: "Study materials", href: "/student/study-materials", icon: FileText },
      { label: "MPSC syllabus", href: "/student/syllabus", icon: ListChecks },
      { label: "Past exam papers", href: "/student/pyq", icon: FileSpreadsheet },
      { label: "Mock tests", href: "/student/mock-tests", icon: ClipboardCheck },
      { label: "My progress", href: "/student/performance", icon: TrendingUp },
    ],
  },
  {
    label: "Library & account",
    items: [
      { label: "Membership", href: "/student/membership", icon: CreditCard },
      { label: "Seat booking", href: "/student/seat-booking", icon: Armchair },
      { label: "Attendance", href: "/student/attendance", icon: UserCheck },
      { label: "Payments", href: "/student/payments", icon: Wallet },
      { label: "Locker", href: "/student/locker", icon: Lock },
      { label: "Notifications", href: "/student/notifications", icon: Bell },
      { label: "Help & feedback", href: "/student/feedback", icon: MessageSquare },
      { label: "My profile", href: "/student/profile", icon: User },
    ],
  },
];

export default function StudentShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [ctx, setCtx] = useState(null);
  const [loading, setLoading] = useState(true);
  const activeItem = NAV_GROUPS.flatMap((group) => group.items).find((item) =>
    item.href === "/student" ? pathname === item.href : pathname.startsWith(item.href)
  );

  const loadCtx = useCallback(async () => {
    const res = await getStudentContext();
    if (!res) {
      router.replace("/login");
      return;
    }
    setCtx(res);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    loadCtx();
  }, [loadCtx]);

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f3f7f6]">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-6 py-4 shadow-xs">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          <span className="text-sm font-medium text-slate-700">Loading student portal...</span>
        </div>
      </div>
    );
  }

  return (
    <StudentCtx.Provider value={{ ctx, refreshCtx: loadCtx }}>
      <div className="min-h-screen bg-[#f3f7f6] lg:flex">
        {mobileOpen && (
          <button
            aria-label="Close navigation"
            className="fixed inset-0 z-40 bg-slate-950/35 backdrop-blur-[2px] lg:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}

        <aside
          style={{
            backgroundImage: "linear-gradient(rgba(255,255,255,0.62), rgba(255,255,255,0.72)), url('/images/library-sidebar-background.png')",
            backgroundPosition: "center",
            backgroundSize: "cover",
          }}
          className={`fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col border-r border-slate-200/80 bg-white transition-all duration-200 ${
            collapsed ? "lg:w-[84px]" : "lg:w-[264px]"
          } ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
        >
          <div className="flex h-[76px] shrink-0 items-center justify-between border-b border-slate-100 px-5">
            {!collapsed && (
              <Link href="/student" className="flex items-center gap-3 rounded-xl border border-white/70 bg-white/80 p-2.5 shadow-sm">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#DCEBE8] text-brand">
                  <BookOpen className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-sm font-bold tracking-tight text-slate-900">Sahyadri Library</span>
                  <span className="block text-[11px] font-medium text-slate-600">Student workspace</span>
                </span>
              </Link>
            )}
            {collapsed && (
              <Link href="/student" aria-label="Sahyadri Library home" className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[#DCEBE8] text-brand">
                <BookOpen className="h-5 w-5" />
              </Link>
            )}
            <button
              onClick={() => setCollapsed(!collapsed)}
              className="hidden rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 lg:inline-flex"
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
            <button
              onClick={() => setMobileOpen(false)}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
            {NAV_GROUPS.map((group) => (
              <div key={group.label}>
                {!collapsed && (
                  <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-600">
                    {group.label}
                  </p>
                )}
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = item.href === "/student"
                      ? pathname === item.href
                      : pathname.startsWith(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        title={collapsed ? item.label : undefined}
                        aria-current={active ? "page" : undefined}
                        className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                          active
                            ? "bg-[#DCEBE8] text-[#05483F]"
                            : "text-slate-700 hover:bg-white/70 hover:text-slate-950"
                        } ${collapsed ? "justify-center" : ""}`}
                      >
                        <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? "text-[#06635B]" : "text-slate-500"}`} />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          <div className="border-t border-slate-100 p-3">
            {!collapsed && (
              <div className="mb-2 flex items-center gap-3 rounded-xl bg-slate-50 p-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#C9DED9] text-xs font-bold text-[#05483F]">
                  {ctx?.fullName?.slice(0, 2).toUpperCase() ?? "ST"}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-800">{ctx?.fullName ?? "Library student"}</p>
                  <p className="truncate text-[10px] text-slate-500">{ctx?.enrollmentNo ?? "Student account"}</p>
                </div>
              </div>
            )}
            <button
              onClick={handleLogout}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-rose-50 hover:text-rose-700 ${
                collapsed ? "justify-center" : ""
              }`}
            >
              <LogOut className="h-[18px] w-[18px] shrink-0" />
              {!collapsed && <span>Sign out</span>}
            </button>
          </div>
        </aside>

        <div className={`flex min-h-screen min-w-0 flex-1 flex-col transition-[padding] duration-200 ${
          collapsed ? "lg:pl-[84px]" : "lg:pl-[264px]"
        }`}>
          <header className="sticky top-0 z-30 flex h-[76px] shrink-0 items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <button
                onClick={() => setMobileOpen(true)}
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900 sm:text-base">{activeItem?.label ?? "Library workspace"}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              <Link
                href="/student/notifications"
                className="rounded-xl border border-slate-200 p-2.5 text-slate-500 transition hover:bg-slate-50 hover:text-brand"
                title="Notifications"
                aria-label="Notifications"
              >
                <Bell className="h-[17px] w-[17px]" />
              </Link>
              <div className="hidden h-8 w-px bg-slate-200 sm:block" />
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#C9DED9] text-xs font-bold text-[#05483F] sm:hidden">
                {ctx?.fullName?.slice(0, 2).toUpperCase() ?? "ST"}
              </div>
              <div className="hidden text-right sm:block">
                <p className="text-xs font-semibold text-slate-800">{ctx?.fullName}</p>
                <p className="max-w-[200px] truncate text-[10px] text-slate-500">{ctx?.enrollmentNo}</p>
              </div>
            </div>
          </header>
          <main className="flex-1 p-3 sm:p-4 lg:p-5">{children}</main>
        </div>
      </div>
    </StudentCtx.Provider>
  );
}
