"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Building2,
  GraduationCap,
  BookOpen,
  CreditCard,
  Armchair,
  Wallet,
  Lock,
  BarChart3,
  Bell,
  FileText,
  UserCircle,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  LogOut,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
      { label: "Branch & Staff Management", href: "/admin/branches", icon: Building2 },
      { label: "Students", href: "/admin/students", icon: GraduationCap },
      { label: "Book inventory", href: "/admin/books", icon: BookOpen },
    ],
  },
  {
    label: "Operations",
    items: [
      { label: "Memberships", href: "/admin/memberships", icon: CreditCard },
      { label: "Study halls & seats", href: "/admin/study-halls", icon: Armchair },
      { label: "Finance", href: "/admin/finance", icon: Wallet },
      { label: "Lockers", href: "/admin/lockers", icon: Lock },
    ],
  },
  {
    label: "Insights & tools",
    items: [
      { label: "Reports", href: "/admin/reports", icon: BarChart3 },
      { label: "Notifications", href: "/admin/notifications", icon: Bell },
      { label: "Learning resources", href: "/admin/study-material", icon: FileText },
      { label: "My profile", href: "/admin/profile", icon: UserCircle },
    ],
  },
];

export default function AdminShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [authError, setAuthError] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("owner@sahyadrilibrary.in");
  const activeItem = NAV_GROUPS.flatMap((group) => group.items).find((item) =>
    item.href === "/admin" ? pathname === item.href : pathname.startsWith(item.href)
  );
  const ownerName = ownerEmail === "owner@sahyadrilibrary.in"
    ? "Library Owner"
    : ownerEmail.split("@")[0].replace(/[._-]+/g, " ").trim().replace(/\b\w/g, (letter) => letter.toUpperCase());
  const ownerInitials = ownerName.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase();

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    const checkSession = async () => {
      try {
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!data.session) {
          router.replace("/login");
          return;
        }
        const { data: userRow, error: userError } = await supabase
          .from("users")
          .select("id, user_roles!user_roles_user_id_fkey(roles(code))")
          .eq("auth_user_id", data.session.user.id)
          .maybeSingle();
        if (userError) throw userError;
        if (cancelled) return;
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
      } catch {
        if (cancelled) return;
        setAuthError("We couldn't verify your account. Check your connection and retry.");
        setAuthChecked(true);
      }
    };
    checkSession();
    return () => { cancelled = true; };
  }, [router]);

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
  };

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F1F5F9]">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-6 py-4 shadow-xs">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          <span className="text-sm font-medium text-slate-700">Verifying Owner session...</span>
        </div>
      </div>
    );
  }

  if (authError) {
    return <div role="alert" className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#F1F5F9] p-6 text-sm text-slate-700">
      <p>{authError}</p>
      <button onClick={() => window.location.reload()} className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white">Retry</button>
    </div>;
  }

  return (
    <div className="min-h-screen bg-[#F1F5F9] lg:flex">
      {mobileOpen && (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-slate-950/35 backdrop-blur-[2px] lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[240px] flex-col border-r border-[#01445B] bg-[#01526D] text-white transition-all duration-200 ${
          collapsed ? "lg:w-[80px]" : "lg:w-[240px]"
        } ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
      >
        <div className="flex h-[76px] shrink-0 items-center justify-between border-b border-white/15 px-5">
          {!collapsed && (
            <Link href="/admin" className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white">
                <BookOpen className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-sm font-bold tracking-tight text-white">Sahyadri Library</span>
                <span className="block text-[11px] font-medium text-sky-100/80">Owner workspace</span>
              </span>
            </Link>
          )}
          {collapsed && (
            <Link href="/admin" aria-label="Sahyadri Library home" className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white">
              <BookOpen className="h-5 w-5" />
            </Link>
          )}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden rounded-lg p-2 text-sky-100/80 transition hover:bg-white/10 hover:text-white lg:inline-flex"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
          <button
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-2 text-sky-100/80 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="hide-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = item.href === "/admin"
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
                          ? "bg-[#0EA5E9] font-semibold text-white shadow-sm"
                          : "font-medium text-sky-50/85 hover:bg-white/10 hover:text-white"
                      } ${collapsed ? "justify-center" : ""}`}
                    >
                      <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? "text-white" : "text-sky-100/80"}`} />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-white/15 p-3">
          <button
            onClick={handleSignOut}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-sky-50/85 transition hover:bg-rose-500/20 hover:text-white ${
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
        <header className="sticky top-0 z-30 flex h-[76px] shrink-0 items-center justify-between border-b border-[#E2E8F0] bg-white/95 px-4 backdrop-blur sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <p className="truncate text-sm font-semibold text-[#0F172A] sm:text-base">{activeItem?.label ?? "Library workspace"}</p>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/admin/notifications"
              className="relative rounded-xl border border-[#E2E8F0] p-2.5 text-slate-500 transition hover:bg-slate-50 hover:text-brand"
              title="Notifications"
              aria-label="Notifications"
            >
              <Bell className="h-[17px] w-[17px]" />
            </Link>
            <div className="hidden h-8 w-px bg-[#E2E8F0] sm:block" />
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E0F2FE] text-xs font-bold text-[#01526D] sm:hidden">
              {ownerInitials}
            </div>
            <div className="hidden text-right sm:block">
              <p className="text-xs font-semibold text-[#0F172A]">{ownerName}</p>
              <p className="max-w-[200px] truncate text-[10px] text-[#64748B]">{ownerEmail}</p>
            </div>
          </div>
        </header>
        <main className="flex-1 bg-[#F1F5F9] p-3 sm:p-4 lg:p-5">{children}</main>
      </div>
    </div>
  );
}
