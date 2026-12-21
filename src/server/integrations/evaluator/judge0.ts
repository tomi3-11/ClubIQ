import "server-only";
import { z } from "zod";
import type { Language } from "@/server/db/schema";
import { ApiError } from "@/server/http/errors";

const mapping = z.strictObject({ javascript: z.number().int().positive(), python: z.number().int().positive(), cpp: z.number().int().positive() });
const config = z.object({
  EVALUATOR_BASE_URL: z.url({ protocol: /^https$/ }),
  EVALUATOR_ALLOWED_HOST: z.string().min(1),
  EVALUATOR_API_KEY: z.string().min(16).max(512).regex(/^[\x21-\x7e]+$/),
  EVALUATOR_AUTH_HEADER: z.enum(["X-Auth-Token", "Authorization"]).default("X-Auth-Token"),
  EVALUATOR_ISOLATION_VERIFIED: z.literal("true"),
  EVALUATOR_DAILY_CASE_LIMIT: z.coerce.number().int().min(1).max(1_000_000).default(1000),
  EVALUATOR_GLOBAL_CONCURRENCY: z.coerce.number().int().min(1).max(100).default(12),
  EVALUATOR_WINDOW_SECONDS: z.coerce.number().int().min(30).max(600).default(120),
});

export type ExecutionLimits = { day: number; concurrency: number; seconds: number };

export function evaluatorConfig(requireEnabled = true) {
  const issue = () => new ApiError("UNAVAILABLE", "The code evaluator is unavailable.");
  if (requireEnabled && process.env.EVALUATOR_ENABLED !== "true") throw issue();
  const c = config.safeParse(process.env);
  if (!c.success) throw issue();
  const base = new URL(c.data.EVALUATOR_BASE_URL);
  if (base.host !== c.data.EVALUATOR_ALLOWED_HOST || base.username || base.password || base.search || base.hash ||
      ["ce.judge0.com", "judge0-ce.p.rapidapi.com"].includes(base.hostname)) throw issue();
  let json: unknown;
  try { json = JSON.parse(process.env.EVALUATOR_LANGUAGE_MAP ?? ""); } catch { throw issue(); }
  const languages = mapping.safeParse(json);
  if (!languages.success || new Set(Object.values(languages.data)).size !== 3) throw issue();
  return {
    baseUrl: base.href.replace(/\/?$/, "/"),
    headers: { [c.data.EVALUATOR_AUTH_HEADER]: c.data.EVALUATOR_AUTH_HEADER === "Authorization" ? `Bearer ${c.data.EVALUATOR_API_KEY}` : c.data.EVALUATOR_API_KEY },
    languages: languages.data,
    limits: { day: c.data.EVALUATOR_DAILY_CASE_LIMIT, concurrency: c.data.EVALUATOR_GLOBAL_CONCURRENCY, seconds: c.data.EVALUATOR_WINDOW_SECONDS },
  };
}

export type Verdict = "EXECUTED" | "WRONG_ANSWER" | "COMPILE_ERROR" | "RUNTIME_ERROR" | "TIME_LIMIT" | "MEMORY_LIMIT" | "OUTPUT_LIMIT" | "SYSTEM_ERROR";
export type ExecutionResult = {
  state: "RUNNING";
} | {
  state: Verdict; stdout?: string; stderr?: string; cpuMs?: number; memoryKib?: number;
};
export type Evaluator = {
  submit: (input: { source: string; language: Language; stdin: string }, signal: AbortSignal) => Promise<string>;
  poll: (token: string, signal: AbortSignal) => Promise<ExecutionResult>;
};

export class ProviderError extends Error {
  constructor(readonly code: "PROVIDER_BUSY" | "PROVIDER_UNAVAILABLE" | "AMBIGUOUS_DISPATCH", readonly retrySeconds?: number) { super(code); }
}

