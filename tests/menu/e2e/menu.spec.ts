import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("гость видит сообщение о недействительном QR", async ({ page }) => {
  await page.goto("/q/invalid-token");
  await expect(page.getByRole("heading", { name: "QR-код недействителен" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Вызвать официанта" })).toHaveCount(0);
});

test("гость открывает созданное владельцем меню и вызывает официанта", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const {
    MENU_E2E_OWNER_EMAIL: email,
    MENU_E2E_OWNER_PASSWORD: password,
    MENU_E2E_ORG: org,
  } = process.env;
  test.skip(
    !email || !password || !org,
    "Нужны учётные данные владельца тестовой организации с активным меню",
  );
  const suffix = randomUUID().slice(0, 8);
  const category = `Напитки ${suffix}`;
  const dish = `Кофе ${suffix}`;
  const table = `Стол ${suffix}`;
  await page.goto("/login");
  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Пароль", { exact: true }).fill(password!);
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await page.waitForURL("**/dashboard/**");
  await page.goto(`/dashboard/${org}/menu`);
  await page.getByRole("button", { name: "Добавить категорию" }).click();
  await page.getByLabel("Название категории").fill(category);
  await page.getByRole("button", { name: "Сохранить" }).click();
  await page.getByRole("button", { name: "Добавить блюдо" }).click();
  await page.getByLabel("Категория", { exact: true }).click();
  await page.getByRole("option", { name: category }).click();
  await page.getByLabel("Название блюда").fill(dish);
  await page.getByLabel(/Цена/).fill("800");
  await page.getByRole("button", { name: "Сохранить" }).click();
  await expect(page.getByText(dish, { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "QR-коды столов" }).click();
  await page.waitForURL(`**/dashboard/${org}/points`);
  await page.getByRole("button", { name: "Выпустить QR" }).first().click();
  await page.getByLabel("Для чего").click();
  await page.getByRole("option", { name: "Меню на столе" }).click();
  await page.getByLabel("Подпись").fill(table);
  await page.getByRole("button", { name: "Выпустить", exact: true }).click();
  await page.getByText(table, { exact: true }).click();
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: baseURL });
  await page.getByRole("button", { name: "Скопировать ссылку" }).click();
  const url = await page.evaluate(() => navigator.clipboard.readText());
  expect(new URL(url).pathname).toMatch(/^\/q\/[0-9a-f]{32}$/);
  await page.goto(`/dashboard/${org}/menu/calls`);
  const guest = await browser.newPage({ viewport: { width: 360, height: 800 } });
  try {
    await guest.goto(url);
    await expect(guest.getByText(category, { exact: true }).first()).toBeVisible();
    await expect(guest.getByText(dish, { exact: true })).toBeVisible();
    await guest.getByRole("button", { name: "Вызвать официанта" }).click();
    const call = page.getByRole("listitem").filter({ hasText: table });
    await expect(call).toBeVisible();
    await call.getByRole("button", { name: "Закрыть вызов" }).click();
    await expect(call).toHaveCount(0);
  } finally {
    await guest.close();
  }
});
