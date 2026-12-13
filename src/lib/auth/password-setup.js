import "server-only";
import { createClient } from "@supabase/supabase-js";

function createAuthAdmin() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !serviceRoleKey || !anonKey) {
    return { error: "Missing server auth configuration. Add SUPABASE_SERVICE_ROLE_KEY to the server environment." };
  }

  return {
    supabaseUrl,
    anonKey,
    admin: createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    }),
  };
}

async function sendPasswordSetupForUser({ admin, supabaseUrl, anonKey }, userId, redirectTo, { resend, accountType }) {
  const { data: appUser, error: appUserError } = await admin
    .from("users")
    .select("id, email, auth_user_id, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (appUserError || !appUser?.email) {
    console.error("Could not find account email for password setup:", appUserError?.message);
    return { error: "This account does not have a valid email address." };
  }
  if (!appUser.is_active) {
    return { error: "Inactive accounts cannot receive a login setup email." };
  }

  if (appUser.auth_user_id) {
    if (!resend) {
      return { alreadyHasLogin: true, message: "Account already has a login." };
    }

    const publicClient = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { error } = await publicClient.auth.resetPasswordForEmail(appUser.email, { redirectTo });
    if (error) {
      console.error("Could not resend password setup email:", error.message);
      return { error: "Could not send the password email. Check Supabase email and redirect URL settings." };
    }
    return { sent: true, message: "Password setup email sent." };
  }

  const { data: invite, error: inviteError } = await admin.auth.admin.inviteUserByEmail(appUser.email, {
    redirectTo,
    data: { [`${accountType}_password_setup`]: true },
  });

  if (inviteError || !invite.user) {
    console.error("Could not invite account to set a password:", inviteError?.message);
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
    console.error("Could not link invited account:", linkError?.message);
    return { error: "The invite was created, but the login account could not be linked. Contact support." };
  }

  return { sent: true, message: "Password setup email sent." };
}

export async function setStaffPassword(staffId, password) {
  const clients = createAuthAdmin();
  if (clients.error) return clients;

  const { data: staff, error: staffError } = await clients.admin
    .from("staff")
    .select("id, user_id, employment_status")
    .eq("id", staffId)
    .is("deleted_at", null)
    .maybeSingle();

  if (staffError || !staff) {
    console.error("Could not find staff member for password setup:", staffError?.message);
    return { error: "Could not find this staff account." };
  }
  if (staff.employment_status !== "active") {
    return { error: "Only active staff accounts can have a password set." };
  }

  const { data: staffRole, error: roleError } = await clients.admin
    .from("roles")
    .select("id")
    .eq("code", "staff")
    .maybeSingle();

  if (roleError || !staffRole) {
    console.error("Could not find staff role for password setup:", roleError?.message);
    return { error: "The Staff role is not configured in the database." };
  }

  const { error: assignmentError } = await clients.admin
    .from("user_roles")
    .upsert({ user_id: staff.user_id, role_id: staffRole.id }, {
      onConflict: "user_id,role_id",
      ignoreDuplicates: true,
    });

  if (assignmentError) {
    console.error("Could not assign staff role:", assignmentError.message);
    return { error: "Could not assign the Staff role." };
  }

  const { data: appUser, error: appUserError } = await clients.admin
    .from("users")
    .select("id, email, auth_user_id, is_active")
    .eq("id", staff.user_id)
    .maybeSingle();

  if (appUserError || !appUser?.email) {
    console.error("Could not find staff email for password setup:", appUserError?.message);
    return { error: "This staff account does not have a valid email address." };
  }
  if (!appUser.is_active) {
    return { error: "Inactive staff accounts cannot sign in." };
  }

  let authUserId = appUser.auth_user_id;
  let existingAuthUser = null;
  if (authUserId) {
    const { data, error } = await clients.admin.auth.admin.getUserById(authUserId);
    if (error || !data.user || data.user.email?.toLowerCase() !== appUser.email.toLowerCase()) {
      console.error("Could not verify linked staff login:", error?.message);
      return { error: "The existing login account could not be verified." };
    }
    existingAuthUser = data.user;
  } else {
    const { data, error } = await clients.admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (error) {
      console.error("Could not check existing staff logins:", error.message);
      return { error: "Could not check for an existing login account." };
    }
    existingAuthUser = data.users.find((authUser) => authUser.email?.toLowerCase() === appUser.email.toLowerCase()) ?? null;

    if (existingAuthUser) {
      authUserId = existingAuthUser.id;
    } else {
      const { data: createdAuthUser, error: createError } = await clients.admin.auth.admin.createUser({
        email: appUser.email,
        password,
        email_confirm: true,
        user_metadata: { staff_account: true },
      });
      if (createError || !createdAuthUser.user) {
        console.error("Could not create staff login:", createError?.message);
        return { error: "Could not create the staff login account. Check the email and try again." };
      }
      authUserId = createdAuthUser.user.id;
    }
  }

  const { data: linkedElsewhere, error: linkedElsewhereError } = await clients.admin
    .from("users")
    .select("id")
    .eq("auth_user_id", authUserId)
    .neq("id", appUser.id)
    .maybeSingle();

  if (linkedElsewhereError || linkedElsewhere) {
    console.error("Staff Auth account is already linked to another profile:", linkedElsewhereError?.message);
    return { error: "This login is already linked to another library account." };
  }

  if (existingAuthUser) {
    const { error } = await clients.admin.auth.admin.updateUserById(authUserId, {
      password,
      email_confirm: true,
    });
    if (error) {
      console.error("Could not set staff login password:", error.message);
      return { error: "Could not set the staff password. Check Supabase Auth settings." };
    }
  }

  if (!appUser.auth_user_id) {
    const { data: linkedUser, error: linkError } = await clients.admin
      .from("users")
      .update({ auth_user_id: authUserId })
      .eq("id", appUser.id)
      .is("auth_user_id", null)
      .select("id")
      .maybeSingle();

    if (linkError || !linkedUser) {
      console.error("Could not link staff Auth account:", linkError?.message);
      return { error: "Password set, but the login could not be linked to this staff profile." };
    }
  }

  return { message: "Password saved. Staff can now sign in with their email and this password." };
}

export async function sendStudentPasswordSetup(studentId, redirectTo, { resend = false } = {}) {
  const clients = createAuthAdmin();
  if (clients.error) return clients;

  const { data: student, error: studentError } = await clients.admin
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

  return sendPasswordSetupForUser(clients, student.user_id, redirectTo, {
    resend,
    accountType: "student",
  });
}
