import { expect, it } from "vitest"
import { validate } from "../src/ping/input.js"

const longest = [
	"a".repeat(63),
	"b".repeat(63),
	"c".repeat(63),
	"d".repeat(61),
].join(".")
it.each([
	"127.0.0.1",
	"::",
	"::1",
	"2001:db8::abcd",
	"::ffff:192.0.2.1",
	" EXAMPLE.org. ",
	"frontend",
	"xn--e1afmkfd.xn--p1ai",
	"https://hr.etolegko-pro.ru",
	"http://[::1]:8080/file?q=1",
	longest,
])("accepts %s", (target) =>
	expect(validate(target, 10, "parallel")).toEqual({
		target: target.trim(),
		count: 10,
		mode: "parallel",
	}),
)
it.each([
	"",
	"  ",
	"127.1",
	"999.1.1.1",
	"ftp://example.org/x",
	"https://user:secret@example.org/",
	"https://",
	"example.org:443",
	"a b",
	"-host",
	"a-.org",
	"a..org",
	":::",
	"1::2::3",
	"[::1]",
	"a".repeat(64),
	`${longest}e`,
])("rejects %s", (target) =>
	expect(validate(target, 1, "sequential")).toMatchObject({
		status: "invalid_input",
		field: "target",
	}),
)
it.each([0, 11, 1.5, "2", null])("rejects count %s", (count) =>
	expect(validate("::1", count, "parallel")).toMatchObject({ field: "count" }),
)
it("rejects unknown mode", () =>
	expect(validate("::1", 1, "fast")).toMatchObject({ field: "mode" }))
