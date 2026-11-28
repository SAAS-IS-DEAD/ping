import { createServer } from "node:http"
import { pathToFileURL } from "node:url"
import { pingAddress } from "./ping/index.js"
import type { Result } from "./ping/types.js"

const MAX_BODY_BYTES = 8192

type Outcome = { code: number; result: Result }
function invalid(message: string): Outcome {
	return { code: 400, result: { status: "invalid_input", message } }
}
/** Decode JSON without coercing its values. Each HTTP call owns its cancellation signal. */
export async function handlePingBody(
	body: string,
	run: typeof pingAddress,
	signal: AbortSignal,
): Promise<Outcome> {
	let input: unknown
	try {
		input = JSON.parse(body)
	} catch {
		return invalid("Тело запроса должно быть JSON")
	}
	if (!input || typeof input !== "object" || Array.isArray(input))
		return invalid("Укажите target, count и mode")
	const { target, count, mode } = input as Record<string, unknown>
	try {
		const result = await run(target, count, mode, signal)
		return {
			code:
				result.status === "invalid_input"
					? 400
					: result.status === "internal_error"
						? 500
						: 200,
			result,
		}
	} catch {
		return {
			code: 500,
			result: {
				status: "internal_error",
				message: "Внутренняя ошибка проверки",
			},
		}
	}
}
/** Serve POST /api/ping. The caller controls the listening address and server lifetime. */
export function createPingServer(run = pingAddress) {
	return createServer(async (req, res) => {
		if (req.url?.split("?")[0] !== "/api/ping") {
			res.writeHead(404).end()
			return
		}
		if (req.method !== "POST") {
			res.writeHead(405, { allow: "POST" }).end()
			return
		}
		const signal = new AbortController()
		res.once("close", () => signal.abort())
		const chunks: Buffer[] = []
		let size = 0
		try {
			for await (const part of req) {
				const chunk = Buffer.from(part)
				size += chunk.length
				if (size <= MAX_BODY_BYTES) chunks.push(chunk)
			}
			const { code, result } =
				size > MAX_BODY_BYTES
					? invalid("Слишком большое тело запроса")
					: await handlePingBody(
							Buffer.concat(chunks).toString(),
							run,
							signal.signal,
						)
			if (!res.destroyed)
				res
					.writeHead(code, {
						"content-type": "application/json; charset=utf-8",
						"cache-control": "no-store",
					})
					.end(JSON.stringify(result))
		} catch {
			signal.abort()
			res.destroy()
		}
	})
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
	createPingServer().listen(3000, "0.0.0.0")