const providerToken = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const responsePayload = z.object({
  status: z.object({ id: z.number().int() }), stdout: z.string().nullish(), stderr: z.string().nullish(), compile_output: z.string().nullish(),
  time: z.union([z.number(), z.string()]).nullish(), memory: z.number().int().nonnegative().max(2_147_483_647).nullish(),
});
const outputLimit = 65_536;

async function boundedJson(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Empty evaluator response.");
  let size = 0;
  const buffers: Uint8Array[] = [];
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > 300_000) {
        await reader.cancel();
        throw new Error("Evaluator response exceeded the limit.");
      }
      buffers.push(part.value);
    }
    return JSON.parse(Buffer.concat(buffers).toString("utf8"));
  } finally {
    reader.releaseLock();
  }
}

function verdict(id: number): Verdict {
  if (id === 3) return "EXECUTED";
  if (id === 4) return "WRONG_ANSWER";
  if (id === 5) return "TIME_LIMIT";
  if (id === 6) return "COMPILE_ERROR";
  if (id === 8) return "OUTPUT_LIMIT";
  if ([7, 9, 10, 11, 12].includes(id)) return "RUNTIME_ERROR";
  return "SYSTEM_ERROR";
}

export function judge0(config: ReturnType<typeof evaluatorConfig>, external = fetch): Evaluator {
  async function call(url: URL, signal: AbortSignal, body?: object) {
    const request = { method: body ? "POST" : "GET", headers: { ...config.headers, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]), redirect: "error" as const };
    const response = await external(url, request);
    if (response.status === 429) {
      const seconds = Number(response.headers.get("retry-after"));
      throw new ProviderError("PROVIDER_BUSY", seconds > 0 && Number.isFinite(seconds) ? Math.min(120, Math.ceil(seconds)) : 5);
    }
    if (!response.ok) throw new ProviderError(body ? "AMBIGUOUS_DISPATCH" : "PROVIDER_UNAVAILABLE");
    return boundedJson(response);
  }

  return {
    async submit({ source, language, stdin }, signal) {
      const url = new URL("submissions?base64_encoded=true&wait=false", config.baseUrl);
      try {
        const result = await call(url, signal, {
          source_code: Buffer.from(source).toString("base64"), stdin: Buffer.from(stdin).toString("base64"),
          language_id: config.languages[language], enable_network: false,
          cpu_time_limit: 2, cpu_extra_time: 0, wall_time_limit: 5, memory_limit: 262144,
          max_processes_and_or_threads: 16, max_file_size: 64, number_of_runs: 1,
          enable_per_process_and_thread_time_limit: false, enable_per_process_and_thread_memory_limit: false,
        });
        return z.object({ token: providerToken }).parse(result).token;
      } catch (error) {
        if (error instanceof ProviderError) throw error;
        throw new ProviderError("AMBIGUOUS_DISPATCH");
      }
    },
    async poll(token, signal) {
      const key = providerToken.parse(token);
      const url = new URL(`submissions/${key}?base64_encoded=true&fields=status,stdout,stderr,compile_output,time,memory`, config.baseUrl);
      const result = responsePayload.parse(await call(url, signal));
      if (result.status.id === 1 || result.status.id === 2) return { state: "RUNNING" };
      const stdout = Buffer.from(result.stdout ?? "", "base64");
      const diagnostic = Buffer.from(result.compile_output ?? result.stderr ?? "", "base64");
      const metrics = { cpuMs: Math.min(60_000, Math.max(0, Math.round(Number(result.time) * 1000))) || undefined,
        memoryKib: result.memory ?? undefined };
      const state = verdict(result.status.id);
      if (stdout.length > outputLimit) return { state: "OUTPUT_LIMIT", ...metrics };
      if (state === "RUNTIME_ERROR" && result.memory && result.memory >= 262144) return { state: "MEMORY_LIMIT", ...metrics };
      return { state, stdout: stdout.toString("utf8"), stderr: diagnostic.subarray(0, 8000).toString("utf8"), ...metrics };
    },
  };
}
