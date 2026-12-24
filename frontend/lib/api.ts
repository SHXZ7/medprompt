export async function apiFetch(path: string, options: RequestInit = {}) {
  const url = path.startsWith("/auth/") ? `/api${path}` : `/api/backend${path}`
  const response = await fetch(url, { ...options, credentials: "same-origin", cache: "no-store" })
  if (response.status === 401 && !path.startsWith("/auth/")) {
    window.dispatchEvent(new Event("medprompt:unauthorized"))
  }
  return response
}

export async function apiError(response: Response, fallback: string): Promise<string> {
  try {
    const data = await response.json()
    if (typeof data.detail === "string") return data.detail
    if (Array.isArray(data.detail)) {
      return (
        data.detail
          .map((issue: { msg?: string }) => issue.msg?.replace(/^Value error, /, ""))
          .filter(Boolean)
          .join(" ") || fallback
      )
    }
  } catch {
    /* Non-JSON responses use the caller's message. */
  }
  return fallback
}
