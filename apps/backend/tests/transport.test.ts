import { EventEmitter } from "node:events"
import http from "node:http"
import { Readable } from "node:stream"
import { afterEach, expect, it, vi } from "vitest"
import { openTransport } from "../src/ping/transport.js"

afterEach(() => vi.restoreAllMocks())
it.each([
	{ status: 404, chunks: [Buffer.from("привет"), Buffer.from("!")], size: 13 },
	{ status: 302, chunks: [], size: 0 },
])(
	"counts body bytes of a complete $status response",
	async ({ status, chunks, size }) => {
		// Deliver parsed HTTP response chunks without depending on a network listener.
		const get = vi
			.spyOn(http, "get")
			.mockImplementation((_options, callback: unknown) => {
				const response = Object.assign(Readable.from(chunks), {
					statusCode: status,
					headers: { location: "/next" },
				})
				if (typeof callback !== "function")
					throw Error("missing response handler")
				queueMicrotask(() => callback(response as http.IncomingMessage))
				return new EventEmitter() as http.ClientRequest
			})
		const transport = openTransport("127.0.0.1", "example.org")
		try {
			const signal = new AbortController().signal
			const result = await transport.probe(1, signal)
			expect(result.replyBytes).toBe(size)
			expect(result.receivedAt).toBeGreaterThanOrEqual(result.sentAt)
			expect(get).toHaveBeenCalledOnce()
			expect(get.mock.calls[0][0]).toMatchObject({
				hostname: "127.0.0.1",
				port: 80,
				headers: { host: "example.org" },
				signal,
			})
		} finally {
			transport.close()
		}
	},
)
