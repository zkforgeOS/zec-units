import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const COINBASE = "https://api.exchange.coinbase.com/**";
const COINGECKO = "https://api.coingecko.com/**";

const zec = (page: Page) => page.getByLabel("ZEC", { exact: true });
const mzec = (page: Page) => page.getByLabel("Millizec (mZEC)");
const zat = (page: Page) => page.getByLabel("Zatoshis", { exact: true });

async function expectAmounts(page: Page, values: [string, string, string]) {
  await expect(zec(page)).toHaveValue(values[0]);
  await expect(mzec(page)).toHaveValue(values[1]);
  await expect(zat(page)).toHaveValue(values[2]);
}

const pricedAt = (price: string) => ({
  json: { price, time: new Date().toISOString() },
  headers: { "access-control-allow-origin": "*" },
});

test("[A1] every field updates the other two exactly", async ({ page }) => {
  await page.goto("/");
  await zec(page).fill("20999999.99999999");
  await expectAmounts(page, ["20999999.99999999", "20999999999.99999", "2099999999999999"]);
  await zat(page).fill("1");
  await expectAmounts(page, ["0.00000001", "0.00001", "1"]);
  await mzec(page).fill("21000000000");
  await expectAmounts(page, ["21000000", "21000000000", "2100000000000000"]);
});

test("[A2] refuses too many decimals in each unit", async ({ page }) => {
  await page.goto("/");
  await zec(page).fill("0.123456789");
  await expect(page.getByRole("alert")).toContainText("ZEC has at most 8 decimals");
  await expect(zec(page)).toHaveAttribute("aria-invalid", "true");
  await mzec(page).fill("0.123456");
  await expect(page.getByRole("alert")).toContainText("mZEC has at most 5 decimals");
  await zat(page).fill("1.5");
  await expect(page.getByRole("alert")).toContainText("Zatoshis are whole numbers");
});

test("[A3] refuses negatives and amounts above the maximum, and empties the rest", async ({ page }) => {
  await page.goto("/");
  await zec(page).fill("-1");
  await expect(page.getByRole("alert")).toContainText("Negative amounts are not valid");
  await expectAmounts(page, ["-1", "", ""]);
  await zec(page).fill("21000000.00000001");
  await expect(page.getByRole("alert")).toContainText("Above the maximum of 21,000,000 ZEC");
  await expectAmounts(page, ["21000000.00000001", "", ""]);
  await expect(page.getByRole("button", { name: "Copy link" })).toBeDisabled();
});

test("[A4] accepts a pasted value with separators and refuses unclear grouping", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await page.evaluate(() => navigator.clipboard.writeText(" 1 234 567.5 "));
  await zec(page).fill("");
  await zec(page).press("ControlOrMeta+v");
  await expect(zat(page)).toHaveValue("123456750000000");
  await zat(page).fill("150,000,000");
  await expect(zec(page)).toHaveValue("1.5");
  await zat(page).blur();
  await expect(zat(page)).toHaveValue("150000000");
  await zec(page).fill("1,5");
  await expect(page.getByRole("alert")).toContainText("group digits in threes");
});

test("[A5] copies plain values and restores a shared link", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await mzec(page).fill("1,234.5");
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await page.getByRole("button", { name: "Copy Zatoshis amount" }).click();
  await expect(page.getByText("Zatoshis amount copied.")).toBeVisible();
  expect(await clipboard()).toBe("123450000");
  await page.getByRole("button", { name: "Copy ZEC amount" }).click();
  await expect.poll(clipboard).toBe("1.2345");
  await page.getByRole("button", { name: "Copy Millizec amount" }).click();
  await expect.poll(clipboard).toBe("1234.5");
  await expect(page).toHaveURL(/\?mzec=1234\.5$/);
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect.poll(clipboard).toMatch(/\?mzec=1234\.5$/);
  await page.goto(await clipboard());
  await expectAmounts(page, ["1.2345", "1234.5", "123450000"]);
});

test("[A5] explains a link with an invalid amount", async ({ page }) => {
  await page.goto("/?zat=1.5");
  await expect(page.getByRole("alert")).toContainText("Zatoshis are whole numbers");
});

test("[A6] loads an amount from the reference table", async ({ page }) => {
  await page.goto("/");
  const row = page.getByRole("row", { name: /ZIP 317 minimum fee/ });
  await expect(row.getByRole("cell").nth(0)).toHaveText("0.00002");
  await expect(row.getByRole("cell").nth(1)).toHaveText("0.02");
  await expect(row.getByRole("cell").nth(2)).toHaveText("2,000");
  await row.getByRole("button").click();
  await expectAmounts(page, ["0.00002", "0.02", "2000"]);
  await expect(zat(page)).toBeFocused();
});

test("[A7] requests a price only when switched on and shows source and age", async ({ page }) => {
  let requests = 0;
  await page.route(COINBASE, (route) => {
    requests += 1;
    return route.fulfill(pricedAt("800.50"));
  });
  await page.goto("/?zec=2");
  await expect(zat(page)).toHaveValue("200000000");
  expect(requests).toBe(0);
  await page.getByLabel("US dollar value").check();
  const usd = page.getByTestId("usd");
  await expect(usd).toContainText("$1,601.00");
  await expect(usd).toContainText("$800.50 per ZEC, Coinbase Exchange, less than a minute old");
  expect(requests).toBeGreaterThan(0);
});

test("[A7] says when the price is unavailable and keeps converting", async ({ page }) => {
  await page.route(COINBASE, (route) => route.abort());
  await page.route(COINGECKO, (route) => route.fulfill({ status: 429, body: "" }));
  await page.goto("/");
  await page.getByLabel("US dollar value").check();
  await expect(page.getByText("Live price unavailable.")).toBeVisible();
  await expect(page.getByTestId("usd")).not.toContainText("$");
  await zec(page).fill("0.5");
  await expect(zat(page)).toHaveValue("50000000");
});

test("live price source answers, or its outage is stated", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("US dollar value").check();
  await expect(page.getByTestId("usd")).toContainText(/per ZEC|Live price unavailable/, { timeout: 25_000 });
});

for (const width of [360, 1280]) {
  test(`is accessible and does not scroll sideways at ${width} px`, async ({ page }) => {
    await page.route(COINBASE, (route) => route.fulfill(pricedAt("800.50")));
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/?zec=21000000");
    await page.getByLabel("US dollar value").check();
    await expect(page.getByTestId("usd")).toContainText("per ZEC");
    const audit = async () => (await new AxeBuilder({ page }).analyze()).violations.map((violation) => violation.id);
    expect(await audit()).toEqual([]);
    await zec(page).fill("21000001");
    await expect(page.getByRole("alert")).toBeVisible();
    expect(await audit()).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}
