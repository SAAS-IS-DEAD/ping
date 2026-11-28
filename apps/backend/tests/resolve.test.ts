import { Resolver } from "node:dns/promises"
import { afterEach, expect, it, vi } from "vitest"
import { resolveTarget } from "../src/ping/resolve.js"

afterEach(() => vi.restoreAllMocks())
it("falls back to AAAA when A fails", async () => {
	vi.spyOn(Resolver.prototype, "resolve4").mockRejectedValue(Error("no A"))
	vi.spyOn(Resolver.prototype, "resolve6").mockResolvedValue(["::1"])
	const cancel = vi.spyOn(Resolver.prototype, "cancel")
	expect(await resolveTarget("frontend", new AbortController().signal)).toBe(
		"::1",
	)
	expect(cancel).toHaveBeenCalledOnce()
})
it("rejects an empty answer and failed alternate lookup", async () => {
	vi.spyOn(Resolver.prototype, "resolve4").mockResolvedValue([])
	vi.spyOn(Resolver.prototype, "resolve6").mockRejectedValue(Error("no AAAA"))
	await expect(
		resolveTarget("missing.invalid", new AbortController().signal),
	).rejects.toThrow()
})
