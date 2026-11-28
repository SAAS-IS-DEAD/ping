import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { App } from "../src/App"

afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
})
it.each(["transport", "dns", "loss"])("renders %s outcome", async (kind) => {
	vi.stubGlobal("fetch", async () => {
		if (kind === "transport") throw Error()
		if (kind === "dns")
			return Response.json({
				status: "dns_error",
				target: "missing.invalid",
				count: 1,
				mode: "sequential",
				iterations: [],
				averageRttMs: null,
				message: "Не удалось определить адрес",
			})
		return Response.json({
			status: "completed",
			target: "::1",
			ip: "::1",
			count: 2,
			mode: "parallel",
			iterations: [
				{ index: 1, status: "timeout", message: "Время ожидания истекло" },
				{ index: 2, status: "not_sent", message: "Не отправлено" },
			],
			averageRttMs: null,
		})
	})
	render(<App />)
	fireEvent.change(screen.getByLabelText("Адрес"), { target: { value: "::1" } })
	fireEvent.submit(screen.getByRole("form"))
	expect(
		await screen.findByText(
			kind === "transport"
				? "Нет связи с сервисом"
				: kind === "dns"
					? "Не удалось определить адрес"
					: "Нет ответов",
		),
	).toBeTruthy()
	if (kind === "loss") expect(screen.getByText("Не отправлено")).toBeTruthy()
})

it("recovers after a malformed completed response", async () => {
	const fetcher = vi
		.fn()
		.mockResolvedValueOnce(Response.json({ status: "completed" }))
		.mockResolvedValueOnce(
			Response.json({
				status: "completed",
				target: "::1",
				ip: "::1",
				count: 1,
				mode: "sequential",
				iterations: [{ index: 1, status: "reply", rttMs: 4, replyBytes: 20 }],
				averageRttMs: 4,
			}),
		)
	vi.stubGlobal("fetch", fetcher)
	render(<App />)
	fireEvent.change(screen.getByLabelText("Адрес"), { target: { value: "::1" } })
	fireEvent.click(screen.getByRole("button"))
	expect((await screen.findByRole("alert")).textContent).toBe(
		"Некорректный ответ сервиса",
	)
	fireEvent.click(screen.getByRole("button"))
	expect(await screen.findByRole("cell", { name: "4 мс" })).toBeTruthy()
	expect(fetcher).toHaveBeenCalledTimes(2)
})
