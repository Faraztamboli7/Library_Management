import AdminShell from "@/components/AdminShell";
import { requireRole } from "@/lib/auth/require-role";

export default async function AdminLayout({ children }) {
    await requireRole("owner");
    return <AdminShell>{children}</AdminShell>;
}
