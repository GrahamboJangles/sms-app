import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: process.env.CHROME });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(4500);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(process.env.URL || "http://localhost:3100", {
    waitUntil: "networkidle",
  });
  await page.evaluate(() => document.fonts.ready);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [1024, 768],
    [820, 900],
    [390, 844],
    [360, 640],
    [320, 568],
    [390, 360],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    if (width <= 790) {
      if (await page.locator(".back").isVisible()) await click("Back");
      await page.locator(".thread").first().click();
    }
    await page.waitForTimeout(150);
    const dims = await page.evaluate(() => {
      const rect = (s) => document.querySelector(s).getBoundingClientRect();
      return {
        overflow: [
          ...document.querySelectorAll(
            "main,aside,article,header,.composer,.listHead,.log,.filters,.thread,.list,nav",
          ),
        ]
          .filter((el) => el.scrollWidth > el.clientWidth + 1)
          .map((el) => el.className || el.tagName),
        bottom: rect(".composer").bottom,
        top: rect(".composer").top,
        header: rect("header").bottom,
        scroll: document.querySelector(".log").scrollTop,
      };
    });
    console.log(width, height, dims);
    assert.equal(dims.overflow.length, 0);
    assert(dims.bottom <= height && dims.top > dims.header);
    if (width === 1440 || (width === 390 && height === 844))
      await page.screenshot({ path: `/tmp/${width}.png` });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await click("View image");
  await click("Close");
  await page.locator(".text").last().click();
  await click("🔥");
  await page.locator(".reaction").last().waitFor();
  await page.locator("textarea").fill("test message " + "a".repeat(300));
  await click("Send message");
  await page.waitForTimeout(700);
  await page.reload({ waitUntil: "networkidle" });
  await page.locator(".thread").first().click();
  assert(
    (await page.locator(".text").last().innerText()).startsWith("test message"),
  );
  await click("Search conversation");
  await page.locator(".inner input").fill("Saturday");
  assert.equal(await page.locator(".text").count(), 1);
  await click("Close search");
  await click("Back");
  await click("Unread 3");
  assert.equal(await page.locator(".thread").count(), 3);
  await click("New message");
  await page.locator("[name=to]").fill("Test contact");
  await page.locator("[name=to]").press("Enter");
  await page.locator("textarea").fill("demo");
  await click("Send message");
  await page.getByText("demo", { exact: true }).last().waitFor();
  await page.locator("input[type=file]").setInputFiles("public/1.jpg");
  await page.locator(".attachment").waitFor();
  await click("Send message");
  await page.locator(".picture").waitFor();
  await page.locator("textarea").fill("Tomorrow");
  await click("Schedule message");
  await page.locator("[name=date]").fill("2033-10-02T12:00");
  await click("Schedule");
  await click("Back");
  await click("Scheduled");
  await click("Cancel scheduled message");
  await page.getByText("No scheduled messages").waitFor();
  await click("Close");
  await page.locator(".thread").first().click();
  await click("More options");
  await click("Archive conversation");
  await click("Archived");
  await page.locator(".thread").first().click();
  await click("More options");
  await click("Restore conversation");
  await click("Messages");
  await page.locator(".thread").filter({ hasText: "Test contact" }).waitFor();
  await page.locator(".thread").filter({ hasText: "Test contact" }).click();
  await click("More options");
  await page
    .locator(".dialog .chips button")
    .filter({ hasText: "Friends" })
    .click();
  await page.locator(".dialog input[name=group]").fill("Hiking Buddies");
  await page.locator(".dialog input[name=group]").press("Enter");
  assert.deepEqual(
    await page.locator(".dialog .chips .chosen").allInnerTexts(),
    ["Friends", "Hiking Buddies"],
  );
  await click("Close");
  await page.waitForTimeout(700);
  await page.reload({ waitUntil: "networkidle" });
  await page.locator(".thread").filter({ hasText: "Test contact" }).click();
  await click("More options");
  assert.deepEqual(
    await page.locator(".dialog .chips .chosen").allInnerTexts(),
    ["Friends", "Hiking Buddies"],
  );
  await click("Close");
  await page
    .locator(".filters.tags button")
    .filter({ hasText: "Friends" })
    .click();
  assert.equal(await page.locator(".thread").count(), 6);
  await page
    .locator(".filters.tags button")
    .filter({ hasText: "Hiking Buddies" })
    .click();
  assert.equal(await page.locator(".thread").count(), 1);
  await page
    .locator(".filters.tags button")
    .filter({ hasText: "Everyone" })
    .click();
  assert.deepEqual(errors, []);
  console.log("Interactions passed");
} finally {
  await browser.close();
}
