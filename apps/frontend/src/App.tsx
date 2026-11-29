import { type FormEvent, useRef, useState } from "react"
import { Button } from "./components/ui/button"
import { Input } from "./components/ui/input"
import { validate } from "./ping/input"
import type { InputError, Mode, Result } from "./ping/types"

import { readResult } from "./read-result"

const milliseconds = new Intl.NumberFormat("ru-RU", {
	maximumFractionDigits: 3,
})
function duration(value: number) {
	return `${milliseconds.format(value)} мс`
}
function Results({ result }: { result: Result }) {
	if (result.status !== "completed")
		return (
			<p role="alert" className="notice">
				{result.message}
			</p>
		)
	return (
		<section className="results">
			<header>
				<h2>Результат</h2>
				<p>
					{result.target}
					{result.target !== result.ip && <> · {result.ip}</>}
				</p>
			</header>
			<table>
				<thead>
					<tr>
						<th>Попытка</th>
						<th>Исход</th>
						<th>Время</th>
						<th>Размер ответа</th>
					</tr>
				</thead>
				<tbody>
					{result.iterations.map((row) => (
						<tr key={row.index}>
							<td>{row.index}</td>
							<td>{row.status === "reply" ? "Получен ответ" : row.message}</td>
							<td>{row.status === "reply" ? duration(row.rttMs) : "—"}</td>
							<td>{row.status === "reply" ? `${row.replyBytes} Б` : "—"}</td>
						</tr>
					))}
				</tbody>
			</table>
			<footer>
				<span>Среднее время</span>
				<strong>
					{result.averageRttMs === null
						? "Нет ответов"
						: duration(result.averageRttMs)}
				</strong>
			</footer>
		</section>
	)
}
/** Submit one series per form action and announce its final result. */
export function App() {
	const [target, setTarget] = useState("")
	const [count, setCount] = useState("1")
	const [mode, setMode] = useState<Mode>("sequential")
	const [error, setError] = useState<InputError | null>(null)
	const [result, setResult] = useState<Result | null>(null)
	const [busy, setBusy] = useState(false)
	const pending = useRef(false)
	async function submit(event: FormEvent) {
		event.preventDefault()
		if (pending.current) return
		setResult(null)
		const input = validate(target, Number(count), mode)
		if ("status" in input) {
			setError(input)
			return
		}
		setError(null)
		pending.current = true
		setBusy(true)
		try {
			const response = await fetch("./api/ping", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify(input),
			})
			setResult(await readResult(response))
		} catch {
			setResult({ status: "internal_error", message: "Нет связи с сервисом" })
		} finally {
			pending.current = false
			setBusy(false)
		}
	}
	function hint(field: InputError["field"]) {
		return error?.field === field ? (
			<span id="field-error" role="alert" className="error">
				{error.message}
			</span>
		) : null
	}
	return (
		<main>
			<div className="heading">
				<span className="signal" aria-hidden="true">
					⌁
				</span>
				<h1>HTTP-пинг адреса</h1>
			</div>
			<form aria-label="Проверка адреса" onSubmit={submit} noValidate>
				<div className="field">
					<label htmlFor="target">Адрес</label>
					<Input
						id="target"
						placeholder="IP-адрес, домен или https://…"
						autoComplete="off"
						spellCheck={false}
						value={target}
						onChange={(e) => setTarget(e.target.value)}
						aria-invalid={error?.field === "target"}
						aria-describedby={
							error?.field === "target" ? "field-error" : undefined
						}
					/>
					{hint("target")}
				</div>
				<div className="options">
					<div className="field">
						<label htmlFor="count">Количество</label>
						<Input
							id="count"
							type="number"
							min="1"
							max="10"
							step="1"
							value={count}
							onChange={(e) => setCount(e.target.value)}
							aria-invalid={error?.field === "count"}
							aria-describedby={
								error?.field === "count" ? "field-error" : undefined
							}
						/>
						{hint("count")}
					</div>
					<div className="field">
						<label htmlFor="mode">Режим</label>
						<select
							id="mode"
							value={mode}
							onChange={(e) => setMode(e.target.value as Mode)}
						>
							<option value="sequential">Последовательно</option>
							<option value="parallel">Параллельно</option>
						</select>
						{hint("mode")}
					</div>
				</div>
				<Button type="submit" disabled={busy}>
					{busy ? "Проверяем…" : "Проверить"}
				</Button>
			</form>
			<div aria-live="polite" aria-busy={busy}>
				{result && <Results result={result} />}
			</div>
		</main>
	)
}
