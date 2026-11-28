import http from "node:http"
import { isIPv6 } from "node:net"

interface HttpTiming {
	sentAt: number
	receivedAt: number
	/** Body bytes delivered by the HTTP parser, excluding headers and transfer framing. */
	replyBytes: number
}
export interface Transport {
	probe(index: number, signal: AbortSignal): Promise<HttpTiming>
	close(): void
}

/** Send GET / to the series IP, preserving the original HTTP host. Any complete
 * HTTP response counts as a reply. Redirects are measured without following them. */
export function openTransport(ip: string, target: string): Transport {
	const agent = new http.Agent({ keepAlive: false })
	const host = isIPv6(target) ? `[${target}]` : target
	return {
		async probe(_index, signal) {
			signal.throwIfAborted()
			const sentAt = performance.now()
			const response = await new Promise<http.IncomingMessage>(
				(resolve, reject) => {
					http
						.get(
							{
								hostname: ip,
								port: 80,
								path: "/",
								headers: { host },
								agent,
								signal,
							},
							resolve,
						)
						.once("error", reject)
				},
			)
			let replyBytes = 0
			for await (const chunk of response) replyBytes += chunk.length
			return { sentAt, receivedAt: performance.now(), replyBytes }
		},
		close: () => agent.destroy(),
	}
}
