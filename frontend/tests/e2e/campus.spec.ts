import { expect, test } from "@playwright/test";

test("catalog, combined search, details, favorites and organizer source", async ({ page }) => {
  await page.goto("/organizations");
  await page.getByRole("searchbox").fill("роботов");
  await page.getByRole("button", { name: "Фильтры" }).click();
  await page.getByLabel("Категория", { exact: true }).selectOption("robotics");
  await page.getByLabel("Формат", { exact: true }).selectOption("onsite");
  await page.getByLabel("Набор", { exact: true }).selectOption("open");
  await page.getByRole("button", { name: "Применить фильтры" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("Найдено 1");
  await page.getByRole("link", { name: /^Робототехника Роботы/ }).click();
  await page.getByRole("button", { name: "Мастерская робототехники в избранном" }).click();
  await page.getByRole("link", { name: "Подробнее" }).click();
  await expect(page.getByRole("heading", { name: "Мастерская робототехники", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "Избранное", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Мастерская робототехники", level: 3 })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Мастерская робототехники", level: 3 })).toBeVisible();

  await page.goto("/organizations/bauman-kan");
  const source = page.getByRole("link", { name: "Страница клуба Bauman Kan" });
  await expect(source).toHaveAttribute("href", /^https:\/\/sport\.bmstu\.ru\/baumankan/);
  const organizer = page.getByRole("link", { name: "Посмотреть расписание тренировок ↗", exact: true });
  await page.context().route("https://sport.bmstu.ru/**", route => route.fulfill({ body: "Проверка внешнего перехода" }));
  const [popup] = await Promise.all([page.waitForEvent("popup"), organizer.click()]);
  await expect(popup).toHaveURL("https://sport.bmstu.ru/baumankan/schedule");
});

test("calendar excludes past and changed events, supports filters and event details", async ({ page }) => {
  await page.goto("/events");
  await expect(page.getByRole("heading", { name: "Встреча клуба разработки", exact: true })).toBeVisible();
  for (const name of ["Прошлая встреча клуба разработки", "Отменённая встреча", "Перенесённая встреча"]) {
    await expect(page.getByRole("heading", { name, exact: true })).toHaveCount(0);
  }
  await page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Встреча клуба разработки", exact: true }) })
    .getByRole("link", { name: "О мероприятии" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Встреча клуба разработки");
  await expect(page.getByRole("link", { name: "Клуб разработки" })).toBeVisible();
  await page.goto("/events?scope=past");
  await expect(page.getByRole("heading", { name: "Прошлая встреча клуба разработки" })).toBeVisible();
  await page.goto("/events?scope=changes");
  await expect(page.getByRole("heading", { name: "Перенесённая встреча" })).toBeVisible();
});

test("interest selection explains results and can be reopened and edited", async ({ page }) => {
  await page.goto("/discover");
  await page.getByRole("button", { name: "Начать подбор" }).click();
  await page.getByRole("button", { name: "Программирование", exact: true }).click();
  for (let step = 0; step < 6; step++) await page.getByRole("button", { name: "Дальше" }).click();
  await page.getByRole("button", { name: "Показать результаты" }).click();
  await expect(page.getByRole("heading", { name: "Результаты подбора" })).toBeVisible();
  const result = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Клуб разработки" }) });
  await expect(result.getByText("Почему подходит")).toBeVisible();
  await expect(result.getByRole("listitem").filter({ hasText: "Программирование" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Клуб разработки" })).toBeVisible();
  await page.getByRole("link", { name: "Изменить ответы" }).click();
  await expect(page.getByRole("button", { name: "Программирование", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("feedback, authenticated moderation and aggregate analytics", async ({ page, request }) => {
  const token = process.env.CAMPUS_MODERATOR_TOKEN;
  if (!token) throw new Error("Provide CAMPUS_MODERATOR_TOKEN for the test server");
  await page.goto("/organizations/demo-code");
  await page.getByRole("link", { name: "Сообщить об ошибке", exact: true }).click();
  const message = "Проверка данных на странице клуба " + Date.now();
  await page.getByLabel("Что нужно изменить?").fill(message);
  await page.getByRole("button", { name: "Отправить" }).click();
  await expect(page.getByRole("heading", { name: /Обращение №\d+ отправлено/ })).toBeVisible();
  expect((await request.get("/api/v1/moderation/reports")).status()).toBe(401);
  await page.goto("/moderation");
  await page.getByLabel("Ключ модератора").fill(token);
  await page.getByRole("button", { name: "Загрузить обращения" }).click();
  const card = page.getByRole("article").filter({ hasText: message });
  await card.getByLabel("Комментарий модератора").fill("Проверено по источнику");
  await card.getByRole("button", { name: "Сохранить решение" }).click();
  await expect(card).toHaveCount(0);
  await page.getByLabel("Статус обращения").selectOption("accepted");
  await page.getByRole("button", { name: "Загрузить обращения" }).click();
  await expect(card).toContainText("Принято");
  const now = new Date();
  const before = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);
  const after = new Date(now.getTime() + 2 * 86400000).toISOString().slice(0, 10);
  await page.getByLabel("Начало периода (мск)", { exact: true }).fill(before);
  await page.getByLabel("Конец периода (мск, не включая дату)").fill(after);
  await page.getByRole("button", { name: "Показать статистику" }).click();
  await expect(page.getByText(/Обращения — [1-9]/)).toBeVisible();
});

test("empty catalog, invalid route and lost API connection", async ({ page }) => {
  await page.goto("/organizations?q=zzzzzxyz");
  await expect(page.getByText(/По этому запросу ничего не найдено/)).toBeVisible();
  await page.goto("/organizations/not-a-real-record");
  await expect(page.getByRole("heading", { name: "Страница не найдена" })).toBeVisible();
  await page.route("**/api/v1/organizations**", route => route.abort());
  await page.goto("/organizations");
  await expect(page.getByRole("alert")).toContainText("Страница временно недоступна");
  await page.unroute("**/api/v1/organizations**");
  await page.getByRole("button", { name: "Повторить" }).click();
  await expect(page.getByRole("heading", { name: /Каталог клубов/, level: 1 })).toBeVisible();
});


test("an open registration link opens externally and records a click", async ({ page }) => {
  const signup = "https://example.com/campus-registration";
  await page.context().route(signup, route => route.fulfill({ body: "Тест внешней регистрации" }));
  await page.route("**/api/v1/events/demo-code-meetup", async route => {
    const response = await route.fetch();
    const item = await response.json();
    await route.fulfill({ response, json: { ...item, registration: "open", registration_url: signup } });
  });
  await page.goto("/events/demo-code-meetup");
  const [popup, analytics] = await Promise.all([
    page.waitForEvent("popup"),
    page.waitForRequest(request => request.url().endsWith("/api/v1/analytics")
      && request.method() === "POST" && request.postDataJSON().kind === "registration_click"),
    page.getByRole("link", { name: /Перейти к регистрации/ }).click(),
  ]);
  await expect(popup).toHaveURL(signup);
  expect((await analytics.response())?.status()).toBe(204);
});
