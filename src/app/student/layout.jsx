import StudentShell from "@/components/StudentShell";
import { requireRole } from "@/lib/auth/require-role";

export default async function StudentLayout({ children }) {
  await requireRole("student");
  return <StudentShell>{children}</StudentShell>;
}
