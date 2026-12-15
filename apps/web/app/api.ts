export type Result<T> = { ok: true; data: T; status: number } | { ok: false; error: string; status: number };

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role?: string;
  image?: string | null;
};

type SessionBody = { user?: SessionUser | null; session?: { user?: SessionUser | null } | null };

let cached: { at: number; user: SessionUser | null } | null = null;

export function clearSession() {
  cached = null;
}

export async function getSession(): Promise<SessionUser | null> {
  if (cached && Date.now() - cached.at < 15_000) return cached.user;
  const res = await fetch("/api/auth/get-session", { credentials: "include" });
  const body = (res.ok ? await res.json().catch(() => null) : null) as SessionBody | null;
  const user = body?.user ?? body?.session?.user ?? null;
  cached = { at: Date.now(), user };
  return user;
}

export async function api<T>(path: string, init?: RequestInit): Promise<Result<T>> {
  const headers = new Headers(init?.headers);
  if (init?.body && typeof init.body === "string" && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const res = await fetch(path, { credentials: "include", ...init, headers });
  const data = (await res.json().catch(() => null)) as { message?: string; error?: string } | null;
  if (!res.ok) {
    return { ok: false, error: data?.message || data?.error || `Request failed (${res.status})`, status: res.status };
  }
  return { ok: true, data: data as T, status: res.status };
}

export function storagePath(path: string) {
  return path.split("/").filter(Boolean).map(encodeURIComponent).join("/");
}

export function formatBytes(bytes: number | undefined) {
  if (bytes === undefined || Number.isNaN(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)} ${units[unit] ?? "B"}`;
}

export function formatWhen(value: number | string | null | undefined) {
  if (value === null || value === undefined || value === "") return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
