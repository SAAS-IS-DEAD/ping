import { expect, it, vi } from "vitest"
import { createPing } from "../src/ping/index.js"

it("continues after network error and timeout, averages only the reply", async () => {
	vi.useFakeTimers()
	try {
		const ids: number[] = []
		const ping = createPing({
			now: Date.now,
			resolve: vi.fn(),
			open: () => ({
				probe: async (i) => {
					const sentAt = Date.now()
					ids.push(i)
					if (i === 1) throw Error("Нет маршрута")
					if (i === 2) await new Promise(() => {})
					else await new Promise((r) => setTimeout(r, 10))
					return { sentAt, receivedAt: Date.now(), replyBytes: 20 }
				},
				close: vi.fn(),
			}),
		})
		const result = ping("::1", 3, "sequential")
		await vi.advanceTimersByTimeAsync(4999)
		expect(await result).toMatchObject({
			iterations: [
				{ status: "probe_error" },
				{ status: "timeout" },
				{ status: "reply", rttMs: 10 },
			],
			averageRttMs: 10,
		})
		expect(ids).toEqual([1, 2, 3])
	} finally {
		vi.useRealTimers()
	}
})
it("reports socket setup failure for all rows", async () => {
	const ping = createPing({
		now: Date.now,
		open: () => {
			throw Error("permission denied")
		},
		resolve: vi.fn(),
	})
	expect(await ping("::1", 2, "parallel")).toMatchObject({
		iterations: [{ status: "probe_error" }, { status: "probe_error" }],
		averageRttMs: null,
	})
})
