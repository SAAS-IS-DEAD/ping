import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"
/** Resolve component and caller-supplied Tailwind utilities in precedence order. */
export function cn(...classes: ClassValue[]) {
	return twMerge(clsx(classes))
}
