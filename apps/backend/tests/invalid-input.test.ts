import { expect, it, vi } from "vitest"
import { runCli } from "../src/ping/cli.js"
import { createPing } from "../src/ping/index.js"
import { handlePingBody } from "../src/server.js"

it("rejects input before DNS or HTTP", async () => {
	const open = vi.fn(),
		resolve = vi.fn()
	const run = createPing({ now: Date.now, open, resolve })
	for (const args of [
		[],
		["::1", "2e0", "parallel"],
		["::1", "1", "parallel", "x"],
		["bad:host", "1", "sequential"],
	])
		expect((await runCli(args, run)).code).toBe(2)
	for (const body of [
		"{",
		"{}",
		"null",
		'{"target":"::1","count":"1","mode":"parallel"}',
	])
		expect(
			(await handlePingBody(body, run, new AbortController().signal)).code,
		).toBe(400)
	expect(open).not.toHaveBeenCalled()
	expect(resolve).not.toHaveBeenCalled()
})
