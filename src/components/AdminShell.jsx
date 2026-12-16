"use client";
import React, { useEffect, useState } from "react";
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
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import WorkspaceToolbar from "@/components/WorkspaceToolbar";
import RoleSidebar from "@/components/dashboard/RoleSidebar";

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
  const ownerName =
    ownerEmail === "owner@sahyadrilibrary.in"
      ? "Library Owner"
      : ownerEmail
          .split("@")[0]
          .replace(/[._-]+/g, " ")
          .trim()
          .replace(/\b\w/g, (letter) => letter.toUpperCase());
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
          const { count, error } = await supabase
            .from("notification_recipients")
            .select("id", { count: "exact", head: true })
            .eq("user_id", userRow?.id ?? "")
            .eq("is_read", false);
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
    return () => {
      cancelled = true;
    };
  }, [router]);

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
  };

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F0F8F8] dark:bg-[#0B1616]">
        <div className="flex items-center gap-3 rounded-2xl border border-[#E5EEEE] bg-white px-6 py-4 shadow-sm dark:border-[#1E3534] dark:bg-[#112222]">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#005F5B] border-t-transparent" />
          <span className="text-sm font-medium text-[#101828] dark:text-slate-200">
            Verifying Owner session...
          </span>
        </div>
      </div>
    );
  }

  if (authError) {
    return (
      <div
        role="alert"
        className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#F0F8F8] p-6 text-sm text-[#101828] dark:bg-[#0B1616] dark:text-slate-200"
      >
        <p>{authError}</p>
        <button
          onClick={() => window.location.reload()}
          className="rounded-xl bg-[#005F5B] px-4 py-2 font-semibold text-white hover:bg-[#004A47]"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className={`${pathname === "/admin" ? "" : "admin-workspace"} min-h-screen overflow-x-hidden bg-[#F0F8F8] text-[#101828] dark:bg-[#0B1616] dark:text-slate-100 lg:flex`}>
      <RoleSidebar
        brandName="Sahyadri Library"
        brandSubtitle="Library Management System"
        homeHref="/admin"
        navGroups={NAV_GROUPS}
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onSignOut={handleSignOut}
      />

      <div
        className={`flex min-h-screen min-w-0 flex-1 flex-col transition-[padding] duration-200 ${
          collapsed ? "lg:pl-[80px]" : "lg:pl-[270px]"
        }`}
      >
        <WorkspaceToolbar
          title={activeItem?.label ?? "Dashboard"}
          modules={NAV_GROUPS.flatMap((group) => group.items)}
          notificationHref="/admin/notifications"
          notificationCount={notificationCount}
          profileHref="/admin/profile"
          userName={ownerName}
          userRole="Library Owner"
          onSignOut={handleSignOut}
          onMenuClick={() =>
            window.matchMedia("(min-width: 1024px)").matches
              ? setCollapsed((value) => !value)
              : setMobileOpen(true)
          }
        />
        <main className="flex-1 bg-[#F0F8F8] p-4 transition-colors dark:bg-[#0B1616] sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
