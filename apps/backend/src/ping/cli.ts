import { pathToFileURL } from "node:url"
import { pingAddress } from "./index.js"
import type { Result } from "./types.js"
/** Parse exactly three positional arguments and return the JSON payload and process exit code. */
export async function runCli(
	args: string[],
	run = pingAddress,
): Promise<{ code: number; result: Result }> {
	if (args.length !== 3)
		return {
			code: 2,
			result: {
				status: "invalid_input",
				message: "Формат: cli.js <адрес> <количество> <sequential|parallel>",
			},
		}
	const [target, rawCount, mode] = args
	try {
		const result = await run(
			target,
			/^\d+$/.test(rawCount) ? Number(rawCount) : NaN,
			mode,
		)
		switch (result.status) {
			case "invalid_input":
				return { code: 2, result }
			case "internal_error":
				return { code: 3, result }
			case "dns_error":
				return { code: 1, result }
			case "completed":
				return {
					code: result.iterations.every((row) => row.status === "reply")
						? 0
						: 1,
					result,
				}
		}
	} catch {
		return {
			code: 3,
			result: {
				status: "internal_error",
				message: "Внутренняя ошибка проверки",
			},
		}
	}
}
if (
	process.argv[1] &&
	import.meta.url === pathToFileURL(process.argv[1]).href
) {
	const { code, result } = await runCli(process.argv.slice(2))
	console.log(JSON.stringify(result))
	process.exitCode = code
}
