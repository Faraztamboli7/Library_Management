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
  Settings,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getStudentContext } from "@/lib/student-context";

const StudentCtx = createContext({ ctx: null, refreshCtx: () => {} });
export const useStudentContext = () => useContext(StudentCtx);

const NAV_ITEMS = [
  { label: "Dashboard", href: "/student", icon: LayoutDashboard },
  { label: "My Profile", href: "/student/profile", icon: User },
  { label: "Membership", href: "/student/membership", icon: CreditCard },
  { label: "Seat Booking", href: "/student/seat-booking", icon: Armchair },
  { label: "Books", href: "/student/books", icon: BookOpen },
  { label: "My Issued Books", href: "/student/issued-books", icon: BookMarked },
  { label: "Attendance", href: "/student/attendance", icon: UserCheck },
  { label: "Payments", href: "/student/payments", icon: Wallet },
  { label: "Locker", href: "/student/locker", icon: Lock },
  { label: "Study Materials", href: "/student/study-materials", icon: FileText },
  { label: "MPSC Syllabus", href: "/student/syllabus", icon: ListChecks },
  { label: "Previous Year Papers", href: "/student/pyq", icon: FileSpreadsheet },
  { label: "Mock Tests", href: "/student/mock-tests", icon: ClipboardCheck },
  { label: "My Performance", href: "/student/performance", icon: TrendingUp },
  { label: "Notifications", href: "/student/notifications", icon: Bell },
  { label: "Feedback & Support", href: "/student/feedback", icon: MessageSquare },
  { label: "Settings", href: "/student/settings", icon: Settings },
];

export default function StudentShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [ctx, setCtx] = useState(null);
  const [loading, setLoading] = useState(true);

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
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-6 py-4 shadow-xs">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
          <span className="text-sm font-medium text-slate-700">Loading Student Portal...</span>
        </div>
      </div>
    );
  }

  return (
    <StudentCtx.Provider value={{ ctx, refreshCtx: loadCtx }}>
      <div className="flex min-h-screen bg-slate-50">
        {mobileOpen && <div className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden" onClick={() => setMobileOpen(false)} />}

        <aside
          className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-[#E2E8F0] bg-white text-[#1F2937] transition-all duration-200 ${
            collapsed ? "w-[72px]" : "w-64"
          } ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
        >
          <div className="flex h-16 items-center justify-between border-b border-[#E2E8F0] bg-[#01526D] px-4 text-white">
            {!collapsed && (
              <div className="flex items-center gap-2.5 overflow-hidden">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15 font-bold text-white">
                  SL
                </div>
                <div className="truncate">
                  <p className="truncate text-sm font-bold text-white">Student Portal</p>
                  <p className="truncate text-[11px] text-[#E6F1F4]">{ctx?.enrollmentNo}</p>
                </div>
              </div>
            )}
            <button onClick={() => setCollapsed(!collapsed)} className="hidden rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white lg:inline-flex">
              {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
            <button onClick={() => setMobileOpen(false)} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 lg:hidden">
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = item.href === "/student" ? pathname === "/student" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  title={collapsed ? item.label : undefined}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    active ? "bg-[#01526D] text-white shadow-xs" : "text-[#1F2937] hover:bg-[#E6F1F4] hover:text-[#01526D]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-[#E2E8F0] p-3">
            <button onClick={handleLogout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-[#64748B] hover:bg-rose-50 hover:text-rose-600">
              <LogOut className="h-4 w-4 shrink-0" />
              {!collapsed && <span>Logout</span>}
            </button>
          </div>
        </aside>

        <div className={`flex flex-1 flex-col transition-all duration-200 ${collapsed ? "lg:pl-[72px]" : "lg:pl-64"}`}>
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#014A5C] bg-[#01526D] px-4 text-white shadow-xs sm:px-6">
            <div className="flex items-center gap-3">
              <button onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-white hover:bg-white/15 lg:hidden">
                <Menu className="h-5 w-5" />
              </button>
              <div className="hidden items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold text-white sm:inline-flex">
                <GraduationCap className="h-3.5 w-3.5 text-white" />
                {ctx?.branch?.code} · {ctx?.targetExam}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Link href="/student/notifications" className="rounded-lg border border-white/25 bg-white/10 p-2 text-white hover:bg-white/20">
                <Bell className="h-4 w-4" />
              </Link>
              <div className="flex items-center gap-2 border-l border-white/20 pl-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-xs font-bold text-[#01526D]">
                  {ctx?.fullName?.slice(0, 2).toUpperCase() ?? "ST"}
                </div>
                <div className="hidden sm:block">
                  <p className="text-xs font-semibold text-white">{ctx?.fullName}</p>
                  <p className="text-[11px] text-[#E6F1F4]">{ctx?.enrollmentNo}</p>
                </div>
              </div>
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6">{children}</main>
        </div>
      </div>
    </StudentCtx.Provider>
  );
}
