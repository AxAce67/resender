import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page, baseURL }) => {
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === baseURL) return route.continue();
    if (url.origin === "https://appwrite.example.com" && url.pathname === "/v1/account") {
      return route.fulfill({ status: 401, json: { type: "user_unauthorized", message: "Guest" } });
    }
    return route.abort();
  });
});
test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map((error) => error.message)).toEqual([]);
});

async function demo(page) {
  await page.goto("/#demo");
  const frame = page.locator("#demo iframe");
  await frame.scrollIntoViewIfNeeded();
  const app = frame.contentFrame();
  await expect(app.locator("main")).toBeVisible();
  return app;
}

test("guest pages, protected route and legal documents", async ({ page }) => {
  await page.goto("/inbox");
  await expect(page).toHaveURL(/\/login/);
  for (const path of ["login", "signup", "reset-password"]) {
    await page.goto("/" + path);
    await expect(page.locator('input[type="email"]')).toBeVisible();
  }
  for (const path of ["terms", "privacy"]) {
    await page.goto("/" + path);
    await expect(page.locator("h1").first()).toBeVisible();
  }
});

test("status history shows maintenance and degraded periods", async ({ page }) => {
  const day = { ts: 1735689600, countOfUp: 1400, countOfMaintenance: 10, countOfDegraded: 25, countOfDown: 5 };
  await page.route("**/status.json", (route) => route.fulfill({
    json: { data: { sample: { name: "Sample", currentStatus: "UP", uptime: "99.95", uptimeData: [day] } } }
  }));
  await page.goto("/status");
  await page.locator(".status-bars").hover();
  await expect(page.locator('[role="status"] li')).toHaveCount(4);
});

test("compose, autosave, reopen and undo a send in the sample inbox", async ({ page }) => {
  const app = await demo(page);
  await app.getByText("Compose", { exact: true }).first().click();
  await app.getByRole("combobox", { name: "To", exact: true }).fill("test@example.com");
  await app.getByLabel("Subject", { exact: true }).fill("Sample draft");
  const editor = app.locator("[contenteditable=true]");
  await editor.fill("Draft body");
  await expect(app.getByText("Draft saved", { exact: true })).toBeVisible();
  await app.locator('a[href="/demo/drafts"]:visible').first().click();
  await app.getByLabel("Draft: Sample draft", { exact: true }).click();
  await expect(editor).toHaveText("Draft body");
  await app.getByRole("button", { name: "Send", exact: true }).click();
  await app.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(editor).toHaveText("Draft body");
});

test("search, folders and all settings sections", async ({ page }) => {
  const app = await demo(page);
  const search = app.locator("[data-mail-search]:visible").first();
  await search.fill("Meeting");
  await search.press("Enter");
  const results = app.getByRole("region", { name: "Results for “Meeting”" });
  await expect(results.locator('[data-thread="meeting"]')).toBeVisible();
  for (const path of ["starred", "snoozed", "drafts", "sent", "archive", "spam", "trash", "inbox", "settings"]) {
    const link = app.locator(`a[href="/demo/${path}"]:visible`).last();
    await link.click();
    await expect(link).toHaveAttribute("aria-current", "page");
  }
  for (const section of ["connection", "mailboxes", "templates", "contacts", "labels", "filters", "vacation",
    "blocked", "display", "transfer", "account"]) {
    const link = app.locator(`nav a[href="/demo/settings/${section}"]:visible`).last();
    await link.click();
    await expect(link).toHaveAttribute("aria-current", "page");
    await expect(app.locator("main h2:visible").first()).toBeVisible();
  }
});

test("Japanese mobile inbox and reduced-motion fallback", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("resender.lang", "ja"));
  const app = await demo(page);
  await expect(page.locator('img[src="/earth/still-ja.webp"]').first()).toBeVisible();
  await expect(app.getByText("受信トレイ", { exact: true }).first()).toBeVisible();
  await app.locator('a[href*="/compose"]:visible').first().click();
  await expect(app.getByLabel("件名", { exact: true })).toBeVisible();
});

