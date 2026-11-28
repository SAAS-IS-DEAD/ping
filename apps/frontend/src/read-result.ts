import { validate } from "./ping/input"
import type { Result } from "./ping/types"

function record(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value)
}
function duration(value: unknown): boolean {
	return typeof value === "number" && Number.isFinite(value) && value >= 0
}
function isResult(value: unknown): value is Result {
	if (!record(value)) return false
	if (value.status === "invalid_input" || value.status === "internal_error")
		return typeof value.message === "string"
	if ("status" in validate(value.target, value.count, value.mode)) return false
	const rows = value.iterations
	if (!Array.isArray(rows)) return false
	if (value.status === "dns_error")
		return (
			typeof value.message === "string" &&
			rows.length === 0 &&
			value.averageRttMs === null
		)
	if (
		value.status !== "completed" ||
		typeof value.ip !== "string" ||
		rows.length !== value.count
	)
		return false
	let hasReply = false
	for (const [i, row] of rows.entries()) {
		if (!record(row) || row.index !== i + 1) return false
		if (row.status === "reply") {
			if (
				!duration(row.rttMs) ||
				typeof row.replyBytes !== "number" ||
				!Number.isSafeInteger(row.replyBytes) ||
				row.replyBytes < 0
			)
				return false
			hasReply = true
		} else if (
			(row.status !== "timeout" &&
				row.status !== "not_sent" &&
				row.status !== "probe_error") ||
			typeof row.message !== "string"
		)
			return false
	}
	return hasReply ? duration(value.averageRttMs) : value.averageRttMs === null
}

/** Decode the HTTP response before passing untrusted fields to the results view. */
export async function readResult(response: Response): Promise<Result> {
	const invalid = {
		status: "internal_error",
		message: "Некорректный ответ сервиса",
	} as const
	if (
		response.headers
			.get("content-type")
			?.split(";")[0]
			?.trim()
			.toLowerCase() !== "application/json"
	)
		return invalid
	const value: unknown = await response.json().catch(() => null)
	return isResult(value) ? value : invalid
}
