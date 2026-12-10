import { createClient } from "@/lib/supabase/client";

export async function logAudit({
  branchId = null,
  action,
  tableName,
  recordId = null,
  oldValues = null,
  newValues = null,
}: {
  branchId?: string | null;
  action: "INSERT" | "UPDATE" | "DELETE" | "LOGIN" | "APPROVE" | "REJECT" | "CHECK_IN" | "CHECK_OUT";
  tableName: string;
  recordId?: string | null;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
}) {
  try {
    const supabase = createClient();
    const { data: userRow } = await supabase
      .from("users")
      .select("id")
      .limit(1)
      .maybeSingle();

    await supabase.from("audit_logs").insert({
      branch_id: branchId,
      user_id: userRow?.id ?? null,
      action,
      table_name: tableName,
      record_id: recordId,
      old_values: oldValues,
      new_values: newValues,
    });
  } catch {
    // Non-blocking audit log
  }
}
