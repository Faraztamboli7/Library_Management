"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutDashboard, Building2, Users, GraduationCap, BookOpen, CreditCard, Armchair, Wallet, Lock, BarChart3, Bell, FileText, ClipboardCheck, UserCircle, Menu, X, ChevronLeft, ChevronRight, LogOut, ShieldCheck, } from "lucide-react";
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
    { label: "My Profile", href: "/admin/profile", icon: UserCircle },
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
      <aside className={`fixed inset-y-0 left-0 z-50 flex flex-col bg-white text-[#1F2937] transition-all duration-200 ${collapsed ? "w-[72px]" : "w-64"} ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}>
        {/* Brand */}
        <div className="flex h-16 items-center justify-between border-b border-[#014A5C] bg-[#01526D] px-4 text-white">
          {!collapsed && (<div className="flex items-center gap-2.5 overflow-hidden">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15 font-bold text-white">
                SL
              </div>
              <div className="truncate">
                <p className="truncate text-sm font-bold text-white">Sahyadri Admin</p>
                <p className="truncate text-[11px] text-[#E6F1F4]">Multi-Branch & MPSC</p>
              </div>
            </div>)}
          <button onClick={() => setCollapsed(!collapsed)} className="hidden rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white lg:inline-flex" title={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            {collapsed ? <ChevronRight className="h-4 w-4"/> : <ChevronLeft className="h-4 w-4"/>}
          </button>
          <button onClick={() => setMobileOpen(false)} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 lg:hidden">
            <X className="h-5 w-5"/>
          </button>
        </div>

        {/* Navigation + Footer with Sidebar Background */}
        <div
          className="flex flex-1 flex-col overflow-hidden bg-cover bg-center border-r border-[#014A5C]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(1, 52, 70, 0.74), rgba(1, 45, 62, 0.86)), url('/images/sidebar-bg.jpg')",
          }}
        >
        <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);
            return (<Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)} title={collapsed ? item.label : undefined} className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${active
                    ? "bg-white/20 text-white shadow-xs ring-1 ring-white/25"
                    : "text-white/85 hover:bg-white/10 hover:text-white"}`}>
                <Icon className="h-4 w-4 shrink-0"/>
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>);
        })}
        </nav>

        {/* Footer */}
        <div className="border-t border-white/15 p-3">
          <button onClick={handleSignOut} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-white/85 hover:bg-rose-500/20 hover:text-rose-200">
            <LogOut className="h-4 w-4 shrink-0"/>
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className={`flex flex-1 flex-col transition-all duration-200 ${collapsed ? "lg:pl-[72px]" : "lg:pl-64"}`}>
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#014A5C] bg-[#01526D] px-4 text-white shadow-xs sm:px-6">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-white hover:bg-white/15 lg:hidden">
              <Menu className="h-5 w-5"/>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <Link href="/admin/notifications" className="relative rounded-lg border border-white/25 bg-white/10 p-2 text-white hover:bg-white/20" title="Notifications">
              <Bell className="h-4 w-4"/>
            </Link>
            <div className="flex items-center gap-2.5 border-l border-white/20 pl-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-xs font-bold text-[#01526D]">
                RD
              </div>
              <div className="hidden text-left sm:block">
                <p className="text-xs font-semibold text-white">Rajesh Deshmukh</p>
                <p className="text-[11px] text-[#E6F1F4]">{ownerEmail}</p>
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>);
}
