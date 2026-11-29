import { isIP, isIPv6 } from "node:net"
import { validate } from "./input.js"
import { resolveTarget } from "./resolve.js"
import { openTransport, type Transport } from "./transport.js"
import type { Iteration, Result } from "./types.js"

interface Dependencies {
	now: () => number
	resolve: typeof resolveTarget
	open: (ip: string, target: URL) => Transport
}
class Deadline extends Error {}
/** Compare the receipt time as well as setting a timer: callbacks may run after their due time. */
function until<T>(
	deadline: number,
	now: () => number,
	parent: AbortSignal,
	work: (signal: AbortSignal) => Promise<T>,
	receivedAt: (value: T) => number = now,
): Promise<T> {
	return new Promise((resolve, reject) => {
		parent.throwIfAborted()
		const controller = new AbortController()
		let settled = false
		let timer: ReturnType<typeof setTimeout>
		function cleanup() {
			settled = true
			clearTimeout(timer)
			parent.removeEventListener("abort", cancel)
			controller.abort()
		}
		function fail(error: unknown) {
			if (settled) return
			cleanup()
			reject(error)
		}
		function cancel() {
			fail(parent.reason)
		}
		function expire() {
			const left = deadline - now()
			if (left <= 0) fail(new Deadline())
			else timer = setTimeout(expire, Math.ceil(left))
		}
		parent.addEventListener("abort", cancel, { once: true })
		expire()
		if (settled) return
		try {
			work(controller.signal).then(
				(value) => {
					if (settled) return
					if (receivedAt(value) >= deadline) {
						fail(new Deadline())
						return
					}
					cleanup()
					resolve(value)
				},
				(err) => fail(now() >= deadline ? new Deadline() : err),
			)
		} catch (err) {
			fail(err)
		}
	})
}
/** Build an isolated series runner; clock, DNS and socket can be controlled in tests. */
export function createPing({ now, resolve, open }: Dependencies) {
	return async function pingAddress(
		target: unknown,
		count: unknown,
		mode: unknown,
		signal = new AbortController().signal,
	): Promise<Result> {
		const deadline = now() + 5000
		const input = validate(target, count, mode)
		if ("status" in input)
			return { status: input.status, message: input.message }
		signal.throwIfAborted()
		const targetUrl = /^https?:\/\//i.test(input.target)
			? new URL(input.target)
			: new URL(
					`http://${isIPv6(input.target) ? `[${input.target}]` : input.target}/`,
				)
		const hostname = targetUrl.hostname.replace(/^\[|\]$/g, "")
		let ip = hostname
		if (!isIP(ip)) {
			try {
				ip = await until(deadline, now, signal, (s) => resolve(hostname, s))
			} catch {
				signal.throwIfAborted()
				return {
					...input,
					status: "dns_error",
					message: "Не удалось определить адрес",
					iterations: [],
					averageRttMs: null,
				}
			}
		}
		let socket: Transport | undefined
		let openError: unknown
		if (now() < deadline) {
			try {
				socket = open(ip, targetUrl)
			} catch (err) {
				openError = err
			}
		}
		async function attempt(index: number): Promise<Iteration> {
			signal.throwIfAborted()
			const start = now()
			if (start >= deadline)
				return { index, status: "not_sent", message: "Не отправлено" }
			const limit =
				inputMode === "parallel"
					? deadline
					: start + (deadline - start) / (total - index + 1)
			let dispatched = false
			try {
				const transport = socket
				if (!transport) throw openError
				const timing = await until(
					limit,
					now,
					signal,
					(s) => {
						dispatched = true
						return transport.probe(index, s)
					},
					(reply) => reply.receivedAt,
				)
				return {
					index,
					status: "reply",
					rttMs: timing.receivedAt - timing.sentAt,
					replyBytes: timing.replyBytes,
				}
			} catch (err) {
				signal.throwIfAborted()
				if (err instanceof Deadline && !dispatched)
					return { index, status: "not_sent", message: "Не отправлено" }
				if (err instanceof Deadline)
					return { index, status: "timeout", message: "Время ожидания истекло" }
				return {
					index,
					status: "probe_error",
					message: err instanceof Error ? err.message : "Ошибка отправки",
				}
			}
		}
		const { mode: inputMode, count: total } = input
		const indices = Array.from({ length: total }, (_, i) => i + 1)
		const iterations: Iteration[] = []
		try {
			if (inputMode === "parallel")
				iterations.push(...(await Promise.all(indices.map(attempt))))
			else for (const index of indices) iterations.push(await attempt(index))
		} finally {
			socket?.close()
		}
		const replies = iterations.filter((row) => row.status === "reply")
		return {
			...input,
			ip,
			status: "completed",
			iterations,
			averageRttMs: replies.length
				? replies.reduce((sum, row) => sum + row.rttMs, 0) / replies.length
				: null,
		}
	}
}
/**
 * Check one IPv4 address, IPv6 address DNS name or HTTP(S) URL from this host.
 * @param target Address to resolve and probe.
 * @param count Integer from 1 through 10.
 * @param mode Send after each terminal outcome (sequential) or start all probes (parallel).
 * @returns Ordered outcomes and mean successful RTT, or a validation/DNS error.
 * The five-second budget belongs to the module and includes DNS. Aborting rejects the call
 * and releases resources belonging to this series.
 */
export const pingAddress = createPing({
	now: () => performance.now(),
	resolve: resolveTarget,
	open: openTransport,
})
