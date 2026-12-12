export interface ApiErrorDetail {
  path: string
  message: string
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: ApiErrorDetail[]

  constructor(status: number, code: string, message: string, details?: ApiErrorDetail[]) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

interface ErrorEnvelope {
  error?: {
    code?: string
    message?: string
    details?: ApiErrorDetail[]
  }
}

export interface RequestOptions {
  method?: string
  body?: unknown
}

let accessToken: string | null = null
let refreshInFlight: Promise<string | null> | null = null

export function setAccessToken(token: string | null): void {
  accessToken = token
}

export function getAccessToken(): string | null {
  return accessToken
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}, retry = true): Promise<T> {
  const headers: Record<string, string> = {}
  if (options.body !== undefined) {
    headers['content-type'] = 'application/json'
  }
  if (accessToken) {
    headers.authorization = `Bearer ${accessToken}`
  }

  const response = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    credentials: 'same-origin',
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })

  if (response.status === 401 && retry && accessToken) {
    const refreshed = await refreshAccessToken()
    if (refreshed) {
      return apiFetch<T>(path, options, false)
    }
  }

  if (!response.ok) {
    throw await toApiError(response)
  }

  if (response.status === 204) {
    return undefined as T
  }
  return (await response.json()) as T
}

// one shared refresh call, so parallel 401s do not trigger a stampede
export async function refreshAccessToken(): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = doRefresh().finally(() => {
      refreshInFlight = null
    })
  }
  return refreshInFlight
}

async function doRefresh(): Promise<string | null> {
  const tokenBefore = accessToken
  try {
    const response = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' })
    if (!response.ok) {
      // forget the token only when the server says the session is gone,
      // and only if a newer login did not replace it while this refresh waited
      if (response.status === 401 && accessToken === tokenBefore) {
        accessToken = null
      }
      return null
    }
    const data = (await response.json()) as { accessToken?: string }
    if (!data.accessToken) {
      return null
    }
    accessToken = data.accessToken
    return accessToken
  } catch {
    // network trouble is temporary, so keep the current token
    return null
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  let envelope: ErrorEnvelope = {}
  try {
    envelope = (await response.json()) as ErrorEnvelope
  } catch {
    // a non json error body still becomes a readable ApiError
  }
  return new ApiError(
    response.status,
    envelope.error?.code ?? 'REQUEST_FAILED',
    envelope.error?.message ?? 'the request failed',
    envelope.error?.details,
  )
}
