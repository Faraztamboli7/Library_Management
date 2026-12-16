"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Sidebar from "@/components/dashboard/Sidebar";
import TopNavbar from "@/components/dashboard/TopNavbar";

export default function AdminShell({ children }) {
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [ownerEmail, setOwnerEmail] = useState("owner@librarypro.in");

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
      const roles = (userRow?.user_roles ?? [])
        .map((ur) => ur.roles?.code)
        .filter(Boolean);
      const metaRole = data.session.user.app_metadata?.role;
      if (roles.includes("staff") || metaRole === "staff") {
        router.replace("/staff");
        return;
      }
      if (roles.includes("student") || metaRole === "student") {
        router.replace("/student");
        return;
      }
      setOwnerEmail(data.session.user.email ?? "owner@librarypro.in");
      setAuthChecked(true);
    });
  }, [router]);

  const handleToggleDarkMode = () => {
    setDarkMode((prev) => {
      const next = !prev;
      if (typeof document !== "undefined") {
        document.documentElement.classList.toggle("dark", next);
      }
      return next;
    });
  };

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
  };

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F0F8F8]">
        <div className="flex items-center gap-3 rounded-2xl border border-[#E5EEEE] bg-white px-6 py-4 shadow-sm">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#005F5B] border-t-transparent" />
          <span className="text-sm font-medium text-[#101828]">
            Verifying LibraryPro session...
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#F0F8F8] text-[#101828] transition-colors dark:bg-[#0B1616] dark:text-slate-100">
      <Sidebar
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onSignOut={handleSignOut}
      />

      <div className="flex min-w-0 flex-1 flex-col lg:pl-[250px]">
        <TopNavbar
          onOpenMobileMenu={() => setMobileOpen(true)}
          darkMode={darkMode}
          onToggleDarkMode={handleToggleDarkMode}
          userEmail={ownerEmail}
          userName="Library Owner"
          onSignOut={handleSignOut}
        />

        <main className="flex-1 px-4 py-6 sm:px-7">{children}</main>
      </div>
    </div>
  );
}
