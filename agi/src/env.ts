import { z } from "zod";

const Schema = z.object({
  API_URL: z.string().url().default("http://127.0.0.1:8091"),
  API_TOKEN: z.string().min(1).optional(),
});

export interface AppEnv {
  api: { url: string; token: string } | null;
}

export function loadEnv(): AppEnv {
  const parsed = Schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n  ");
    throw new Error(`Invalid environment:\n  ${issues}`);
  }
  const { API_URL, API_TOKEN } = parsed.data;
  if (!API_TOKEN) return { api: null };
  return { api: { url: API_URL.replace(/\/$/, ""), token: API_TOKEN } };
}
