import { test, expect, type Page } from "@playwright/test";
async function choose(page: Page, field: "出発地" | "目的地", id: string) {
  await page.getByRole("combobox", { name: field, exact: true }).fill(id);
  await page
    .getByRole("option", { name: new RegExp("^" + id.normalize("NFKC") + " ") })
    .click();
}
test.beforeEach(async ({ page }) => {
  await page.route("https://cyberjapandata.gsi.go.jp/**", (r) => r.abort());
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "TsukuMap", exact: true }),
  ).toBeVisible();
  const panel = page.getByRole("button", { name: "検索・経路を開く" });
  if (await panel.isVisible()) await panel.click();
  await expect(page.getByTestId("route-time")).toHaveText("32秒");
});
test("departure and arrival autocomplete show selected places and update route", async ({
  page,
}) => {
  await expect(
    page.getByRole("combobox", { name: "出発地", exact: true }),
  ).toHaveValue(/3A102/);
  await expect(
    page.getByRole("combobox", { name: "目的地", exact: true }),
  ).toHaveValue(/3A101/);
  const origin = page.getByRole("combobox", { name: "出発地", exact: true });
  await origin.click();
  await expect(page.getByRole("option", { name: /^3A102 / })).toBeVisible();
  await origin.press("Escape");
  await choose(page, "目的地", "３Ａ２０１");
  await expect(page.getByTestId("route-time")).toHaveText("1分02秒");
  await expect(
    page.getByRole("combobox", { name: "目的地", exact: true }),
  ).toHaveValue(/3A201/);
  await expect(
    page.getByText("境界要確認：3A201", { exact: true }),
  ).toHaveCount(0);
});
test("symmetric swap preserves time and reverses floor transitions", async ({
  page,
}) => {
  await choose(page, "目的地", "3A201");
  await page.getByRole("button", { name: /別の経路/ }).click();
  await expect(page.getByTestId("route-time")).toHaveText("1分16秒");
  await page
    .getByRole("button", { name: "出発地と目的地を入れ替える" })
    .click();
  await expect(page.getByTestId("route-time")).toHaveText("1分02秒");
  await page.getByRole("button", { name: /別の経路/ }).click();
  await expect(page.getByTestId("route-time")).toHaveText("1分16秒");
  await page.getByText("経路の詳細", { exact: true }).click();
  await page
    .getByRole("button", { name: /エレベーターで2階から1階へ/ })
    .click();
  await expect(
    page.getByRole("button", { name: "1階", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByText("往復の通行条件と所要時間は同じと仮定しています。", {
      exact: true,
    }),
  ).toBeVisible();
});
test("keyboard suggestions support arrows enter escape and unmatched text", async ({
  page,
}) => {
  const input = page.getByRole("combobox", { name: "目的地", exact: true });
  await input.fill("3A20");
  await input.press("ArrowDown");
  await input.press("Enter");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(input).toHaveValue(/3A20/);
  await input.fill("存在しない部屋");
  await expect(page.getByText("該当する地点はありません")).toBeVisible();
  await input.press("Escape");
  await expect(input).not.toHaveValue("存在しない部屋");
  await page.getByRole("button", { name: "5階", exact: true }).click();
  await choose(page, "目的地", "3A201");
  await expect(
    page.getByRole("button", { name: "1階", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
});
test("no alternative stays absent in both directions and same-place is distinct", async ({
  page,
}) => {
  await choose(page, "出発地", "3A103");
  await choose(page, "目的地", "3A113");
  await expect(page.getByTestId("route-time")).toHaveText("11秒");
  await expect(page.getByText("代替結果は未提供")).toBeVisible();
  await page
    .getByRole("button", { name: "出発地と目的地を入れ替える" })
    .click();
  await expect(page.getByTestId("route-time")).toHaveText("11秒");
  await expect(page.getByText("代替結果は未提供")).toBeVisible();
  await choose(page, "目的地", "3A113");
  await expect(page.getByText("出発地と目的地が同じです")).toBeVisible();
});
test("Japanese chrome rounded controls and university purple theme", async ({
  page,
}) => {
  await expect(
    page.getByText(
      /EXPLORE|ROUTE OPTIONS|WAYPOINTS|FLOOR PLAN|UNIVERSITY OF TSUKUBA|RESEARCH PROTOTYPE|GROUP PROJECT|SELECTED PLACE/,
    ),
  ).toHaveCount(0);
  expect(
    await page
      .locator(".brand-icon")
      .evaluate((e) => getComputedStyle(e).backgroundColor),
  ).toBe("rgb(71, 33, 109)");
  expect(
    await page
      .getByRole("combobox", { name: "出発地", exact: true })
      .evaluate((e) =>
        parseFloat(getComputedStyle(e.parentElement!).borderRadius),
      ),
  ).toBeGreaterThanOrEqual(16);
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
test("floor switching preserves the route without diagnostic notices", async ({ page }) => {
  await expect(
    page.getByText("一部の屋外通路を含みます", { exact: true }),
  ).toHaveCount(0);
  await choose(page, "目的地", "3A201");
  await page.getByRole("button", { name: /別の経路/ }).click();
  await page.getByRole("button", { name: "5階", exact: true }).click();
  await expect(page.getByTestId("route-time")).toHaveText("1分16秒");
  await expect(
    page.getByText("境界要確認：3A201", { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText(/研究用プロトタイプ|実地未検証の研究用データ|研究用・暫定版/)).toHaveCount(0);
  await choose(page, "目的地", "3A219");
  await expect(
    page.getByText("地点の確度が低い：3A219", { exact: true }),
  ).toHaveCount(0);
});
test("network and loading failures remain usable", async ({ page }) => {
  await expect(page.getByText("背景地図を取得できません。")).toBeVisible();
  await page.route("**/data/3a/manifest.json", (r) =>
    r.fulfill({ status: 503, body: "" }),
  );
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "データを読み込めませんでした" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "再読み込み" })).toBeVisible();
});

test("map stairs advance consecutive floors and route steps highlight their location", async ({
  page,
}) => {
  await choose(page, "目的地", "3A410");
  const map = page.getByRole("region", { name: "第二・第三エリアの地図" });
  for (const floor of [2, 3, 4]) {
    await map
      .locator('.transition-marker[title*="' + floor + '階へ移動"]')
      .first()
      .click();
    await expect(
      page.getByRole("button", { name: floor + "階", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(map.locator(".selected-step-marker")).toHaveCount(1);
  }
  await expect(map.locator(".transition-marker")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "4階", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByText("経路の詳細", { exact: true }).click();
  await page.locator(".steps li:not(.is-transition) button").first().click();
  await expect(
    page.getByRole("button", { name: "1階", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(map.locator(".selected-step-path")).toHaveCount(1);
  await expect(map.locator(".selected-step-marker")).toHaveCount(1);
  await expect(map.locator(".selected-step-label")).toHaveCount(0);
  await choose(page, "目的地", "3A201");
  await expect(map.locator(".selected-step-marker")).toHaveCount(0);
  await page.getByText("経路オプション", { exact: true }).click();
  await page
    .getByRole("radio", { name: "エレベーター経路", exact: true })
    .check();
  await expect(page.getByTestId("route-time")).toHaveText("1分16秒");
  const elevator = map.locator(
    '.transition-marker[title*="エレベーターで2階へ移動"]',
  );
  await elevator.focus();
  await elevator.press("Enter");
  await expect(
    page.getByRole("button", { name: "2階", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("route options explain missing results and place details are separate and closable", async ({
  page,
}) => {
  await choose(page, "目的地", "3A302");
  await page.getByText("経路オプション", { exact: true }).click();
  await expect(
    page.getByRole("radio", { name: "エレベーター経路", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByText("階段を使わないエレベーター経路は提供結果にありません。", {
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "1階", exact: true }).click();
  const label = page
    .locator(".leaflet-tooltip.room-label")
    .filter({ hasText: /^3A110$/ });
  await label.scrollIntoViewIfNeeded();
  const box = await label.boundingBox();
  if (!box) throw new Error("Room label missing");
  await page.mouse.click(box.x - 10, box.y + box.height / 2);
  const detail = page.getByRole("region", { name: "場所の詳細" });
  await expect(detail).toBeVisible();
  await expect(detail).toContainText("3A110");
  await expect(
    page.locator(".sidebar").getByTestId("selected-place"),
  ).toHaveCount(0);
  await detail.getByRole("button", { name: "場所の詳細を閉じる" }).click();
  await expect(detail).toHaveCount(0);
});

test("3A and 3B connect via the campus network in both directions", async ({
  page,
}) => {
  await choose(page, "出発地", "3A301");
  await choose(page, "目的地", "3B302");
  await page.getByText("経路の詳細", { exact: true }).click();
  await expect(page.locator(".steps")).toContainText("渡り廊下");
  await expect(page.locator(".steps li").last()).toContainText("3B302");
  const time = await page.getByTestId("route-time").innerText();
  await page
    .getByRole("button", { name: "出発地と目的地を入れ替える" })
    .click();
  await expect(page.getByTestId("route-time")).toHaveText(time);
  await expect(page.locator(".steps li").last()).toContainText("3A301");
  await expect(
    page.locator(".leaflet-active-route-pane path").first(),
  ).toBeVisible();
});

test("bus stops are selectable and mapped facilities change floors off-route", async ({
  page,
}) => {
  await choose(page, "目的地", "BUS_第三エリア前_1");
  await expect(page.getByTestId("route-time")).toHaveText("3分22秒");
  const stop = page.locator(".bus-icon").filter({ visible: true }).first();
  await stop.click();
  await expect(page.getByTestId("selected-place")).toContainText("バス停");
  for (const kind of ["エレベーター", "階段"]) {
    await page
      .locator('.floor-icon[title*="' + kind + '"]')
      .first()
      .click();
    await page.getByRole("button", { name: "↑ 2階へ" }).click();
    await expect(
      page.getByRole("button", { name: "2階", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await page
      .locator('.floor-icon[title*="' + kind + '"]')
      .first()
      .click();
    await page.getByRole("button", { name: "↓ 1階へ" }).click();
  }
});

test("mobile map gains space when the panel closes and shows the legend on demand", async ({ page, isMobile }) => {
  test.skip(!isMobile);
  const map = page.locator(".campus-map");
  const expanded = await map.boundingBox();
  await page.getByRole("button", { name: "経路パネルを折りたたむ" }).click();
  const collapsed = await map.boundingBox();
  expect(collapsed!.height).toBeGreaterThan(expanded!.height);
  expect(collapsed!.height).toBeGreaterThan(page.viewportSize()!.height * 0.7);
  await expect(page.locator(".map-legend")).toBeHidden();
  await page.getByRole("button", { name: "凡例" }).click();
  await expect(page.locator(".map-legend")).toBeVisible();
});
