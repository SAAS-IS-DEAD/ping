/** Parameters shared by the standalone script, REST and browser form. */
export interface PingInput {
	target: string
	count: number
	mode: Mode
}
export type Mode = "sequential" | "parallel"
export type InvalidInput = { status: "invalid_input"; message: string }
export type InputError = InvalidInput & { field: keyof PingInput }
/** Each requested iteration has a terminal outcome, ordered by its one-based index. */
export type Iteration =
	| { index: number; status: "reply"; rttMs: number; replyBytes: number }
	| {
			index: number
			status: "timeout" | "probe_error" | "not_sent"
			message: string
	  }
/** Only complete HTTP responses contribute to the arithmetic mean, in milliseconds. */
export type Result =
	| InvalidInput
	| { status: "internal_error"; message: string }
	| (PingInput &
			(
				| {
						status: "completed"
						ip: string
						iterations: Iteration[]
						averageRttMs: number | null
				  }
				| {
						status: "dns_error"
						message: string
						iterations: []
						averageRttMs: null
				  }
			))
