export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

type Init = Omit<RequestInit, 'body'> & { json?: unknown };

/** Thin fetch wrapper: adds the bearer token, JSON-encodes `json`, throws ApiError with the server's message. */
export async function api<T = any>(path: string, init: Init = {}): Promise<T> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  const { json, headers, ...rest } = init;
  const res = await fetch(`/api${path}`, {
    ...rest,
    headers: {
      ...(json !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(headers as Record<string, string>),
    },
    body: json !== undefined ? JSON.stringify(json) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = data?.message ? ([] as string[]).concat(data.message).join(', ') : `Request failed (${res.status})`;
    throw new ApiError(msg, res.status);
  }
  return data as T;
}