test("star, archive, undo and reply in a thread", async ({ page }) => {
  const app = await demo(page);
  const thread = app.locator('[data-thread="meeting"]');
  await thread.getByRole("button", { name: "Add star", exact: true }).click();
  await expect(thread.getByRole("button", { name: "Remove star" })).toHaveCount(1);
  const reader = app.getByRole("region", { name: "Email", exact: true });
  await reader.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(thread).toHaveCount(0);
  await app.getByRole("button", { name: "Undo", exact: true }).click();
  await thread.locator("button").first().click();
  await app.getByRole("button", { name: "Reply", exact: true }).last().click();
  await expect(app.locator("[contenteditable=true]")).toContainText("Sam Carter");
});

test("HTML mail stays in a script-free frame with remote images disabled", async ({ page }) => {
  const app = await demo(page);
  await app.locator('[data-thread="shipped"] button').first().click();
  const frame = app.locator("iframe[srcdoc]").first();
  await expect(frame).toBeVisible();
  await expect(frame).toHaveAttribute("sandbox", "allow-same-origin allow-popups allow-popups-to-escape-sandbox");
  await expect(frame.contentFrame().locator('meta[http-equiv="Content-Security-Policy"]'))
    .toHaveAttribute("content", /default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; img-src data:$/);
});

test("create a contact and insert a saved template", async ({ page }) => {
  const app = await demo(page);
  await app.locator('a[href="/demo/settings"]:visible').first().click();
  await app.locator('nav a[href="/demo/settings/contacts"]:visible').click();
  await app.getByRole("button", { name: "Add contact" }).click();
  const dialog = app.getByRole("dialog");
  await dialog.getByLabel("Name", { exact: true }).fill("Test contact");
  await dialog.locator("input[type=email]").fill("contact@example.com");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(app.getByText("Test contact", { exact: true })).toBeVisible();
  await app.locator('nav a[href="/demo/settings/templates"]:visible').click();
  await app.getByRole("button", { name: "Create template" }).click();
  await app.locator("main input[maxlength='60']").fill("Sample template");
  await app.locator("[contenteditable=true]").fill("Reusable greeting");
  await app.getByRole("button", { name: "Save", exact: true }).click();
  await expect(app.getByText("Sample template", { exact: true })).toBeVisible();
  await app.getByText("Compose", { exact: true }).first().click();
  await app.getByRole("button", { name: "Insert template" }).click();
  await app.getByText("Sample template", { exact: true }).click();
  await expect(app.locator("[contenteditable=true]")).toContainText("Reusable greeting");
});

test("download the sample PDF and forward it", async ({ page }) => {
  const app = await demo(page);
  const attachment = app.getByRole("button", { name: /agenda\.pdf/ }).last();
  await expect(attachment).toBeVisible();
  const [file] = await Promise.all([
    page.waitForEvent("download", { timeout: 10000 }),
    attachment.click()
  ]);
  expect(file.suggestedFilename()).toBe("agenda.pdf");
  expect(await file.failure()).toBeNull();
  await app.getByRole("button", { name: "Forward", exact: true }).last().click();
  await expect(app.locator("form:has([contenteditable=true])")).toContainText("agenda.pdf");
});

test("logging out invalidates the other open tab without a second session deletion", async ({ page, context }) => {
  let deletions = 0;
  const other = await context.newPage();
  for (const tab of [page, other]) {
    await tab.addInitScript(() => localStorage.setItem("resender.codeSent", "sample " + Date.now()));
    await tab.route("https://appwrite.example.com/**", route => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path === "/v1/account/sessions/current" && request.method() === "DELETE") {
        deletions++;
        return route.fulfill({ status: 204 });
      }
      if (path !== "/v1/account") return route.abort();
      if (deletions) return route.fulfill({ status: 401, json: { type: "user_unauthorized", message: "Guest" } });
      return route.fulfill({ json: { $id: "sample", email: "sample@example.test", emailVerification: false } });
    });
    await tab.goto("/inbox");
    await expect(tab.getByRole("button", { name: "Log out" })).toBeVisible();
  }
  await page.getByRole("button", { name: "Log out" }).click();
  for (const tab of [page, other]) {
    await expect(tab).toHaveURL(/\/login/);
    await expect(tab.locator('input[type="email"]')).toBeVisible();
  }
  expect(deletions).toBe(1);
});
