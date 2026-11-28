import { expect, test } from "@playwright/test"

// A 405 and Allow: POST confirm that both Nginx and the API are ready.
test.beforeAll(async ({ request }) => {
	await expect(async () => {
		const response = await request.get("/api/ping", { timeout: 2000 })
		expect(response.status()).toBe(405)
		expect(response.headers().allow).toBe("POST")
	}).toPass({ timeout: 30_000 })
})

for (const mode of ["sequential", "parallel"]) {
	test(`displays a completed ${mode} series`, async ({ page }) => {
		// Arrange
		await page.goto(mode === "parallel" ? "/ping/" : "/")
		await page
			.getByRole("textbox", { name: "Адрес", exact: true })
			.fill("frontend")
		await page.getByLabel("Количество").fill("2")
		await page.getByLabel("Режим").selectOption(mode)

		// Act
		await page.getByRole("button", { name: "Проверить" }).click()

		// Assert
		const rows = page.getByRole("table").locator("tbody tr")
		await expect(rows).toHaveCount(2)
		for (const [index, row] of (await rows.all()).entries()) {
			await expect(row.getByRole("cell")).toHaveText([
				String(index + 1),
				"Получен ответ",
				/^\d[\d\s]*(,\d+)? мс$/,
				/^[1-9]\d* Б$/,
			])
		}
		await expect(page.locator(".results footer")).toHaveText(
			/^Среднее время\d[\d\s]*(,\d+)? мс$/,
		)
	})
}
