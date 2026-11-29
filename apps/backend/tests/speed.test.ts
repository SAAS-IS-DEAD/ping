import { afterEach, expect, it, vi } from "vitest"
import { measureDownload } from "../src/speed.js"

const url = "https://example.org:8443/files/photo.jpg?size=large"
afterEach(() => {
	vi.restoreAllMocks()
	vi.unstubAllGlobals()
	vi.unstubAllEnvs()
})

it("reads each body to the end before the next GET and aggregates actual bytes and time", async () => {
	let completed = 0
	let now = 0
	vi.spyOn(performance, "now").mockImplementation(() => now)
	vi.stubEnv("DOWNLOAD_TIMEOUT_MS", undefined)
	const timeout = vi.spyOn(AbortSignal, "timeout")
	const fetcher = vi.fn(async (target: URL) => {
		expect(target.href).toBe(url)
		expect(completed).toBe(fetcher.mock.calls.length - 1)
		now += 250
		let sent = false
		return new Response(
			new ReadableStream({
				async pull(controller) {
					await Promise.resolve()
					if (!sent) {
						sent = true
						controller.enqueue(new Uint8Array(400_000))
					} else {
						controller.enqueue(new Uint8Array(600_000))
						now += 750
						completed++
						controller.close()
					}
				},
			}),
		)
	})
	vi.stubGlobal("fetch", fetcher)
	expect(await measureDownload(url)).toEqual({
		averageMs: 1000,
		totalBytes: 10_000_000,
		megabitsPerSecond: 8,
	})
	expect(completed).toBe(10)
	expect(timeout.mock.calls).toEqual(Array.from({ length: 10 }, () => [30_000]))
})

it("applies the configured timeout through the end of the body", async () => {
	vi.stubEnv("DOWNLOAD_TIMEOUT_MS", "25")
	const controller = new AbortController()
	const timeout = vi
		.spyOn(AbortSignal, "timeout")
		.mockReturnValue(controller.signal)
	vi.stubGlobal(
		"fetch",
		vi.fn(
			async (_url, options: RequestInit) =>
				new Response(
					new ReadableStream({
						pull(stream) {
							options.signal?.addEventListener(
								"abort",
								() => stream.error(options.signal?.reason),
								{ once: true },
							)
							controller.abort(new DOMException("deadline", "TimeoutError"))
						},
					}),
				),
		),
	)
	await expect(measureDownload(url)).rejects.toThrow(/25 мс/)
	expect(timeout).toHaveBeenCalledWith(25)
})

it.each(["0", "-1", "NaN", "1.5", "2147483648"])(
	"rejects invalid timeout %s before sending",
	async (value) => {
		vi.stubEnv("DOWNLOAD_TIMEOUT_MS", value)
		const fetcher = vi.fn()
		vi.stubGlobal("fetch", fetcher)
		await expect(measureDownload(url)).rejects.toThrow(/DOWNLOAD_TIMEOUT_MS/)
		expect(fetcher).not.toHaveBeenCalled()
	},
)
it.each(["ftp://example.org/file", "not a url"])(
	"rejects unsupported URL %s",
	async (target) => {
		await expect(measureDownload(target)).rejects.toThrow(/HTTP/i)
	},
)
it("reports unsuccessful HTTP status", async () => {
	vi.stubGlobal(
		"fetch",
		vi.fn(async () => new Response("Not found", { status: 404 })),
	)
	await expect(measureDownload(url)).rejects.toThrow(/404/)
})
