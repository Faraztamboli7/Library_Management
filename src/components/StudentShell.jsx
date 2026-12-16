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
  MessageSquare,
  LogOut,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getStudentContext } from "@/lib/student-context";
import WorkspaceToolbar from "@/components/WorkspaceToolbar";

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
  const [loadError, setLoadError] = useState("");
  const [notificationCount, setNotificationCount] = useState(0);
  const activeItem = NAV_GROUPS.flatMap((group) => group.items).find((item) =>
    item.href === "/student" ? pathname === item.href : pathname.startsWith(item.href)
  );

  const loadCtx = useCallback(async () => {
    setLoadError("");
    setLoading(true);
    try {
      const res = await getStudentContext();
      if (!res) {
        router.replace("/login");
        return;
      }
      setCtx(res);
      try {
        const supabase = createClient();
        const { count, error } = await supabase.from("notification_recipients").select("id", { count: "exact", head: true }).eq("user_id", res.userId).eq("is_read", false);
        if (!error) setNotificationCount(count ?? 0);
      } catch {
        setNotificationCount(0);
      }
    } catch {
      setLoadError("We couldn't load your account. Check your connection and retry.");
    } finally {
      setLoading(false);
    }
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
      <div className="flex min-h-screen items-center justify-center bg-[#F1F5F9]">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-6 py-4 shadow-xs">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          <span className="text-sm font-medium text-slate-700">Loading student portal...</span>
        </div>
      </div>
    );
  }

  if (loadError) {
    return <div role="alert" className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#F1F5F9] p-6 text-sm text-slate-700">
      <p>{loadError}</p>
      <button onClick={loadCtx} className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white">Retry</button>
    </div>;
  }

  return (
    <StudentCtx.Provider value={{ ctx, refreshCtx: loadCtx }}>
      <div className="min-h-screen bg-[#F4F7FE] lg:flex">
        {mobileOpen && (
          <button
            aria-label="Close navigation"
            className="fixed inset-0 z-40 bg-slate-950/35 backdrop-blur-[2px] lg:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}

        <aside
          className={`fixed inset-y-0 left-0 z-50 flex w-[240px] flex-col border-r border-slate-200 bg-white text-slate-700 transition-all duration-200 ${
            collapsed ? "lg:w-[80px]" : "lg:w-[240px]"
          } ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
        >
          <div className="shrink-0 px-3 pb-2 pt-3">
            {!collapsed && (
              <Link href="/student" className="flex min-h-[82px] items-center gap-3 rounded-2xl bg-[#0B3D32] px-3.5 py-3 text-white shadow-sm">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white"><BookOpen className="h-6 w-6" /></span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold tracking-tight">Sahyadri Library</span>
                  <span className="mt-0.5 block text-[10px] font-medium text-emerald-50/75">Library Management System</span>
                </span>
              </Link>
            )}
            {collapsed && (
              <Link href="/student" aria-label="Sahyadri Library home" className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#0B3D32] text-white">
                <BookOpen className="h-5 w-5" />
              </Link>
            )}
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3 rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="hide-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
            {NAV_GROUPS.map((group) => (
              <div key={group.label}>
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
                        className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
                          active
                            ? "bg-[#0B3D32] font-semibold text-white shadow-sm"
                            : "font-medium text-slate-500 hover:bg-emerald-50 hover:text-[#0B3D32]"
                        } ${collapsed ? "justify-center" : ""}`}
                      >
                        <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? "text-white" : "text-slate-400"}`} />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          <div className="border-t border-slate-200 p-3">
            {!collapsed && (
              <div className="mb-2 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#D8EEE8] text-xs font-bold text-[#0B3D32]">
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
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-500 transition hover:bg-rose-50 hover:text-rose-700 ${
                collapsed ? "justify-center" : ""
              }`}
            >
              <LogOut className="h-[18px] w-[18px] shrink-0" />
              {!collapsed && <span>Sign out</span>}
            </button>
          </div>
        </aside>

        <div className={`flex min-h-screen min-w-0 flex-1 flex-col transition-[padding] duration-200 ${
          collapsed ? "lg:pl-[80px]" : "lg:pl-[240px]"
        }`}>
          <WorkspaceToolbar
            title={activeItem?.label ?? "Dashboard"}
            modules={NAV_GROUPS.flatMap((group) => group.items)}
            notificationHref="/student/notifications"
            notificationCount={notificationCount}
            profileHref="/student/profile"
            userName={ctx?.fullName ?? "Library Student"}
            userRole={ctx?.enrollmentNo ?? "Student"}
            onMenuClick={() => window.matchMedia("(min-width: 1024px)").matches ? setCollapsed((value) => !value) : setMobileOpen(true)}
          />
          <main className="flex-1 bg-[#F4F7FE] p-3 sm:p-5 lg:p-6">{children}</main>
        </div>
      </div>
    </StudentCtx.Provider>
  );
}
