import { ORPCError, ValidationError } from "@orpc/server";
import { describe, expect, it } from "vitest";
import { handleBoundaryError } from "./errorParser";

const parse = (error: unknown) => handleBoundaryError(error, "test");

describe("handleBoundaryError", () => {
	it("keeps a refusal oRPC raised with its own status, rather than calling it a server fault", () => {
		const csrf = new ORPCError("CSRF_TOKEN_MISMATCH", {
			status: 403,
			message: "Invalid CSRF token",
		});
		expect(parse(csrf).status).toBe(403);
	});

	it("maps the codes it knows, and leaves an unknown code without a refusal status at 500", () => {
		expect(parse(new ORPCError("CONFLICT", { message: "short" })).status).toBe(409);
		expect(parse(new ORPCError("SOMETHING_ODD", { status: 500 })).status).toBe(500);
	});

	it("names the first field that failed input validation", () => {
		// The shape oRPC's ValidationError has on the input pipeline.
		const invalid = Object.assign(new Error("Input validation failed"), {
			name: "ValidationError",
			issues: [{ path: ["timezone"], message: "Use an IANA time zone" }],
		});
		const result = parse(invalid);
		expect(result.status).toBe(400);
		expect(result.message).toBe("timezone: Use an IANA time zone");
	});

	it("carries the message of an uncaught error outside production (tests run with NODE_ENV=test)", () => {
		expect(parse(new Error("Invalid time zone specified: UZT")).message).toBe(
			"An unexpected error occurred: Invalid time zone specified: UZT",
		);
	});

	it("never echoes the text of a Postgres error", () => {
		const pgError = Object.assign(
			new Error('invalid input syntax for type integer: "secret-value"'),
			{ code: "22P02" },
		);
		const result = parse(pgError);
		expect(result.status).toBe(500);
		expect(result.message).toBe("An unexpected error occurred");
	});

	it("reads oRPC's own input error as a 400, though it carries no name", () => {
		// What oRPC 1.16 throws for malformed input: a BAD_REQUEST wrapping a ValidationError.
		const thrown = new ORPCError("BAD_REQUEST", {
			message: "Input validation failed",
			data: { issues: [] },
			cause: new ValidationError({
				message: "Input validation failed",
				issues: [{ path: ["scope", "kind"], message: "Invalid input" }],
				data: {},
			}),
		});
		const result = parse(thrown);
		expect(result.status).toBe(400);
		expect(result.data).toMatchObject({
			domainCode: "VALIDATION_ERROR",
			fieldErrors: { "scope.kind": ["Invalid input"] },
		});
	});

	it("keeps a handler's refusal code and what it said with it", () => {
		const reauth = parse(
			new ORPCError("REAUTH_REQUIRED", { status: 403, data: { providers: ["google"] } }),
		);
		expect(reauth.code).toBe("REAUTH_REQUIRED");
		expect(reauth.status).toBe(403);
		expect(reauth.data).toMatchObject({ providers: ["google"], domainCode: "REAUTH_REQUIRED" });

		const blocked = parse(
			new ORPCError("LEAVE_TEAMS_FIRST", { status: 409, data: { blockers: [{ teamId: "t1" }] } }),
		);
		expect(blocked.code).toBe("LEAVE_TEAMS_FIRST");
		expect(blocked.data).toMatchObject({ blockers: [{ teamId: "t1" }] });
	});

	it("keeps a deliberate NOT_FOUND's own words", () => {
		const result = parse(new ORPCError("NOT_FOUND", { message: "Team not found" }));
		expect(result.status).toBe(404);
		expect(result.message).toBe("Team not found");
	});

	it("keeps a missing column or table a server fault, not a 404", () => {
		const schemaFault = Object.assign(new Error('column "nickname" does not exist'), {
			code: "42703",
		});
		expect(parse(schemaFault).status).toBe(500);
		const missingTable = Object.assign(new Error('relation "widgets" does not exist'), {
			code: "42P01",
		});
		expect(parse(missingTable).status).toBe(500);
	});

	it("never names the table, constraint or stored value of a duplicate", () => {
		const duplicate = Object.assign(new Error("duplicate key"), {
			code: "23505",
			table: "teams_app",
			constraint: "teams_app_slug_idx",
			detail: "Key (slug)=(acme) already exists.",
		});
		const result = parse(duplicate);
		expect(result.status).toBe(409);
		expect(result.data).toEqual({
			fieldErrors: { slug: ["'acme' is already taken for slug"] },
			domainCode: "DUPLICATE_RESOURCE",
		});
	});
});
