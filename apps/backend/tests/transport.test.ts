import { EventEmitter } from "node:events"
import http from "node:http"
import https from "node:https"
import { Readable } from "node:stream"
import { afterEach, expect, it, vi } from "vitest"
import { openTransport } from "../src/ping/transport.js"

afterEach(() => vi.restoreAllMocks())
it.each([
	{
		url: "http://example.org/",
		status: 404,
		chunks: [Buffer.from("привет"), Buffer.from("!")],
		size: 13,
	},
	{
		url: "https://example.org:8443/file?q=1#fragment",
		status: 302,
		chunks: [],
		size: 0,
	},
])(
	"counts body bytes of a complete $status response",
	async ({ url, status, chunks, size }) => {
		// Deliver parsed HTTP response chunks without depending on a network listener.
		const get = vi
			.spyOn(url.startsWith("https:") ? https : http, "get")
			.mockImplementation((_options: unknown, callback: unknown) => {
				const response = Object.assign(Readable.from(chunks), {
					statusCode: status,
					headers: { location: "/next" },
				})
				if (typeof callback !== "function")
					throw Error("missing response handler")
				queueMicrotask(() => callback(response as http.IncomingMessage))
				return new EventEmitter() as http.ClientRequest
			})
		const transport = openTransport("127.0.0.1", new URL(url))
		try {
			const signal = new AbortController().signal
			const result = await transport.probe(1, signal)
			expect(result.replyBytes).toBe(size)
			expect(result.receivedAt).toBeGreaterThanOrEqual(result.sentAt)
			expect(get).toHaveBeenCalledOnce()
			expect(get.mock.calls[0][0]).toMatchObject({
				hostname: "127.0.0.1",
				port: status === 302 ? 8443 : 80,
				path: status === 302 ? "/file?q=1" : "/",
				...(status === 302 ? { servername: "example.org" } : {}),
				headers: { host: new URL(url).host },
				signal,
			})
		} finally {
			transport.close()
		}
	},
)
