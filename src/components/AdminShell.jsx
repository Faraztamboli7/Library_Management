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
  FileText,
  UserCircle,
  Bell,
  X,
  LogOut,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import WorkspaceToolbar from "@/components/WorkspaceToolbar";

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
  const [notificationCount, setNotificationCount] = useState(0);
  const [ownerEmail, setOwnerEmail] = useState("owner@sahyadrilibrary.in");
  const activeItem = NAV_GROUPS.flatMap((group) => group.items).find((item) =>
    item.href === "/admin" ? pathname === item.href : pathname.startsWith(item.href)
  );
  const ownerName = ownerEmail === "owner@sahyadrilibrary.in"
    ? "Library Owner"
    : ownerEmail.split("@")[0].replace(/[._-]+/g, " ").trim().replace(/\b\w/g, (letter) => letter.toUpperCase());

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
        try {
          const { count, error } = await supabase.from("notification_recipients").select("id", { count: "exact", head: true }).eq("user_id", userRow?.id ?? "").eq("is_read", false);
          if (!cancelled && !error) setNotificationCount(count ?? 0);
        } catch {
          if (!cancelled) setNotificationCount(0);
        }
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
            <Link href="/admin" className="flex min-h-[82px] items-center gap-3 rounded-2xl bg-[#0B3D32] px-3.5 py-3 text-white shadow-sm">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white"><BookOpen className="h-6 w-6" /></span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold tracking-tight">Sahyadri Library</span>
                <span className="mt-0.5 block text-[10px] font-medium text-emerald-50/75">Library Management System</span>
              </span>
            </Link>
          )}
          {collapsed && (
            <Link href="/admin" aria-label="Sahyadri Library home" className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#0B3D32] text-white">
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
          <button
            onClick={handleSignOut}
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
          notificationHref="/admin/notifications"
          notificationCount={notificationCount}
          profileHref="/admin/profile"
          userName={ownerName}
          userRole="Library Owner"
          onMenuClick={() => window.matchMedia("(min-width: 1024px)").matches ? setCollapsed((value) => !value) : setMobileOpen(true)}
        />
        <main className="flex-1 bg-[#F4F7FE] p-3 sm:p-5 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
