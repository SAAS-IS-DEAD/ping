import type { InputError, PingInput } from "./types.js"

function validTarget(value: string): boolean {
	if (!/^https?:\/\//i.test(value)) return validHost(value)
	if (/^[a-z]+:\/\/[/\\]|[\s\\]/i.test(value)) return false
	try {
		const url = new URL(value)
		return (
			!url.username &&
			!url.password &&
			validHost(url.hostname.replace(/^\[|\]$/g, ""))
		)
	} catch {
		return false
	}
}

function validHost(value: string): boolean {
	if (value.includes(":")) {
		if (!/^[a-f\d:.]+$/i.test(value)) return false
		try {
			return new URL(`http://[${value}]/`).hostname.length > 0
		} catch {
			return false
		}
	}
	if (/^[\d.]+$/.test(value)) {
		const parts = value.split(".")
		return (
			parts.length === 4 &&
			parts.every((x) => /^(0|[1-9]\d{0,2})$/.test(x) && Number(x) < 256)
		)
	}
	const name = value.endsWith(".") ? value.slice(0, -1) : value
	return (
		name.length <= 253 &&
		name.split(".").every((x) => /^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i.test(x))
	)
}
/** Normalize a target and validate all three arguments before any network activity. */
export function validate(
	target: unknown,
	count: unknown,
	mode: unknown,
): PingInput | InputError {
	if (typeof target !== "string" || !validTarget(target.trim()))
		return {
			status: "invalid_input",
			field: "target",
			message: "Введите IP-адрес, домен или URL, например https://example.org.",
		}
	if (
		typeof count !== "number" ||
		!Number.isInteger(count) ||
		count < 1 ||
		count > 10
	)
		return {
			status: "invalid_input",
			field: "count",
			message: "Количество запросов — целое число от 1 до 10.",
		}
	if (mode !== "parallel" && mode !== "sequential")
		return {
			status: "invalid_input",
			field: "mode",
			message: "Выберите режим sequential или parallel.",
		}
	return { target: target.trim(), count, mode }
}
