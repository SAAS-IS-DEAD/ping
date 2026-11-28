import { spawnSync } from "node:child_process"
import { once } from "node:events"
import { expect, it, vi } from "vitest"
import { runCli } from "../src/ping/cli.js"
import type { Result } from "../src/ping/types.js"
import { createPingServer, handlePingBody } from "../src/server.js"

const success: Result = {
	status: "completed",
	ip: "::1",
	target: "::1",
	count: 1,
	mode: "parallel",
	iterations: [{ index: 1, status: "reply", rttMs: 0, replyBytes: 20 }],
	averageRttMs: 0,
}
it("exposes the same result for HTTP and CLI", async () => {
	const run = vi.fn(async () => success)
	expect(
		await handlePingBody(
			JSON.stringify({ target: "::1", count: 1, mode: "parallel" }),
			run,
			new AbortController().signal,
		),
	).toMatchObject({ code: 200, result: success })
	expect(await runCli(["::1", "1", "parallel"], run)).toEqual({
		code: 0,
		result: success,
	})
})
it.each([
	["timeout", 1, 200],
	["dns_error", 1, 200],
	["internal_error", 3, 500],
] as const)("maps %s to both interfaces", async (type, code, http) => {
	const run = async (): Promise<Result> => {
		if (type === "internal_error") throw Error()
		if (type === "dns_error")
			return {
				target: "missing.invalid",
				count: 1,
				mode: "parallel",
				status: type,
				message: "DNS",
				iterations: [],
				averageRttMs: null,
			}
		return {
			...success,
			iterations: [{ index: 1, status: type, message: "Timeout" }],
			averageRttMs: null,
		} as Result
	}
	expect((await runCli(["::1", "1", "parallel"], run)).code).toBe(code)
	expect(
		(
			await handlePingBody(
				'{"target":"::1","count":1,"mode":"parallel"}',
				run,
				new AbortController().signal,
			)
		).code,
	).toBe(http)
})
it("standalone CLI emits one JSON line and exit 2", () => {
	const child = spawnSync(
		process.execPath,
		["dist/ping/cli.js", "::1", "0", "parallel"],
		{ encoding: "utf8" },
	)
	expect(child.status).toBe(2)
	expect(child.stdout.trim().split("\n")).toHaveLength(1)
	expect(JSON.parse(child.stdout).status).toBe("invalid_input")
})
it.each([
	["POST", "/api/ping", 200, 8192],
	["POST", "/api/ping", 400, 8193],
	["GET", "/api/ping", 405, 0],
	["POST", "/missing", 404, 0],
] as const)(
	"parses HTTP/1.1 %s %s: status %i with %i bytes",
	async (method, path, status, size) => {
		const { Duplex } = await import("node:stream")
		let response = ""
		const wire = new Duplex({
			read() {},
			write(data, _encoding, done) {
				response += data.toString()
				done()
			},
		})
		const closed = once(wire, "finish")
		const run = vi.fn(async () => success)
		const server = createPingServer(run)
		// Feed a real HTTP message into Node's HTTP parser using a duplex stream.
		server.emit("connection", wire)
		const json = JSON.stringify({
			target: "::1",
			count: 1,
			mode: "parallel",
			note: "тест",
		})
		const body = size ? json + " ".repeat(size - Buffer.byteLength(json)) : ""
		wire.push(
			[
				`${method} ${path} HTTP/1.1`,
				"Host: localhost",
				"Connection: close",
				"Content-Type: application/json",
				`Content-Length: ${Buffer.byteLength(body)}`,
				"",
				body,
			].join("\r\n"),
		)
		try {
			await closed
			expect(response.split("\r\n")[0]).toContain(String(status))
			expect(run).toHaveBeenCalledTimes(status === 200 ? 1 : 0)
			if (status === 400) expect(response).toContain('"status":"invalid_input"')
			if (status === 200) {
				expect(response).toContain(JSON.stringify(success))
				expect(response).toContain("no-store")
			}
			if (status === 405)
				expect(response.toLowerCase()).toContain("allow: post")
		} finally {
			wire.destroy()
			server.close()
		}
	},
)
