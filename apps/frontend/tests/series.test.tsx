import {
	cleanup,
	fireEvent,
	render,
	screen,
	within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { App } from "../src/App"

afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
})
it.each(["sequential", "parallel"])(
	"submits one %s series, reports ordered RTTs",
	async (mode) => {
		let done: (res: Response) => void = () => {}
		const fetcher = vi.fn(
			() =>
				new Promise<Response>((r) => {
					done = r
				}),
		)
		vi.stubGlobal("fetch", fetcher)
		render(<App />)
		expect(
			(screen.getByLabelText("Количество") as HTMLInputElement).value,
		).toBe("1")
		expect((screen.getByLabelText("Режим") as HTMLSelectElement).value).toBe(
			"sequential",
		)
		fireEvent.change(screen.getByLabelText("Адрес"), {
			target: { value: "frontend" },
		})
		fireEvent.change(screen.getByLabelText("Количество"), {
			target: { value: "3" },
		})
		fireEvent.change(screen.getByLabelText("Режим"), {
			target: { value: mode },
		})
		const button = screen.getByRole("button", { name: "Проверить" })
		screen.getByLabelText("Адрес").focus()
		await userEvent.setup().keyboard("{Enter}")
		expect((button as HTMLButtonElement).disabled).toBe(true)
		fireEvent.submit(screen.getByRole("form"))
		expect(fetcher).toHaveBeenCalledTimes(1)
		expect(fetcher).toHaveBeenCalledWith(
			"./api/ping",
			expect.objectContaining({
				body: JSON.stringify({ target: "frontend", count: 3, mode }),
			}),
		)
		done(
			Response.json({
				status: "completed",
				ip: "::1",
				target: "frontend",
				count: 3,
				mode,
				iterations: [
					{ index: 1, status: "reply", rttMs: 10, replyBytes: 20 },
					{ index: 2, status: "timeout", message: "Время ожидания истекло" },
					{ index: 3, status: "reply", rttMs: 30, replyBytes: 32 },
				],
				averageRttMs: 20,
			}),
		)
		const table = await screen.findByRole("table")
		expect(within(table).getAllByRole("row")).toHaveLength(4)
		expect(screen.getByText("frontend · ::1")).toBeTruthy()
		expect(
			within(table)
				.getAllByRole("row")
				.slice(1)
				.map((row) =>
					within(row)
						.getAllByRole("cell")
						.map((cell) => cell.textContent),
				),
		).toEqual([
			["1", "Получен ответ", "10 мс", "20 Б"],
			["2", "Время ожидания истекло", "—", "—"],
			["3", "Получен ответ", "30 мс", "32 Б"],
		])
		expect(screen.getByText("Среднее время").parentElement?.textContent).toBe(
			"Среднее время20 мс",
		)
	},
)
