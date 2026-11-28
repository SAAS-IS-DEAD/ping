import { afterEach, expect, it, vi } from "vitest"
import { createPing } from "../src/ping/index.js"
import type { Mode } from "../src/ping/types.js"

afterEach(() => vi.useRealTimers())
it.each(
	["127.0.0.1", "::1", "example.org"].flatMap((target) =>
		(["parallel", "sequential"] as Mode[]).map((mode) => ({ target, mode })),
	),
)("$target $mode", async ({ target, mode }) => {
	vi.useFakeTimers()
	const finish = new Map<number, () => void>()
	const open = vi.fn(() => ({
		probe: async (i: number) => {
			const sentAt = Date.now()
			await new Promise<void>((r) => finish.set(i, r))
			return { sentAt, receivedAt: Date.now(), replyBytes: 20 + i }
		},
		close: vi.fn(),
	}))
	const resolve = vi.fn(async () => "127.0.0.1")
	const ping = createPing({ open, resolve, now: () => Date.now() })
	const result = ping(target, 3, mode)
	await vi.advanceTimersByTimeAsync(0)
	expect(finish.size).toBe(mode === "parallel" ? 3 : 1)
	for (const i of mode === "parallel" ? [3, 2, 1] : [1, 2, 3]) {
		await vi.advanceTimersByTimeAsync(mode === "parallel" ? 10 : i * 10)
		finish.get(i)?.()
		await vi.advanceTimersByTimeAsync(0)
	}
	expect(resolve).toHaveBeenCalledTimes(target === "example.org" ? 1 : 0)
	expect(open).toHaveBeenCalledTimes(1)
	expect(await result).toMatchObject({
		averageRttMs: 20,
		iterations: (mode === "parallel" ? [30, 20, 10] : [10, 20, 30]).map(
			(rttMs, i) => ({
				index: i + 1,
				status: "reply",
				rttMs,
				replyBytes: 21 + i,
			}),
		),
	})
})
it.each([0, 0.125])("preserves a single RTT %s", async (delay) => {
	let t = 0
	const ping = createPing({
		now: () => t,
		resolve: vi.fn(),
		open: () => ({
			probe: async () => {
				const sentAt = t
				t += delay
				return { sentAt, receivedAt: t, replyBytes: 20 }
			},
			close: vi.fn(),
		}),
	})
	expect(await ping("::1", 1, "parallel")).toMatchObject({
		averageRttMs: delay,
	})
})
