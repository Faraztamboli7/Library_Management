"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutDashboard, Building2, Users, GraduationCap, BookOpen, CreditCard, Armchair, Wallet, Lock, BarChart3, Bell, FileText, ClipboardCheck, Settings, Menu, X, ChevronLeft, ChevronRight, LogOut, ShieldCheck, } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
const NAV_ITEMS = [
    { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
    { label: "Branch Management", href: "/admin/branches", icon: Building2 },
    { label: "Staff Management", href: "/admin/staff", icon: Users },
    { label: "Student Management", href: "/admin/students", icon: GraduationCap },
    { label: "Book Management", href: "/admin/books", icon: BookOpen },
    { label: "Membership Management", href: "/admin/memberships", icon: CreditCard },
    { label: "Study Hall & Seats", href: "/admin/study-halls", icon: Armchair },
    { label: "Finance & Accounts", href: "/admin/finance", icon: Wallet },
    { label: "Locker Management", href: "/admin/lockers", icon: Lock },
    { label: "Reports & Analytics", href: "/admin/reports", icon: BarChart3 },
    { label: "Notifications", href: "/admin/notifications", icon: Bell },
    { label: "Study Material", href: "/admin/study-material", icon: FileText },
    { label: "Mock Tests", href: "/admin/mock-tests", icon: ClipboardCheck },
    { label: "Settings", href: "/admin/settings", icon: Settings },
];
export default function AdminShell({ children }) {
    const pathname = usePathname();
    const router = useRouter();
    const [collapsed, setCollapsed] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [authChecked, setAuthChecked] = useState(false);
    const [ownerEmail, setOwnerEmail] = useState("owner@sahyadrilibrary.in");
    useEffect(() => {
        const supabase = createClient();
        supabase.auth.getSession().then(async ({ data }) => {
            if (!data.session) {
                router.replace("/login");
                return;
            }
            const { data: userRow } = await supabase
                .from("users")
                .select("id, user_roles!user_roles_user_id_fkey(roles(code))")
                .eq("auth_user_id", data.session.user.id)
                .maybeSingle();
            const roles = (userRow?.user_roles ?? []).map((ur) => ur.roles?.code).filter(Boolean);
            const metaRole = data.session.user.app_metadata?.role;
            if (roles.includes("staff") || metaRole === "staff") {
                router.replace("/staff");
                return;
            }
            if (roles.includes("student") || metaRole === "student") {
                router.replace("/student");
                return;
            }
            setOwnerEmail(data.session.user.email ?? "owner@sahyadrilibrary.in");
            setAuthChecked(true);
        });
    }, [router]);
    const handleSignOut = async () => {
        const supabase = createClient();
        await supabase.auth.signOut();
        router.replace("/login");
    };
    if (!authChecked) {
        return (<div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-6 py-4 shadow-xs">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent"/>
          <span className="text-sm font-medium text-slate-700">Verifying Owner session...</span>
        </div>
      </div>);
    }
    return (<div className="flex min-h-screen bg-slate-50">
      {/* Mobile Backdrop */}
      {mobileOpen && (<div className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden" onClick={() => setMobileOpen(false)}/>)}

      {/* Fixed Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-slate-200 bg-slate-900 text-slate-100 transition-all duration-200 ${collapsed ? "w-[72px]" : "w-64"} ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}>
        {/* Brand */}
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
          {!collapsed && (<div className="flex items-center gap-2.5 overflow-hidden">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 font-bold text-white">
                SL
              </div>
              <div className="truncate">
                <p className="truncate text-sm font-bold text-white">Sahyadri Admin</p>
                <p className="truncate text-[11px] text-slate-400">Multi-Branch & MPSC</p>
              </div>
            </div>)}
          <button onClick={() => setCollapsed(!collapsed)} className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:inline-flex" title={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            {collapsed ? <ChevronRight className="h-4 w-4"/> : <ChevronLeft className="h-4 w-4"/>}
          </button>
          <button onClick={() => setMobileOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 lg:hidden">
            <X className="h-5 w-5"/>
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);
            return (<Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)} title={collapsed ? item.label : undefined} className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${active
                    ? "bg-blue-600 text-white shadow-xs"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"}`}>
                <Icon className="h-4 w-4 shrink-0"/>
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>);
        })}
        </nav>

        {/* Footer */}
        <div className="border-t border-slate-800 p-3">
          <button onClick={handleSignOut} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-rose-400">
            <LogOut className="h-4 w-4 shrink-0"/>
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className={`flex flex-1 flex-col transition-all duration-200 ${collapsed ? "lg:pl-[72px]" : "lg:pl-64"}`}>
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden">
              <Menu className="h-5 w-5"/>
            </button>
            <div className="hidden items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 sm:inline-flex">
              <ShieldCheck className="h-3.5 w-3.5"/>
              Owner / Admin Central Control
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link href="/admin/notifications" className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50" title="Notifications">
              <Bell className="h-4 w-4"/>
            </Link>
            <div className="flex items-center gap-2.5 border-l border-slate-200 pl-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">
                RD
              </div>
              <div className="hidden text-left sm:block">
                <p className="text-xs font-semibold text-slate-800">Rajesh Deshmukh</p>
                <p className="text-[11px] text-slate-500">{ownerEmail}</p>
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>);
}
