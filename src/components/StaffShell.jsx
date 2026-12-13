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
  RefreshCw,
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
      { label: "Book Inventory", href: "/staff/books", icon: BookOpen },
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
      { label: "Daily reports", href: "/staff/reports", icon: FileBarChart },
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
  const [refreshKey, setRefreshKey] = useState(0);
  const activeItem = NAV_GROUPS.flatMap((group) => group.items).find((item) =>
    item.href === "/staff" ? pathname === item.href : pathname.startsWith(item.href)
  );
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
      <div className="flex min-h-screen bg-[#F3F4F6] font-sans">
        {mobileOpen && (
          <button
            aria-label="Close navigation"
            className="fixed inset-0 z-40 bg-slate-950/35 backdrop-blur-[2px] lg:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}

        <aside
          style={{ backgroundImage: "linear-gradient(rgba(35, 48, 68, 0.94), rgba(35, 48, 68, 0.94)), url('/images/sidebar-bg.jpg')" }}
          className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col justify-between bg-[#233044] bg-cover bg-center p-4 text-white shadow-xl transition-all duration-200 ${
            collapsed ? "lg:w-[84px]" : "lg:w-[264px]"
          } ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
        >
          <div className="relative z-10 flex min-h-0 flex-1 flex-col">
            <div className={`mb-6 flex items-center ${collapsed ? "justify-center" : "justify-between"}`}>
              <Link href="/staff" aria-label="Sahyadri Library home" className={`flex items-center gap-3 rounded-xl bg-white p-3 text-slate-900 shadow-sm ${collapsed ? "justify-center" : "min-w-0 flex-1"}`}>
                <img src="/images/sahyadri-logo.jpg" alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" />
                {!collapsed && <span className="min-w-0">
                  <span className="block truncate text-sm font-bold tracking-tight">Sahyadri Library</span>
                  <span className="block text-[10px] font-medium text-slate-500">Management workspace</span>
                </span>}
              </Link>
              <button
                onClick={() => setCollapsed(!collapsed)}
                className="ml-1 hidden rounded-lg p-2 text-slate-300 transition hover:bg-white/10 hover:text-white lg:inline-flex"
                title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
              </button>
            </div>
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute right-0 top-0 rounded-lg p-2 text-slate-300 hover:bg-white/10 lg:hidden"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>

            {!collapsed && <div className="mb-3 flex items-center gap-2 px-2 text-xs text-slate-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              {ctx?.role === "owner" ? "Owner Module" : "Librarian Module"}
            </div>}
            <nav className="min-h-0 flex-1 space-y-4 overflow-y-auto">
              {NAV_GROUPS.map((group) => (
                <div key={group.label}>
                  {!collapsed && <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">{group.label}</p>}
                  <div className="space-y-1">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = item.href === "/staff" ? pathname === item.href : pathname.startsWith(item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setMobileOpen(false)}
                          title={collapsed ? item.label : undefined}
                          aria-current={active ? "page" : undefined}
                          className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                            active ? "bg-white font-medium text-slate-900 shadow-sm" : "text-slate-200 hover:bg-white/10"
                          } ${collapsed ? "justify-center" : ""}`}
                        >
                          <Icon className="h-[18px] w-[18px] shrink-0" />
                          {!collapsed && <span className="truncate">{item.label}</span>}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
          </div>
          {!collapsed && <Link href="/staff/profile" className="relative z-10 mt-4 flex items-center justify-between gap-3 rounded-xl bg-white/10 p-3 text-white transition hover:bg-white/15">
            <span className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-sm font-semibold">
                {(ctx?.fullName ?? "LS").split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{ctx?.fullName ?? "Library staff"}</span>
                <span className="block truncate text-[11px] text-slate-300">{ctx?.role === "owner" ? "Owner / Admin" : ctx?.designation ?? "Librarian"}</span>
              </span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
          </Link>}
        </aside>

        <div className={`flex min-h-screen min-w-0 flex-1 flex-col overflow-x-hidden transition-[padding] duration-200 ${
          collapsed ? "lg:pl-[84px]" : "lg:pl-[264px]"
        }`}>
          <header className="sticky top-0 z-30 flex shrink-0 items-center justify-between gap-3 border-b border-gray-200/60 bg-[#F3F4F6] px-4 py-4 sm:px-6 lg:px-8 lg:py-5">
            <div className="flex min-w-0 items-center gap-3">
              <button
                onClick={() => setMobileOpen(true)}
                className="rounded-lg p-2 text-slate-600 hover:bg-white lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-xl font-semibold text-slate-800 sm:text-2xl">{activeItem?.label ?? "Library workspace"}</h1>
              </div>
            </div>
            <div className="flex min-w-0 items-center gap-1.5 text-sm text-slate-600 sm:gap-2">
              <label className="hidden min-w-0 items-center gap-2 rounded-lg border border-gray-200 bg-white px-2.5 py-2 sm:flex">
                <Building2 className="h-4 w-4 shrink-0 text-brand" />
                <select
                  value={branchId}
                  onChange={(event) => setBranchId(event.target.value)}
                  className="max-w-[120px] truncate bg-transparent text-xs font-medium text-slate-700 focus:outline-none lg:max-w-[170px]"
                  aria-label="Select active branch"
                >
                  {(ctx?.branches ?? []).map((branch) => (
                    <option key={branch.id} value={branch.id}>{branch.code} — {branch.name}</option>
                  ))}
                </select>
              </label>
              <button type="button" onClick={() => setRefreshKey((key) => key + 1)} className="inline-flex items-center gap-2 rounded-lg p-2 transition hover:bg-white" title="Refresh" aria-label="Refresh current page">
                <RefreshCw className="h-4 w-4" /><span className="hidden lg:inline">Refresh</span>
              </button>
              <Link
                href="/staff/notifications"
                className="inline-flex items-center gap-2 rounded-lg p-2 transition hover:bg-white"
                title="Notifications"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" /><span className="hidden lg:inline">Alerts</span>
              </Link>
              <Link href="/staff/profile" className="inline-flex items-center gap-2 rounded-lg p-2 transition hover:bg-white" title="Profile" aria-label="Profile">
                <UserCircle className="h-4 w-4" /><span className="hidden lg:inline">Profile</span>
              </Link>
              <button type="button" onClick={handleSignOut} className="inline-flex items-center gap-2 rounded-lg p-2 transition hover:bg-white" title="Sign out" aria-label="Sign out">
                <LogOut className="h-4 w-4" /><span className="hidden lg:inline">Sign out</span>
              </button>
            </div>
          </header>
          <main key={refreshKey} className="flex-1 p-4 sm:p-6 lg:px-8 lg:py-6">{children}</main>
        </div>
      </div>
    </StaffCtx.Provider>
  );
}
