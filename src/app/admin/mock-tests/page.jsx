import { redirect } from "next/navigation";

export default function MockTestsPage() {
  redirect("/admin/study-material?tab=mock-tests");
}
