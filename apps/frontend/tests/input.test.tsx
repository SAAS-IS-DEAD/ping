import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { App } from "../src/App"

afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
})
it("corrects invalid address and count before first fetch", async () => {
	const fetcher = vi.fn(async () =>
		Response.json({
			status: "completed",
			target: "https://hr.etolegko-pro.ru",
			ip: "::1",
			count: 1,
			mode: "sequential",
			iterations: [{ index: 1, status: "reply", rttMs: 5, replyBytes: 0 }],
			averageRttMs: 5,
		}),
	)
	vi.stubGlobal("fetch", fetcher)
	render(<App />)
	const submit = () => fireEvent.submit(screen.getByRole("form"))
	submit()
	expect(screen.getByRole("alert").textContent).toContain("example.org")
	fireEvent.change(screen.getByLabelText("Адрес"), {
		target: { value: " https://hr.etolegko-pro.ru " },
	})
	fireEvent.change(screen.getByLabelText("Количество"), {
		target: { value: "0" },
	})
	submit()
	expect(screen.getByRole("alert").textContent).toContain("от 1 до 10")
	expect(fetcher).not.toHaveBeenCalled()
	fireEvent.change(screen.getByLabelText("Количество"), {
		target: { value: "1" },
	})
	submit()
	await screen.findByText("https://hr.etolegko-pro.ru · ::1")
	expect(screen.getByRole("cell", { name: "5 мс" })).toBeTruthy()
	expect(screen.getByRole("cell", { name: "0 Б" })).toBeTruthy()
	expect(fetcher).toHaveBeenCalledTimes(1)
})
