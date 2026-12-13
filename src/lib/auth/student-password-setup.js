import "server-only";
import { createClient } from "@supabase/supabase-js";

export async function sendStudentPasswordSetup(studentId, redirectTo, { resend = false } = {}) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !serviceRoleKey || !anonKey) {
    return { error: "Missing server auth configuration. Add SUPABASE_SERVICE_ROLE_KEY to the server environment." };
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: student, error: studentError } = await admin
    .from("students")
    .select("id, user_id, status")
    .eq("id", studentId)
    .maybeSingle();

  if (studentError || !student) {
    console.error("Could not find student for password setup:", studentError?.message);
    return { error: "Could not find this student account." };
  }
  if (student.status !== "approved") {
    return { error: "Only approved students can receive a login setup email." };
  }

  const { data: appUser, error: appUserError } = await admin
    .from("users")
    .select("id, email, auth_user_id")
    .eq("id", student.user_id)
    .maybeSingle();

  if (appUserError || !appUser?.email) {
    console.error("Could not find student email for password setup:", appUserError?.message);
    return { error: "This student does not have a valid email address." };
  }

  if (appUser.auth_user_id) {
    if (!resend) {
      return { alreadyHasLogin: true, message: "Student already has a login account." };
    }

    const publicClient = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { error } = await publicClient.auth.resetPasswordForEmail(appUser.email, { redirectTo });
    if (error) {
      console.error("Could not resend student password setup email:", error.message);
      return { error: "Could not send the password email. Check Supabase email and redirect URL settings." };
    }
    return { sent: true, message: "Password setup email sent." };
  }

  const { data: invite, error: inviteError } = await admin.auth.admin.inviteUserByEmail(appUser.email, {
    redirectTo,
    data: { student_password_setup: true },
  });

  if (inviteError || !invite.user) {
    console.error("Could not invite student to set a password:", inviteError?.message);
    return { error: "Could not send the password email. Check Supabase email and redirect URL settings." };
  }

  const { data: linkedUser, error: linkError } = await admin
    .from("users")
    .update({ auth_user_id: invite.user.id })
    .eq("id", appUser.id)
    .is("auth_user_id", null)
    .select("id")
    .maybeSingle();

  if (linkError || !linkedUser) {
    console.error("Could not link invited student account:", linkError?.message);
    return { error: "The invite was created, but the login account could not be linked. Contact support." };
  }

  return { sent: true, message: "Password setup email sent." };
}
