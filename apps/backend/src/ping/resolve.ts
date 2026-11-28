import { Resolver } from "node:dns/promises"
/** Select one IP for the entire series. Cancelling affects only this resolver. */
export async function resolveTarget(
	target: string,
	signal: AbortSignal,
): Promise<string> {
	const resolver = new Resolver()
	const cancel = () => resolver.cancel()
	signal.throwIfAborted()
	signal.addEventListener("abort", cancel, { once: true })
	const first = (addresses: string[]) => {
		if (!addresses.length) throw Error("Пустой ответ DNS")
		return addresses[0]
	}
	try {
		return await Promise.any([
			resolver.resolve4(target).then(first),
			resolver.resolve6(target).then(first),
		])
	} finally {
		signal.removeEventListener("abort", cancel)
		cancel()
	}
}
