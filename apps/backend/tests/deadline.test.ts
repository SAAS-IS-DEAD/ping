import { afterEach, expect, it, vi } from "vitest"
import { createPing } from "../src/ping/index.js"
import type { Mode } from "../src/ping/types.js"

afterEach(() => vi.useRealTimers())
it.each(
	(["parallel", "sequential"] as Mode[]).flatMap((mode) =>
		[-1, 0, 1].map((offset) => ({ mode, offset })),
	),
)("$mode deadline offset $offset", async ({ mode, offset }) => {
	// Move the monotonic clock without firing a timer: delivery order must not decide ties.
	let now = 0
	const ping = createPing({
		now: () => now,
		resolve: async () => {
			now = 1000
			return "::1"
		},
		open: () => ({
			probe: async (i) => {
				const sentAt = now
				if (i === 1) now = (mode === "parallel" ? 5000 : 3000) + offset
				return { sentAt, receivedAt: now, replyBytes: 20 }
			},
			close: vi.fn(),
		}),
	})
	const out = await ping("test.local", mode === "parallel" ? 1 : 2, mode)
	if (out.status !== "completed") throw Error(out.status)
	expect(out.iterations[0].status).toBe(offset < 0 ? "reply" : "timeout")
	if (offset >= 0) expect(out.iterations[0]).not.toHaveProperty("rttMs")
	if (mode === "parallel")
		expect(out.averageRttMs).toBe(offset < 0 ? 3999 : null)
})
it("bounds silent DNS and cancels the lookup", async () => {
	vi.useFakeTimers()
	let cancelled = false
	const open = vi.fn()
	const ping = createPing({
		now: Date.now,
		resolve: (_name, signal) =>
			new Promise(() =>
				signal.addEventListener("abort", () => {
					cancelled = true
				}),
			),
		open,
	})
	const out = ping("missing.invalid", 2, "parallel")
	await vi.advanceTimersByTimeAsync(5000)
	expect(await out).toMatchObject({
		status: "dns_error",
		iterations: [],
		averageRttMs: null,
	})
	expect(cancelled).toBe(true)
	expect(open).not.toHaveBeenCalled()
})
it("marks remaining iterations not_sent once time runs out", async () => {
	let now = 0
	const ping = createPing({
		now: () => now,
		resolve: vi.fn(),
		open: () => ({
			probe: async () => {
				now = 5000
				return { sentAt: 0, receivedAt: now, replyBytes: 20 }
			},
			close: vi.fn(),
		}),
	})
	expect(await ping("::1", 2, "sequential")).toMatchObject({
		iterations: [{ status: "timeout" }, { status: "not_sent" }],
	})
})
it("cancelling one series closes only its socket", async () => {
	const a = new AbortController()
	const closeA = vi.fn(),
		closeB = vi.fn()
	const ping = createPing({
		now: Date.now,
		resolve: vi.fn(),
		open: (ip) => ({
			probe: () =>
				ip === "::1"
					? new Promise(() => {})
					: Promise.resolve({ sentAt: 0, receivedAt: 0, replyBytes: 20 }),
			close: ip === "::1" ? closeA : closeB,
		}),
	})
	const first = ping("::1", 1, "sequential", a.signal)
	const second = ping("127.0.0.1", 1, "parallel")
	a.abort()
	await expect(first).rejects.toThrow()
	expect(await second).toMatchObject({ status: "completed" })
	expect(closeA).toHaveBeenCalledOnce()
	expect(closeB).toHaveBeenCalledOnce()
})

it.each(["parallel", "sequential"])(
	"%s distinguishes expiration before and after dispatch",
	async (mode) => {
		for (const dispatched of [false, true]) {
			const ticks = [0, 0, 4999, dispatched ? 4999 : 5000]
			const probe = vi.fn(async () => ({
				sentAt: 4999,
				receivedAt: 5000,
				replyBytes: 20,
			}))
			const ping = createPing({
				now: () => ticks.shift() ?? 5000,
				resolve: vi.fn(),
				open: () => ({ probe, close: vi.fn() }),
			})
			const result = await ping("::1", 1, mode)
			expect(probe).toHaveBeenCalledTimes(dispatched ? 1 : 0)
			if (result.status !== "completed") throw Error(result.status)
			expect(result.iterations[0].status).toBe(
				dispatched ? "timeout" : "not_sent",
			)
			expect(result.iterations[0]).not.toHaveProperty("rttMs")
			expect(result.iterations[0]).not.toHaveProperty("replyBytes")
			expect(result.averageRttMs).toBeNull()
		}
	},
)
