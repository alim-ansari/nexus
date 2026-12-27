import type { Operation } from "../schemas/index.ts";
export function conflict(remote: Operation | undefined, pending: Operation[]) {
  return (
    !!remote &&
    pending.some((o) => o.id === remote.id && o.revision <= remote.revision)
  );
}
export class RequestError extends Error {
  constructor(public status: number) {
    super(
      (
        {
          401: "Sign in again to sync.",
          403: "Access denied. Check your credentials.",
          409: "This email may already be registered.",
          429: "Too many attempts. Try again in a minute.",
          400: "Check your email and password length.",
        } as Record<number, string>
      )[status] ?? "Service unavailable. Please retry.",
    );
  }
}
export async function request(path: string, data?: unknown) {
  const response = await fetch("/api/" + path, {
    method: data === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new RequestError(response.status);
  return response.status === 204 ? null : response.json();
}
