import { apiFetch, ApiError, getAccessToken, setAccessToken } from './api-client'

describe('api client', () => {
  const fetchMock = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()

  beforeEach(() => {
    fetchMock.mockReset()
    globalThis.fetch = fetchMock
    setAccessToken(null)
  })

  function jsonResponse(status: number, body: unknown): Response {
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    } as Response
  }

  it('sends json bodies and returns parsed responses', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { id: 'n1' }))

    const data = await apiFetch<{ id: string }>('/api/notes', { method: 'POST', body: { title: 'x' } })

    expect(data).toEqual({ id: 'n1' })
    const [path, init] = fetchMock.mock.calls[0] ?? []
    expect(path).toBe('/api/notes')
    expect((init?.headers as Record<string, string>)['content-type']).toBe('application/json')
    expect(init?.body).toBe(JSON.stringify({ title: 'x' }))
  })

  it('attaches the bearer token when one is set', async () => {
    setAccessToken('token-1')
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {}))

    await apiFetch('/api/notes')

    const [, init] = fetchMock.mock.calls[0] ?? []
    expect((init?.headers as Record<string, string>).authorization).toBe('Bearer token-1')
  })

  it('builds an ApiError from the error envelope', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(400, {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'validation failed',
          details: [{ path: 'email', message: 'enter a valid email' }],
        },
      }),
    )

    const error = await apiFetch('/api/auth/signup', { method: 'POST', body: {} }).catch(
      (err: unknown) => err,
    )

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(400)
    expect((error as ApiError).code).toBe('VALIDATION_ERROR')
    expect((error as ApiError).details).toEqual([{ path: 'email', message: 'enter a valid email' }])
  })

  it('refreshes once and retries after a 401', async () => {
    setAccessToken('expired-token')
    fetchMock
      .mockResolvedValueOnce(jsonResponse(401, { error: { code: 'TOKEN_EXPIRED', message: 'token expired' } }))
      .mockResolvedValueOnce(jsonResponse(200, { accessToken: 'fresh-token' }))
      .mockResolvedValueOnce(jsonResponse(200, { ok: true }))

    const data = await apiFetch<{ ok: boolean }>('/api/notes')

    expect(data).toEqual({ ok: true })
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(getAccessToken()).toBe('fresh-token')
    const [, retryInit] = fetchMock.mock.calls[2] ?? []
    expect((retryInit?.headers as Record<string, string>).authorization).toBe('Bearer fresh-token')
  })

  it('surfaces the original 401 when the refresh fails', async () => {
    setAccessToken('expired-token')
    fetchMock
      .mockResolvedValueOnce(jsonResponse(401, { error: { code: 'TOKEN_EXPIRED', message: 'token expired' } }))
      .mockResolvedValueOnce(jsonResponse(401, { error: { code: 'AUTHENTICATION_ERROR', message: 'please log in' } }))

    const error = await apiFetch('/api/notes').catch((err: unknown) => err)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(401)
    expect((error as ApiError).code).toBe('TOKEN_EXPIRED')
    expect((error as ApiError).message).toBe('token expired')
    expect(getAccessToken()).toBe(null)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('keeps the token when the refresh fails for a temporary reason', async () => {
    setAccessToken('still-valid')
    fetchMock
      .mockResolvedValueOnce(jsonResponse(401, { error: { code: 'TOKEN_EXPIRED', message: 'token expired' } }))
      .mockResolvedValueOnce(jsonResponse(503, { error: { code: 'INTERNAL_ERROR', message: 'try again later' } }))

    const error = await apiFetch('/api/notes').catch((err: unknown) => err)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(401)
    // a 503 from the refresh endpoint says nothing about the session,
    // so the token survives and later requests can try again
    expect(getAccessToken()).toBe('still-valid')
  })
})
