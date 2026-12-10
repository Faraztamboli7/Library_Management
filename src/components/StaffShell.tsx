"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  GraduationCap,
  BookOpen,
  CreditCard,
  Armchair,
  UserCheck,
  Wallet,
  Lock,
  Bell,
  FileBarChart,
  UserCircle,
  Settings,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Building2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getStaffBranchContext, StaffBranchContext } from "@/lib/staff-context";

const StaffCtx = createContext<{
  ctx: StaffBranchContext | null;
  branchId: string;
  setBranchId: (id: string) => void;
}>({ ctx: null, branchId: "", setBranchId: () => {} });

export const useStaffContext = () => useContext(StaffCtx);

const NAV_ITEMS = [
  { label: "Dashboard", href: "/staff", icon: LayoutDashboard },
  { label: "Student Management", href: "/staff/students", icon: GraduationCap },
  { label: "Book Management", href: "/staff/books", icon: BookOpen },
  { label: "Membership Management", href: "/staff/memberships", icon: CreditCard },
  { label: "Study Hall & Seats", href: "/staff/study-halls", icon: Armchair },
  { label: "Attendance Management", href: "/staff/attendance", icon: UserCheck },
  { label: "Payment Management", href: "/staff/payments", icon: Wallet },
  { label: "Locker Management", href: "/staff/lockers", icon: Lock },
  { label: "Notifications", href: "/staff/notifications", icon: Bell },
  { label: "Daily Reports", href: "/staff/reports", icon: FileBarChart },
  { label: "My Profile", href: "/staff/profile", icon: UserCircle },
  { label: "Settings", href: "/staff/settings", icon: Settings },
];

export default function StaffShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [ctx, setCtx] = useState<StaffBranchContext | null>(null);
  const [branchId, setBranchId] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getStaffBranchContext().then((res) => {
      if (!res) {
        router.replace("/login");
        return;
      }
      setCtx(res);
      setBranchId(res.activeBranchId);
      setLoading(false);
    });
  }, [router]);

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-6 py-4 shadow-xs">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
          <span className="text-sm font-medium text-slate-700">Loading Librarian workspace...</span>
        </div>
      </div>
    );
  }

  return (
    <StaffCtx.Provider value={{ ctx, branchId, setBranchId }}>
      <div className="flex min-h-screen bg-slate-50">
        {mobileOpen && <div className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden" onClick={() => setMobileOpen(false)} />}

        <aside
          className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-slate-800 bg-slate-900 text-slate-100 transition-all duration-200 ${
            collapsed ? "w-[72px]" : "w-64"
          } ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
        >
          <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
            {!collapsed && (
              <div className="flex items-center gap-2.5 overflow-hidden">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600 font-bold text-white">
                  SL
                </div>
                <div className="truncate">
                  <p className="truncate text-sm font-bold text-white">Librarian Panel</p>
                  <p className="truncate text-[11px] text-slate-400">{ctx?.designation}</p>
                </div>
              </div>
            )}
            <button onClick={() => setCollapsed(!collapsed)} className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:inline-flex">
              {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
            <button onClick={() => setMobileOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 lg:hidden">
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = item.href === "/staff" ? pathname === "/staff" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  title={collapsed ? item.label : undefined}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    active ? "bg-emerald-600 text-white shadow-xs" : "text-slate-300 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-slate-800 p-3">
            <button onClick={handleSignOut} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-rose-400">
              <LogOut className="h-4 w-4 shrink-0" />
              {!collapsed && <span>Sign Out</span>}
            </button>
          </div>
        </aside>

        <div className={`flex flex-1 flex-col transition-all duration-200 ${collapsed ? "lg:pl-[72px]" : "lg:pl-64"}`}>
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6">
            <div className="flex items-center gap-3">
              <button onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden">
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                <Building2 className="h-3.5 w-3.5" />
                <select
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="bg-transparent focus:outline-none"
                >
                  {(ctx?.branches ?? []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Link href="/staff/notifications" className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50">
                <Bell className="h-4 w-4" />
              </Link>
              <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700">
                  {ctx?.fullName?.slice(0, 2).toUpperCase() ?? "ST"}
                </div>
                <div className="hidden sm:block">
                  <p className="text-xs font-semibold text-slate-800">{ctx?.fullName}</p>
                  <p className="text-[11px] text-slate-500">{ctx?.employeeCode}</p>
                </div>
              </div>
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6">{children}</main>
        </div>
      </div>
    </StaffCtx.Provider>
  );
}
