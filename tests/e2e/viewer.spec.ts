import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.route("https://cyberjapandata.gsi.go.jp/**", (route) =>
    route.abort(),
  );
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "3A Walking Atlas" }),
  ).toBeVisible();
});
test("map search and floor selection keep data visible without tiles", async ({
  page,
}) => {
  await expect(page.getByTestId("route-time")).toHaveText("32秒");
  await page.getByLabel("教室・施設を検索").fill("３Ａ２０１");
  await page.getByRole("button", { name: /3A201 システム情報/ }).click();
  await expect(page.getByTestId("selected-place")).toContainText("3A201");
  await page.getByRole("button", { name: "2F", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "2F", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByText("境界要確認", { exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByText("背景地図を取得できません。")).toBeVisible();
});
test("route alternatives and transitions retain total and warnings", async ({
  page,
}) => {
  await page.getByLabel("目的地", { exact: true }).selectOption("3A201");
  await expect(page.getByTestId("route-time")).toHaveText("1分02秒");
  await page.getByRole("button", { name: /別の経路/ }).click();
  await expect(page.getByTestId("route-time")).toHaveText("1分16秒");
  await page.getByRole("button", { name: /エレベーターで1Fから2Fへ/ }).click();
  await expect(
    page.getByRole("button", { name: "2F", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("route-time")).toHaveText("1分16秒");
  await expect(page.getByText("実地未検証の研究用データ")).toBeVisible();
});
test("reverse and same-place results are not fabricated", async ({ page }) => {
  await page
    .getByRole("button", { name: "出発地と目的地を入れ替える" })
    .click();
  await expect(page.getByText("逆方向の経路データは未提供")).toBeVisible();
  await page.getByLabel("目的地", { exact: true }).selectOption("3A101");
  await expect(page.getByText("出発地と目的地が同じです")).toBeVisible();
});
test("no alternative is shown as missing rather than invented", async ({
  page,
}) => {
  await page.getByLabel("出発地", { exact: true }).selectOption("3A103");
  await page.getByLabel("目的地", { exact: true }).selectOption("3A113");
  await expect(page.getByTestId("route-time")).toHaveText("11秒");
  await expect(page.getByText("代替結果は未提供")).toBeVisible();
});
test("mobile and desktop controls fit viewport", async ({ page }) => {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
  ).toBe(false);
  await expect(
    page.getByRole("link", { name: "地理院タイル（国土地理院）" }),
  ).toBeVisible();
  await page.screenshot({
    path: "reports/viewer-" + test.info().project.name + ".png",
    fullPage: true,
  });
});
test("data failures have a recoverable error screen", async ({ page }) => {
  await page.route("**/data/3a/manifest.json", (r) =>
    r.fulfill({ status: 503, body: "" }),
  );
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "データを読み込めませんでした" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "再読み込み" })).toBeVisible();
});
test("outdoor passage is identified only on affected routes", async ({
  page,
}) => {
  await expect(
    page.getByText("一部の屋外通路を含みます", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("出発地", { exact: true }).selectOption("3A103");
  await page.getByLabel("目的地", { exact: true }).selectOption("3A113");
  await expect(
    page.getByText("一部の屋外通路を含みます", { exact: true }),
  ).toHaveCount(0);
});
test("keyboard search commits and closes menu, then destination resets floor", async ({
  page,
}) => {
  const search = page.getByLabel("教室・施設を検索");
  await search.fill("3A201");
  await search.press("Enter");
  await expect(page.locator(".search-results")).toHaveCount(0);
  await page.getByRole("button", { name: "5F", exact: true }).click();
  await page.getByRole("button", { name: "ここへ", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "1F", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByText("境界要確認：3A201", { exact: true }),
  ).toBeVisible();
  await search.fill("3A");
  await search.press("Escape");
  await expect(page.locator(".search-results")).toHaveCount(0);
});
test("place confidence and endpoint boundary persist across floor and rank", async ({
  page,
}) => {
  await page.getByLabel("教室・施設を検索").fill("3A219");
  await page.getByRole("button", { name: /3A219 / }).click();
  await expect(page.getByTestId("selected-place")).toContainText(
    "データ確度：低",
  );
  await page.getByLabel("目的地", { exact: true }).selectOption("3A201");
  await expect(
    page.getByText("境界要確認：3A201", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: /別の経路/ }).click();
  await page.getByRole("button", { name: "5F", exact: true }).click();
  await expect(
    page.getByText("境界要確認：3A201", { exact: true }),
  ).toBeVisible();
});
