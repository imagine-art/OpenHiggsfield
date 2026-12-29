export async function edits<T>(id = "", method = "GET", data?: object): Promise<T> {
  const body = data && JSON.stringify(data);
  const response = await fetch("/api/edits" + (id ? "/" + encodeURIComponent(id) : ""), {
    method,
    body,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    keepalive: !!body && new Blob([body]).size < 60000,
    cache: "no-store",
  });
  const value = await response.json().catch(() => null);
  if (!response.ok || !value) throw Object.assign(new Error(value?.error || "Could not reach your edits."), { status: response.status });
  return value;
}
