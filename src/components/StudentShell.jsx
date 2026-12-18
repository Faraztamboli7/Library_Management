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
  FolderOpen,
  ListChecks,
  FileSpreadsheet,
  ClipboardCheck,
  TrendingUp,
  MessageSquare,
  Bell,
  LogOut,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getStudentContext } from "@/lib/student-context";
import WorkspaceToolbar from "@/components/WorkspaceToolbar";
import RoleSidebar from "@/components/dashboard/RoleSidebar";

const StudentCtx = createContext({ ctx: null, refreshCtx: () => {} });
export const useStudentContext = () => useContext(StudentCtx);

const NAV_GROUPS = [
  {
    label: "Learning",
    items: [
      { label: "Dashboard", href: "/student", icon: LayoutDashboard },
      { label: "Book catalog", href: "/student/books", icon: BookOpen },
      { label: "Issued books", href: "/student/issued-books", icon: BookMarked },
      {
        label: "Study resource",
        icon: FolderOpen,
        children: [
          { label: "Study materials", href: "/student/study-materials", icon: FileText },
          { label: "MPSC syllabus", href: "/student/syllabus", icon: ListChecks },
          { label: "Past exam papers", href: "/student/pyq", icon: FileSpreadsheet },
          { label: "Mock tests", href: "/student/mock-tests", icon: ClipboardCheck },
        ],
      },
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
  const activeItem = NAV_GROUPS.flatMap((group) =>
    group.items.flatMap((item) => (item.children ? item.children : [item]))
  ).find((item) =>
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
      <div className="flex min-h-screen items-center justify-center bg-[#F0F8F8]">
        <div className="flex items-center gap-3 rounded-2xl border border-[#E5EEEE] bg-white px-6 py-4 shadow-sm">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#005F5B] border-t-transparent" />
          <span className="text-sm font-medium text-[#101828]">Loading student portal...</span>
        </div>
      </div>
    );
  }

  if (loadError) {
    return <div role="alert" className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#F0F8F8] p-6 text-sm text-[#101828]">
      <p>{loadError}</p>
      <button onClick={loadCtx} className="rounded-xl bg-[#005F5B] px-4 py-2 font-semibold text-white hover:bg-[#004A47]">Retry</button>
    </div>;
  }

  return (
    <StudentCtx.Provider value={{ ctx, refreshCtx: loadCtx }}>
      <div className="student-workspace min-h-screen overflow-x-hidden bg-[#F0F8F8] text-[#101828] dark:bg-[#0B1616] dark:text-slate-100 lg:flex">
        <RoleSidebar
          brandName="Sahyadri Library"
          brandSubtitle="Library Management System"
          homeHref="/student"
          navGroups={NAV_GROUPS}
          collapsed={collapsed}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
          onSignOut={handleLogout}
        />

        <div
          className={`flex min-h-screen min-w-0 flex-1 flex-col transition-[padding] duration-200 ${
            collapsed ? "lg:pl-[80px]" : "lg:pl-[270px]"
          }`}
        >
          <WorkspaceToolbar
            title={activeItem?.label ?? "Dashboard"}
            modules={NAV_GROUPS.flatMap((group) => group.items)}
            notificationHref="/student/notifications"
            notificationCount={notificationCount}
            profileHref="/student/profile"
            userName={ctx?.fullName ?? "Library Student"}
            userRole={ctx?.enrollmentNo ?? "Student"}
            onSignOut={handleLogout}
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
    </StudentCtx.Provider>
  );
}
