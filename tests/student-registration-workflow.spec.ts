import { test, expect } from "@playwright/test";

const BRANCH_A_ID = "11111111-1111-4111-8111-111111111111";
const BRANCH_B_ID = "22222222-2222-4222-8222-222222222222";
const SAMPLE_REQUEST_ID = "33333333-3333-4333-8333-333333333333";

test.describe("Student registration & branch-librarian approval workflow", () => {
  test("public student signup routes pending approval to the selected branch Librarian", async ({ page }) => {
    let capturedSignupBody: Record<string, unknown> | null = null;
    let capturedNotificationBody: Record<string, unknown> | null = null;

    await page.route("**/rest/v1/branches*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          { id: BRANCH_A_ID, code: "BR-A", name: "Pune Central", city: "Pune" },
          { id: BRANCH_B_ID, code: "BR-B", name: "Nashik Road", city: "Nashik" },
        ]),
      });
    });

    await page.route("**/auth/v1/signup*", async (route) => {
      capturedSignupBody = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          user: {
            id: "44444444-4444-4444-8444-444444444444",
            email: "asha.student@example.com",
          },
          session: null,
        }),
      });
    });

    await page.route("**/api/notifications/events", async (route) => {
      capturedNotificationBody = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true }),
      });
    });

    await page.goto("/register");
    await page.getByLabel("Full name").fill("Asha Deshmukh");
    await page.getByLabel("Email address").fill("asha.student@example.com");
    await page.getByLabel("Phone number").fill("+91 98765 43210");
    await page.getByLabel("Choose your branch").selectOption(BRANCH_A_ID);
    await page.getByLabel("Password").fill("StrongPass123!");
    await page.getByRole("button", { name: "Submit registration" }).click();

    await expect(page.getByRole("heading", { name: "Request submitted" })).toBeVisible();
    await expect(
      page.getByText(/Your student account is pending branch Librarian approval/i)
    ).toBeVisible();

    expect(capturedSignupBody).toBeTruthy();
    expect((capturedSignupBody as { data?: Record<string, unknown> })?.data).toMatchObject({
      registration_type: "student",
      full_name: "Asha Deshmukh",
      branch_id: BRANCH_A_ID,
    });

    expect(capturedNotificationBody).toMatchObject({
      eventType: "registration_submitted",
      branchId: BRANCH_A_ID,
      targetRoleCode: "staff",
    });
  });

  test("pending login banner informs student of branch Librarian approval", async ({ page }) => {
    await page.goto("/login?access=pending");
    await expect(
      page.getByText("Your student account is awaiting branch Librarian approval. You can sign in once approved.")
    ).toBeVisible();
  });

  test("admin registration API rejects approval/rejection actions and staff API requires Librarian auth", async ({
    request,
  }) => {
    const adminApproveRes = await request.post("/api/admin/student-registrations", {
      data: { requestId: SAMPLE_REQUEST_ID, status: "approved" },
    });
    expect(adminApproveRes.status()).toBe(403);
    const adminApproveJson = await adminApproveRes.json();
    expect(adminApproveJson.error).toContain("branch Librarian");

    const adminRejectRes = await request.post("/api/admin/student-registrations", {
      data: { requestId: SAMPLE_REQUEST_ID, status: "rejected", rejectionReason: "Incomplete" },
    });
    expect(adminRejectRes.status()).toBe(403);

    const staffUnauthRes = await request.post("/api/staff/student-registrations", {
      data: { requestId: SAMPLE_REQUEST_ID, status: "approved" },
    });
    expect(staffUnauthRes.status()).toBe(401);
  });

  test("authenticated librarian approval queue and immediate student creation with admin directory visibility", async ({
    page,
  }) => {
    const staffEmail = process.env.E2E_STAFF_EMAIL;
    const staffPassword = process.env.E2E_STAFF_PASSWORD;
    const adminEmail = process.env.E2E_ADMIN_EMAIL;
    const adminPassword = process.env.E2E_ADMIN_PASSWORD;

    test.skip(
      !staffEmail || !staffPassword || !adminEmail || !adminPassword,
      "Set E2E_STAFF_EMAIL, E2E_STAFF_PASSWORD, E2E_ADMIN_EMAIL, and E2E_ADMIN_PASSWORD to run live-DB role flow."
    );

    const uniqueSuffix = Date.now();
    const createdStudentName = `E2E Librarian Student ${uniqueSuffix}`;
    const createdStudentEmail = `e2e.lib.${uniqueSuffix}@example.com`;
    const createdStudentPhone = `98${String(uniqueSuffix).slice(-8)}`;

    // 1. Sign in as branch Librarian
    await page.goto("/login");
    await page.getByRole("button", { name: /Staff|Librarian/i }).click();
    await page.getByLabel(/Email/i).fill(staffEmail!);
    await page.getByLabel(/Password/i).fill(staffPassword!);
    await page.getByRole("button", { name: /Sign in/i }).click();
    await page.waitForURL("**/staff**");

    await page.goto("/staff/students");
    await expect(page.getByRole("button", { name: /Pending Approvals/i })).toBeVisible();

    // 2. Librarian registers a student directly -> active/approved immediately
    await page.getByRole("button", { name: "Register Student" }).click();
    await expect(page.getByRole("heading", { name: "Register New Student" })).toBeVisible();
    await page.getByPlaceholder("Student's full name").fill(createdStudentName);
    await page.getByPlaceholder("Age in years").fill("22");
    await page.getByPlaceholder("name@example.com").fill(createdStudentEmail);
    await page.getByPlaceholder("Mobile number").fill(createdStudentPhone);
    await page.getByRole("button", { name: "Register Student" }).last().click();

    await expect(page.getByText(createdStudentName)).toBeVisible();
    const row = page.locator("tr", { hasText: createdStudentName });
    await expect(row.getByText(/approved/i)).toBeVisible();

    // 3. Sign out and sign in as Admin -> no Pending Approvals tab, student visible in directory
    await page.getByRole("button", { name: /Sign out|Log out/i }).click();
    await page.goto("/login");
    await page.getByRole("button", { name: /Owner|Admin/i }).click();
    await page.getByLabel(/Email/i).fill(adminEmail!);
    await page.getByLabel(/Password/i).fill(adminPassword!);
    await page.getByRole("button", { name: /Sign in/i }).click();
    await page.waitForURL("**/admin**");

    await page.goto("/admin/students");
    await expect(page.getByRole("button", { name: /Pending Approvals/i })).toHaveCount(0);
    await expect(page.getByText(createdStudentName)).toBeVisible();
  });
});
