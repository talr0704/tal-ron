import { test, expect } from "@playwright/test";
test("admin changes destinations without changing invitations", async ({
  page,
}) => {
  page.on("dialog", (d) => d.accept());
  const open = async () => {
    await page.goto("/admin");
    await page.getByText("ניהול מתנות ותשלומים", { exact: true }).click();
  };
  const save = async () => {
    await page.getByText("שמירת הגדרות מתנות").click();
    await expect(page.getByText("ההגדרות נשמרו")).toBeVisible();
  };
  const url = "https://links.payboxapp.com/abcdefghij";
  await open();
  await page.getByLabel("הצגת PayBox").check();
  await page.getByLabel("קישור PayBox של טל").fill(url);
  await page.getByLabel("קישור PayBox של רון").fill(url + "X");
  await page.getByLabel("הצגת bit").check();
  await page
    .getByLabel("קישור bit של טל")
    .fill(
      "https://www.bitpay.co.il/app/me/12345678-1234-1234-1234-123456789012",
    );
  await page.getByText("העלאה בסדר התצוגה").first().click();
  await save();
  await page.goto("/i/demo?PayBox=https://example.org");
  const links = page.locator(".gift-action");
  await expect(links.first()).toHaveAttribute("href", url);
  await expect(links.first()).toHaveAttribute("rel", /noreferrer/);
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 850 });
    await expect(links).toHaveCount(2);
    const a = await links.first().boundingBox(),
      b = await links.last().boundingBox();
    expect(a.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(width + 1);
    if (width < 600) expect(b.y).toBeGreaterThanOrEqual(a.y + a.height);
  }
  await page.getByText("האפליקציה לא נפתחה?").click();
  await expect(page.locator(".invitation-gifts input").first()).toHaveValue(
    url,
  );
  await open();
  await page.getByLabel("חשבון פעיל ב־PayBox").selectOption("רון");
  await page.getByLabel("הצגת bit").uncheck();
  await save();
  await page.goto("/i/demo");
  await expect(links).toHaveCount(1);
  await expect(links.first()).toHaveAttribute("href", url + "X");
});
test("manual planning, disabled services and optional bank details", async ({
  page,
}) => {
  page.on("dialog", (d) => d.accept());
  await page.goto("/admin");
  await page.getByText("ניהול מתנות ותשלומים", { exact: true }).click();
  const form = page.locator(".payment-admin form");
  for (const index of [0, 2]) {
    for (const [label, value] of [
      ["התקבל השנה", "85"],
      ["תקרה ללא עמלת קבלה", "100"],
      ["תקרה מוחלטת", "150"],
      ["עמלה על החריגה", "2"],
    ]) {
      await form.getByLabel(label).nth(index).fill(value);
    }
  }
  await expect(form.getByText("ניצול של לפחות 85%")).toHaveCount(2);
  for (const [label, value] of [
    ["מספר אורחים", "10"],
    ["מתנה ממוצעת", "20"],
    ["אחוז המשלמים", "100"],
    ["אחוז מתוכם", "50"],
  ])
    await page.getByLabel(label).fill(value);
  const totals = page.getByText(/סה״כ · ללא עמלת קבלה/);
  await expect(totals).toContainText("30.00");
  await expect(totals).toContainText("70.00");
  await expect(totals).toContainText("2.00");
  await page.getByLabel("הצגת העברה בנקאית").check();
  await page.getByLabel("שם מוטב").fill("חשבון הדגמה");
  await page.getByText("שמירת הגדרות מתנות").click();
  await expect(page.getByText("ההגדרות נשמרו")).toBeVisible();
  await page.goto("/i/demo");
  await page.getByText("העברה בנקאית").click();
  await expect(page.getByText("חשבון הדגמה")).toBeVisible();
  await expect(page.locator(".gift-action")).toHaveCount(0);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "פרטי האירוע" }),
  ).toBeVisible();
  await expect(page.locator(".invitation-gifts")).toHaveCount(0);
});
