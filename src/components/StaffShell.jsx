"use client";

import { StyledDropdown } from "@/components/ui";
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
  FileBarChart,
  UserCircle,
  Bell,
  X,
  LogOut,
  Building2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getStaffBranchContext } from "@/lib/staff-context";
import WorkspaceToolbar from "@/components/WorkspaceToolbar";
import RoleSidebar from "@/components/dashboard/RoleSidebar";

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
  const [loadError, setLoadError] = useState("");
  const [notificationCount, setNotificationCount] = useState(0);
  const activeItem = NAV_GROUPS.flatMap((group) => group.items).find((item) =>
    item.href === "/staff" ? pathname === item.href : pathname.startsWith(item.href)
  );
  const activeBranch = ctx?.branches?.find((branch) => branch.id === branchId);

  useEffect(() => {
    let cancelled = false;
    getStaffBranchContext().then((res) => {
      if (cancelled) return;
      if (!res) {
        router.replace("/login");
        return;
      }
      setCtx(res);
      setBranchId(res.activeBranchId);
      setLoading(false);
      createClient().from("notification_recipients").select("id", { count: "exact", head: true }).eq("user_id", res.userId).eq("is_read", false)
        .then(({ count, error }) => { if (!error) setNotificationCount(count ?? 0); }).catch(() => {});
    }).catch(() => {
      if (cancelled) return;
      setLoadError("We couldn't load your workspace. Check your connection and retry.");
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [router]);

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F0F8F8]">
        <div className="flex items-center gap-3 rounded-2xl border border-[#E5EEEE] bg-white px-6 py-4 shadow-sm">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#005F5B] border-t-transparent" />
          <span className="text-sm font-medium text-[#101828]">Loading librarian workspace...</span>
        </div>
      </div>
    );
  }

  if (loadError) {
    return <div role="alert" className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#F0F8F8] p-6 text-sm text-[#101828]">
      <p>{loadError}</p>
      <button onClick={() => window.location.reload()} className="rounded-xl bg-[#005F5B] px-4 py-2 font-semibold text-white hover:bg-[#004A47]">Retry</button>
    </div>;
  }

  return (
    <StaffCtx.Provider value={{ ctx, branchId, setBranchId }}>
      <div className="staff-workspace min-h-screen overflow-x-hidden bg-[#F0F8F8] text-[#101828] dark:bg-[#0B1616] dark:text-slate-100 lg:flex">
        <RoleSidebar
          brandName="Sahyadri Library"
          brandSubtitle="Library Management System"
          homeHref="/staff"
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
            notificationHref="/staff/notifications"
            notificationCount={notificationCount}
            profileHref="/staff/profile"
            userName={ctx?.fullName ?? "Library Staff"}
            userRole={activeBranch?.code ?? ctx?.employeeCode ?? "Librarian"}
            onSignOut={handleSignOut}
            onMenuClick={() =>
              window.matchMedia("(min-width: 1024px)").matches
                ? setCollapsed((value) => !value)
                : setMobileOpen(true)
            }
            leading={
              <div className="hidden min-w-0 items-center gap-2 rounded-full border border-[#E5EEEE] bg-white px-2.5 py-1 dark:border-[#223B3A] dark:bg-[#182E2D] lg:flex">
                <Building2 className="h-4 w-4 shrink-0 text-[#005F5B] dark:text-[#A8DCD5]" />
                <StyledDropdown
                  value={branchId}
                  onChange={setBranchId}
                  className="w-[230px] xl:w-[250px]"
                  triggerClassName="!min-h-9 !rounded-full !border-transparent !bg-transparent !px-2 !py-1"
                  label="Select active branch"
                  options={(ctx?.branches ?? []).map((branch) => ({
                    value: branch.id,
                    label: `${branch.code} — ${branch.name}`,
                  }))}
                />
              </div>
            }
          />
          <main className="flex-1 bg-[#F0F8F8] p-4 transition-colors dark:bg-[#0B1616] sm:p-6">
            {children}
          </main>
        </div>
      </div>
    </StaffCtx.Provider>
  );
}
