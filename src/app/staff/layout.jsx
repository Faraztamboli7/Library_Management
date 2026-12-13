import StaffShell from "@/components/StaffShell";
import { requireRole } from "@/lib/auth/require-role";

export default async function StaffLayout({ children }) {
    await requireRole("staff");
    return <StaffShell>{children}</StaffShell>;
}
