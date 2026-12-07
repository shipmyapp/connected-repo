import { describe, expect, it } from "vitest";
import { deploymentEnvProblem, parseEnv } from "./env.config";

// The test process has already loaded .env.test (and NODE_ENV=test), so
// process.env satisfies the schema; each case overrides a few keys.
const withValues = (overrides: Record<string, string>) =>
	parseEnv({ ...process.env, ...overrides });

describe("the env schema reads a blank value as unset", () => {
	it("falls back to the default of every blank optional or defaulted variable", () => {
		const env = withValues({
			NOVU_API_URL: "",
			DB_POOL_SIZE: "",
			PG_TBUS_CONCURRENCY: "",
			PORT: "",
			LOG_LEVEL: "",
			IS_E2E_TEST: "",
			SENTRY_TRACES_SAMPLE_RATE: "",
			SENTRY_PROFILES_SAMPLE_RATE: "",
			DB_SSL: "",
		});
		expect(env.NOVU_API_URL).toBeUndefined();
		expect(env.DB_POOL_SIZE).toBe(25);
		expect(env.PG_TBUS_CONCURRENCY).toBe(3);
		expect(env.PORT).toBe(3000);
		expect(env.LOG_LEVEL).toBeUndefined();
		expect(env.IS_E2E_TEST).toBeUndefined();
		// Before: "" coerced to 0, which switched tracing off.
		expect(env.SENTRY_TRACES_SAMPLE_RATE).toBeUndefined();
		expect(env.SENTRY_PROFILES_SAMPLE_RATE).toBeUndefined();
		expect(env.DB_SSL).toBe("disable");
	});

	it("still refuses a value that is set but wrong", () => {
		expect(() => withValues({ NOVU_API_URL: "not a url" })).toThrow(/NOVU_API_URL/);
		expect(() => withValues({ DB_POOL_SIZE: "0" })).toThrow(/DB_POOL_SIZE/);
		expect(() => withValues({ DB_SSL: "sometimes" })).toThrow(/DB_SSL/);
	});

	it("says what a required URL got, except one that can hold a password", () => {
		const messageFor = (overrides: Record<string, string>) => {
			try {
				withValues(overrides);
			} catch (error) {
				return String(error instanceof Error ? error.message : error);
			}
			return "";
		};
		expect(messageFor({ WEBAPP_URL: "app.example.com" })).toMatch(
			/WEBAPP_URL[\s\S]*must be a full URL such as https:\/\/app\.example\.com; got \\"app\.example\.com\\"/,
		);
		expect(messageFor({ S3_ENDPOINT: "" })).toMatch(/S3_ENDPOINT[\s\S]*got undefined/);
		const redis = messageFor({ REDIS_URL: "redis//:hunter2@redis:6379" });
		expect(redis).toMatch(/REDIS_URL[\s\S]*value not shown/);
		expect(redis).not.toContain("hunter2");
	});

	it("refuses a required variable left blank", () => {
		expect(() => withValues({ BETTER_AUTH_SECRET: "" })).toThrow(/BETTER_AUTH_SECRET/);
		expect(() => withValues({ REDIS_URL: "" })).toThrow(/REDIS_URL/);
	});
});

describe("deploymentEnvProblem", () => {
	const example = "32-characters-or-more-better-auth-secret=";
	it("refuses the example secret in production and staging", () => {
		expect(deploymentEnvProblem({ NODE_ENV: "production", BETTER_AUTH_SECRET: example })).toMatch(
			/example value/,
		);
		expect(deploymentEnvProblem({ NODE_ENV: "staging", BETTER_AUTH_SECRET: example })).toMatch(
			/example value/,
		);
	});
	it("allows it in development and tests, and allows a real secret anywhere", () => {
		expect(
			deploymentEnvProblem({ NODE_ENV: "development", BETTER_AUTH_SECRET: example }),
		).toBeNull();
		expect(
			deploymentEnvProblem({
				NODE_ENV: "production",
				BETTER_AUTH_SECRET: "k".repeat(48),
				MCP_PUBLIC_URL: "https://mcp.example.com",
			}),
		).toBeNull();
	});
});

describe("deploymentEnvProblem: the MCP's own host", () => {
	const secret = "k".repeat(48);
	it("requires MCP_PUBLIC_URL for a production or staging boot", () => {
		expect(deploymentEnvProblem({ NODE_ENV: "production", BETTER_AUTH_SECRET: secret })).toMatch(
			/MCP_PUBLIC_URL is not set/,
		);
		expect(deploymentEnvProblem({ NODE_ENV: "staging", BETTER_AUTH_SECRET: secret })).toMatch(
			/MCP_PUBLIC_URL is not set/,
		);
		expect(
			deploymentEnvProblem({ NODE_ENV: "development", BETTER_AUTH_SECRET: secret }),
		).toBeNull();
	});
	it("takes an https origin only", () => {
		const check = (MCP_PUBLIC_URL: string) =>
			deploymentEnvProblem({ NODE_ENV: "production", BETTER_AUTH_SECRET: secret, MCP_PUBLIC_URL });
		expect(check("http://mcp.example.com")).toMatch(/https origin/);
		expect(check("https://mcp.example.com/mcp")).toMatch(/no path/);
		expect(check("https://mcp.example.com")).toBeNull();
	});
});

describe("VITE_API_URL", () => {
	it("defaults to WEBAPP_URL when blank", () => {
		const parsed = withValues({ VITE_API_URL: "", WEBAPP_URL: "https://app.example.com" });
		expect(parsed.VITE_API_URL).toBe("https://app.example.com");
	});
	it("keeps its own value when set", () => {
		const parsed = withValues({ VITE_API_URL: "https://api.example.com" });
		expect(parsed.VITE_API_URL).toBe("https://api.example.com");
	});
});

describe("cross-variable rules", () => {
	it("refuses a bucket public host under the tenant root", () => {
		expect(() =>
			withValues({ TENANT_ROOT_DOMAIN: "example.com", S3_PUBLIC_URL: "https://cdn.example.com" }),
		).toThrow(/S3_PUBLIC_URL must not be TENANT_ROOT_DOMAIN/);
		expect(() =>
			withValues({ TENANT_ROOT_DOMAIN: "example.com", S3_PUBLIC_URL: "https://example.com/files" }),
		).toThrow(/S3_PUBLIC_URL must not be TENANT_ROOT_DOMAIN/);
		expect(() =>
			withValues({
				TENANT_ROOT_DOMAIN: "example.com",
				S3_PUBLIC_URL: "https://files.example-cdn.net",
			}),
		).not.toThrow();
		// A host that merely ends with the root's letters is another domain.
		expect(() =>
			withValues({ TENANT_ROOT_DOMAIN: "example.com", S3_PUBLIC_URL: "https://notexample.com" }),
		).not.toThrow();
	});
});
