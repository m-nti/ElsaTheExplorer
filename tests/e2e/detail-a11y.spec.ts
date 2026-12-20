/**
 * Detail accessibility — the live-region relocation and the reading room's
 * announce/browse contract (#17, ADR-0010 §1).
 */
import { expect, test } from "@playwright/test";
import { mockElsaCatalogue } from "./support/detail-catalogue";

test.beforeEach(async ({ page }) => {
  await mockElsaCatalogue(page);
});

test("E-LIVE-02/07/11/12: both regions follow the dialog and come home to their siblings", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator('[data-focus-id="elsa-02"]').click();
  const dialog = page.locator("dialog.card-dialog[open]");
  await expect(dialog).toBeVisible();
  for (const id of ["live-status", "live-alert"]) {
    await expect(page.locator(`#${id}`)).toHaveCount(1);
    expect(
      await page.evaluate(
        (regionId) => document.getElementById(regionId)!.closest("dialog[open]") !== null,
        id,
      ),
    ).toBe(true);
  }
  await page.evaluate(() => {
    (document.querySelector("#live-status") as HTMLElement & { __probe?: number }).__probe = 1;
    (document.querySelector("#live-alert") as HTMLElement & { __probe?: number }).__probe = 2;
  });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  expect(
    await page.evaluate(
      () => (document.querySelector("#live-status") as HTMLElement & { __probe?: number }).__probe,
    ),
  ).toBe(1);
  expect(
    await page.evaluate(
      () => (document.querySelector("#live-alert") as HTMLElement & { __probe?: number }).__probe,
    ),
  ).toBe(2);
  // The native `close` event is queued after `[open]` is removed; poll the
  // home assertion so the test never races the close handler's release.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const status = document.querySelector("#live-status")!;
        const alert = document.querySelector("#live-alert")!;
        const main = document.querySelector("main")!;
        return {
          sameParent:
            status.parentElement === main.parentElement &&
            alert.parentElement === main.parentElement,
          beforeMain:
            status.nextElementSibling?.id === "live-alert" &&
            alert.nextElementSibling?.tagName === "MAIN",
          outsideDialog: status.closest("dialog") === null && alert.closest("dialog") === null,
        };
      }),
    )
    .toEqual({ sameParent: true, beforeMain: true, outsideDialog: true });
});

test("E-IMG-02/06/08: a failed detail image leaves a readable frame and no modal", async ({ page }) => {
  let photoRequests = 0;
  await page.route("**/photo-unavailable-detail.webp", (route) => {
    photoRequests += 1;
    return route.abort();
  });
  await page.goto("/?photo=elsa-01");
  await expect(page.locator(".card-dialog .printed-plate")).toBeVisible();
  await expect(page.locator(".card-dialog .name")).toHaveText("Blickkontakt-Expertin");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(".card-dialog .printed-plate")).toBeVisible();
  expect(photoRequests).toBe(1);
  await expect(page.locator("dialog[role=alert]")).toHaveCount(0);
});

test("E-BRW-03 (keyboard↔chevron parity)/04/09/10/14: one destination, both wraps, one announcement, focus stays, hint agrees", async ({
  page,
}) => {
  // Isolate the navigation line: milestones and both one-card rooms are
  // already settled, so this step has no completion/milestone follow-up.
  await page.addInitScript(() => {
    localStorage.setItem(
      "lucky-elsa.flags.v1",
      JSON.stringify({ milestones: ["25", "50", "75"] }),
    );
    const snapshot = {
      completedAt: "2026-12-06T00:00:00.000Z",
      memberCount: 1,
      manifestStamp: "seed",
    };
    localStorage.setItem(
      "lucky-elsa.sets.v1",
      JSON.stringify({ "departure-hall": snapshot, "portrait-room": snapshot }),
    );
  });
  await page.goto("/?photo=elsa-04#ausstellung/1");
  const hash = await page.evaluate(() => location.hash);
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("dialog.card-dialog")).toHaveAttribute("data-card-id", "elsa-01");
  expect(new URL(page.url()).searchParams.get("photo")).toBe("elsa-01");
  await expect(page.locator("#live-status")).toHaveText(
    "1 von 4. 01. Blickkontakt-Expertin. Holo-Pracht.",
  );
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("DIALOG");
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("dialog.card-dialog")).toHaveAttribute("data-card-id", "elsa-04");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("dialog.card-dialog")).toHaveAttribute("data-card-id", "elsa-01");
  await page.getByRole("button", { name: "Nächste Karte" }).click();
  await expect(page.locator("dialog.card-dialog")).toHaveAttribute("data-card-id", "elsa-02");
  await expect.poll(() => new URL(page.url()).searchParams.get("photo")).toBe("elsa-02");
  await expect(page.locator("#card-hint")).toHaveText(
    "Karte antippen zum Umdrehen · ← → zur nächsten",
  );
  expect(await page.locator("#card-hint").textContent()).not.toMatch(/wisch|swipe/i);
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => location.hash)).toBe(hash);
});
