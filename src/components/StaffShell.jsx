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
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Building2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getStaffBranchContext } from "@/lib/staff-context";

const StaffCtx = createContext({ ctx: null, branchId: "", setBranchId: () => {} });
export const useStaffContext = () => useContext(StaffCtx);

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { label: "Dashboard", href: "/staff", icon: LayoutDashboard },
      { label: "Members", href: "/staff/students", icon: GraduationCap },
      { label: "Book inventory", href: "/staff/books", icon: BookOpen },
    ],
  },
  {
    label: "Operations",
    items: [
      { label: "Memberships", href: "/staff/memberships", icon: CreditCard },
      { label: "Study halls & seats", href: "/staff/study-halls", icon: Armchair },
      { label: "Attendance", href: "/staff/attendance", icon: UserCheck },
      { label: "Payments", href: "/staff/payments", icon: Wallet },
      { label: "Lockers", href: "/staff/lockers", icon: Lock },
    ],
  },
  {
    label: "Insights & tools",
    items: [
      { label: "Notifications", href: "/staff/notifications", icon: Bell },
      { label: "Reports", href: "/staff/reports", icon: FileBarChart },
      { label: "My profile", href: "/staff/profile", icon: UserCircle },
    ],
  },
];

export default function StaffShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [ctx, setCtx] = useState(null);
  const [branchId, setBranchId] = useState("");
  const [loading, setLoading] = useState(true);
  const activeItem = NAV_GROUPS.flatMap((group) => group.items).find((item) =>
    item.href === "/staff" ? pathname === item.href : pathname.startsWith(item.href)
  );
  const activeBranch = ctx?.branches?.find((branch) => branch.id === branchId);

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
      <div className="flex min-h-screen items-center justify-center bg-[#f3f7f6]">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-6 py-4 shadow-xs">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          <span className="text-sm font-medium text-slate-700">Loading librarian workspace...</span>
        </div>
      </div>
    );
  }

  return (
    <StaffCtx.Provider value={{ ctx, branchId, setBranchId }}>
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
              <Link href="/staff" className="flex items-center gap-3 rounded-xl border border-white/70 bg-white/80 p-2.5 shadow-sm">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#DCEBE8] text-brand">
                  <BookOpen className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-sm font-bold tracking-tight text-slate-900">Sahyadri Library</span>
                  <span className="block text-[11px] font-medium text-slate-600">Librarian workspace</span>
                </span>
              </Link>
            )}
            {collapsed && (
              <Link href="/staff" aria-label="Sahyadri Library home" className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[#DCEBE8] text-brand">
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
                    const active = item.href === "/staff"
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
            <button
              onClick={handleSignOut}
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
          <header className="sticky top-0 z-30 flex h-[76px] shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur sm:px-5">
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
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <label className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 sm:px-3">
                <Building2 className="h-4 w-4 shrink-0 text-brand" />
                <select
                  value={branchId}
                  onChange={(event) => setBranchId(event.target.value)}
                  className="max-w-[130px] truncate bg-transparent text-xs font-medium text-slate-700 focus:outline-none sm:max-w-[190px]"
                  aria-label="Select active branch"
                >
                  {(ctx?.branches ?? []).map((branch) => (
                    <option key={branch.id} value={branch.id}>{branch.code} — {branch.name}</option>
                  ))}
                </select>
              </label>
              <Link
                href="/staff/notifications"
                className="rounded-xl border border-slate-200 p-2.5 text-slate-500 transition hover:bg-slate-50 hover:text-brand"
                title="Notifications"
                aria-label="Notifications"
              >
                <Bell className="h-[17px] w-[17px]" />
              </Link>
              <div className="hidden h-8 w-px bg-slate-200 sm:block" />
              <div className="hidden text-right sm:block">
                <p className="text-xs font-semibold text-slate-800">{ctx?.fullName}</p>
                <p className="max-w-[160px] truncate text-[10px] text-slate-500">
                  {activeBranch?.code ?? ctx?.employeeCode}
                </p>
              </div>
            </div>
          </header>
          <main className="flex-1 p-3 sm:p-4 lg:p-5">{children}</main>
        </div>
      </div>
    </StaffCtx.Provider>
  );
}
