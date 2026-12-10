import { createClient } from "@/lib/supabase/client";
export async function getStaffBranchContext() {
    const supabase = createClient();
    const { data: sessionData } = await supabase.auth.getSession();
    const authUid = sessionData.session?.user?.id;
    if (!authUid)
        return null;
    const { data: userRow } = await supabase
        .from("users")
        .select("id, full_name, email, user_roles!user_roles_user_id_fkey(roles(code))")
        .eq("auth_user_id", authUid)
        .maybeSingle();
    if (!userRow)
        return null;
    const roleCodes = (userRow.user_roles ?? []).map((ur) => ur.roles?.code);
    const isOwner = roleCodes.includes("owner");
    if (isOwner) {
        const { data: allBranches } = await supabase
            .from("branches")
            .select("id, code, name")
            .is("deleted_at", null)
            .eq("is_active", true)
            .order("code");
        const branches = allBranches ?? [];
        return {
            userId: userRow.id,
            staffId: null,
            fullName: userRow.full_name,
            email: userRow.email,
            designation: "Owner / Admin",
            employeeCode: "OWNER",
            role: "owner",
            branches,
            activeBranchId: branches[0]?.id ?? "",
        };
    }
    const { data: staffRow } = await supabase
        .from("staff")
        .select("id, employee_code, designation, primary_branch_id, staff_branch_assignments(is_active, branches(id, code, name))")
        .eq("user_id", userRow.id)
        .is("deleted_at", null)
        .maybeSingle();
    if (!staffRow)
        return null;
    const branches = (staffRow.staff_branch_assignments ?? [])
        .filter((a) => a.is_active && a.branches)
        .map((a) => a.branches);
    return {
        userId: userRow.id,
        staffId: staffRow.id,
        fullName: userRow.full_name,
        email: userRow.email,
        designation: staffRow.designation,
        employeeCode: staffRow.employee_code,
        role: "staff",
        branches,
        activeBranchId: staffRow.primary_branch_id || branches[0]?.id || "",
    };
}
