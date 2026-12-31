import { expect, test, type Page } from "@playwright/test";
import { compose, freshApp } from "../docker";

const region = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const amount = async (page: Page, id: string) =>
  Number((await page.getByTestId(id).textContent())!.replace(/[$,]/g, ""));

async function trade(page: Page, side: "Buy" | "Sell", quantity: number, ticker: string) {
  const form = region(page, "Trade");
  await form.getByLabel("Ticker").fill(ticker);
  await form.getByLabel("Quantity").fill(String(quantity));
  await form.getByRole("button", { name: side }).click();
}

async function say(page: Page, message: string) {
  await region(page, "Chat").getByLabel("Message").fill(message);
  await page.keyboard.press("Enter");
}

test.beforeEach(async ({ page }) => {
  freshApp();
  await page.goto("/");
  await expect(page.getByTestId("connection")).toHaveText("Connected");
});

test("first launch shows ten tickers, $10,000 and moving prices", async ({ page }) => {
  await expect(region(page, "Watchlist").getByRole("listitem")).toHaveCount(10);
  await expect(page.getByTestId("cash")).toHaveText("$10,000.00");
  await expect(page.getByTestId("total-value")).toHaveText("$10,000.00");
  const prices = region(page, "Watchlist").getByRole("list");
  const before = await prices.textContent();
  await expect(prices).not.toHaveText(before!);
  await expect(region(page, "Price chart").locator(".recharts-line-curve")).toBeVisible();
});

test("adds and removes a watched ticker", async ({ page }) => {
  const watchlist = region(page, "Watchlist");
  await watchlist.getByLabel("Add ticker").fill("pypl");
  await page.keyboard.press("Enter");
  const row = watchlist.getByRole("listitem").filter({ hasText: "PYPL" });
  await expect(row).toContainText("$");
  await page.reload();
  await row.hover();
  await row.getByRole("button", { name: "Remove PYPL from watchlist" }).click();
  await expect(row).toHaveCount(0);
  await expect(watchlist.getByRole("listitem")).toHaveCount(10);
});

test("buys and sells shares", async ({ page }) => {
  const position = region(page, "Positions").getByRole("row").filter({ hasText: "AAPL" });

  await trade(page, "Buy", 10, "AAPL");
  await expect(region(page, "Trade").getByRole("status")).toContainText("Bought 10 AAPL at $");
  await expect(position).toContainText("10");
  const afterBuy = await amount(page, "cash");
  expect(afterBuy).toBeLessThan(9000);
  expect(await amount(page, "total-value")).toBeGreaterThan(9500);

  await trade(page, "Sell", 4, "AAPL");
  await expect(region(page, "Trade").getByRole("status")).toContainText("Sold 4 AAPL at $");
  await expect(position.getByRole("cell").nth(1)).toHaveText("6");
  expect(await amount(page, "cash")).toBeGreaterThan(afterBuy);

  await trade(page, "Sell", 6, "AAPL");
  await expect(position).toHaveCount(0);
});

test("explains a rejected trade", async ({ page }) => {
  await trade(page, "Buy", 1000, "NVDA");
  await expect(region(page, "Trade").getByRole("alert")).toHaveText("Insufficient cash");
  await expect(page.getByTestId("cash")).toHaveText("$10,000.00");
});

test("draws the heatmap and value chart", async ({ page }) => {
  await trade(page, "Buy", 5, "AAPL");
  await expect(region(page, "Heatmap").getByText("AAPL", { exact: true })).toBeVisible();
  await expect(region(page, "Heatmap").locator("rect[fill^='rgb']")).toHaveCount(1);
  await expect(region(page, "Portfolio value").locator(".recharts-line-curve")).toBeVisible();
});

test("trades through the chat and remembers the conversation", async ({ page }) => {
  await say(page, "buy 5 AAPL");
  const chat = region(page, "Chat");
  await expect(chat.getByText(/^Bought 5 AAPL at \$/)).toBeVisible();
  await expect(region(page, "Positions").getByRole("row")).toHaveCount(2);

  await say(page, "buy 1000 NVDA");
  await expect(chat.getByText("Couldn't buy 1,000 NVDA: Insufficient cash")).toBeVisible();

  await say(page, "add PYPL");
  await expect(region(page, "Watchlist").getByText("PYPL")).toBeVisible();

  await page.reload();
  await expect(chat.getByText(/^Bought 5 AAPL at \$/)).toBeVisible();
});

test("reconnects by itself after the server goes away", async ({ page }) => {
  compose("stop");
  await expect(page.getByTestId("connection")).toHaveText("Reconnecting");
  await expect(page.getByTestId("connection")).toHaveText("Disconnected", { timeout: 15_000 });
  compose("up", "--detach", "--wait");
  await expect(page.getByTestId("connection")).toHaveText("Connected", { timeout: 15_000 });
  const prices = region(page, "Watchlist").getByRole("list");
  const before = await prices.textContent();
  await expect(prices).not.toHaveText(before!);
});
