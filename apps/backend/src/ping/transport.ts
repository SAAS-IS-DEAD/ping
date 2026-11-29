import http from "node:http"
import https from "node:https"
import { isIP } from "node:net"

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

/** Send GET to the series IP, preserving the original HTTP host. Any complete
 * HTTP response counts as a reply. Redirects are measured without following them. */
export function openTransport(ip: string, url: URL): Transport {
	const secure = url.protocol === "https:"
	const client = secure ? https : http
	const agent = new client.Agent({ keepAlive: false })
	const hostname = url.hostname.replace(/^\[|\]$/g, "")
	return {
		async probe(_index, signal) {
			signal.throwIfAborted()
			const sentAt = performance.now()
			const response = await new Promise<http.IncomingMessage>(
				(resolve, reject) => {
					client
						.get(
							{
								hostname: ip,
								port: Number(url.port || (secure ? 443 : 80)),
								path: url.pathname + url.search,
								headers: { host: url.host },
								...(secure && !isIP(hostname) ? { servername: hostname } : {}),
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
