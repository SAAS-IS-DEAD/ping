import { pathToFileURL } from "node:url"

const downloads = 10

/** Download an HTTP(S) resource ten times in sequence and measure its body throughput.
 * DOWNLOAD_TIMEOUT_MS limits each complete download. A failed download aborts the measurement.
 */
export async function measureDownload(address: string) {
	const url = URL.parse(address)
	if (!url || (url.protocol !== "http:" && url.protocol !== "https:"))
		throw new Error("Укажите полный HTTP(S)-URL ресурса.")
	const timeoutMs = Number(process.env.DOWNLOAD_TIMEOUT_MS ?? 30_000)
	if (
		!Number.isInteger(timeoutMs) ||
		timeoutMs < 1 ||
		timeoutMs > 2_147_483_647
	)
		throw new Error(
			"DOWNLOAD_TIMEOUT_MS должен быть целым числом от 1 до 2147483647 мс.",
		)

	let totalBytes = 0
	let totalMs = 0
	for (let attempt = 1; attempt <= downloads; attempt++) {
		const signal = AbortSignal.timeout(timeoutMs)
		const start = performance.now()
		try {
			const response = await fetch(url, {
				headers: { "Accept-Encoding": "identity" },
				signal,
			})
			if (!response.ok) {
				await response.body?.cancel()
				throw new Error(`HTTP ${response.status}`)
			}
			if (response.body) {
				for await (const chunk of response.body) totalBytes += chunk.byteLength
			}
			totalMs += performance.now() - start
		} catch (error) {
			const reason = signal.aborted
				? `истёк тайм-аут ${timeoutMs} мс`
				: error instanceof Error
					? error.message
					: String(error)
			throw new Error(`Загрузка ${attempt}/${downloads}: ${reason}`, {
				cause: error,
			})
		}
	}
	return {
		averageMs: totalMs / downloads,
		totalBytes,
		megabitsPerSecond: (totalBytes * 8) / (totalMs * 1000),
	}
}

if (
	process.argv[1] &&
	import.meta.url === pathToFileURL(process.argv[1]).href
) {
	try {
		if (process.argv.length !== 3)
			throw new Error("Запуск: node apps/backend/src/speed.ts <URL>")
		const result = await measureDownload(process.argv[2])
		console.log(`Среднее время запроса: ${result.averageMs.toFixed(2)} мс`)
		console.log(`Скачано: ${result.totalBytes} байт`)
		console.log(
			`Скорость скачивания: ${result.megabitsPerSecond.toFixed(2)} Мбит/с`,
		)
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error))
		process.exitCode = 1
	}
}
