import { AxiosError, AxiosHeaders } from 'axios';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { getAccessToken, getRefreshToken, setTokens } from '@/lib/tokens';
import api, { getErrorCode, getErrorMessage, getFieldErrors, onSessionExpired } from '@/services/api';
import { apiUrl, server } from './server';

const unauthorized = () =>
  HttpResponse.json({ detail: 'Not authenticated', code: 'unauthorized' }, { status: 401 });

function mockProtectedEndpoint() {
  server.use(
    http.get(apiUrl('/projects'), ({ request }) =>
      request.headers.get('Authorization') === 'Bearer new-access'
        ? HttpResponse.json({ ok: true })
        : unauthorized(),
    ),
  );
}

describe('token refresh', () => {
  it('shares one refresh between simultaneous 401s and retries each request', async () => {
    setTokens({ access_token: 'old-access', refresh_token: 'old-refresh' });
    const refreshBodies: unknown[] = [];
    mockProtectedEndpoint();
    server.use(
      http.post(apiUrl('/auth/refresh'), async ({ request }) => {
        refreshBodies.push(await request.json());
        return HttpResponse.json({ access_token: 'new-access', refresh_token: 'new-refresh' });
      }),
    );

    const responses = await Promise.all([1, 2, 3].map(() => api.get('/projects')));

    expect(responses.map((response) => response.status)).toEqual([200, 200, 200]);
    expect(refreshBodies).toEqual([{ refresh_token: 'old-refresh' }]);
    expect(getRefreshToken()).toBe('new-refresh');
  });

  it('ends the session when the refresh token is rejected', async () => {
    setTokens({ access_token: 'old-access', refresh_token: 'revoked' });
    const onExpired = vi.fn();
    const unsubscribe = onSessionExpired(onExpired);
    mockProtectedEndpoint();
    server.use(http.post(apiUrl('/auth/refresh'), unauthorized));

    await expect(api.get('/projects')).rejects.toMatchObject({ response: { status: 401 } });

    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBeNull();
    unsubscribe();
  });

  it('keeps the session when the refresh fails for a temporary reason', async () => {
    setTokens({ access_token: 'old-access', refresh_token: 'old-refresh' });
    mockProtectedEndpoint();
    server.use(http.post(apiUrl('/auth/refresh'), () => new HttpResponse(null, { status: 503 })));

    await expect(api.get('/projects')).rejects.toThrow();
    expect(getRefreshToken()).toBe('old-refresh');
  });

  it('does not refresh after a failed login', async () => {
    setTokens({ access_token: 'old-access', refresh_token: 'old-refresh' });
    const onRefresh = vi.fn(unauthorized);
    server.use(
      http.post(apiUrl('/auth/login'), unauthorized),
      http.post(apiUrl('/auth/refresh'), onRefresh),
    );

    await expect(api.post('/auth/login')).rejects.toMatchObject({ response: { status: 401 } });
    expect(onRefresh).not.toHaveBeenCalled();
  });
});

describe('error helpers', () => {
  const makeError = (status: number, data: unknown) => {
    const config = { headers: new AxiosHeaders() };
    return new AxiosError('failed', undefined, config, null, {
      status,
      data,
      config,
      statusText: '',
      headers: {},
    });
  };
  const validationError = makeError(422, {
    detail: [
      { loc: ['body', 'full_name'], msg: 'Field required', type: 'missing' },
      { loc: ['body', 'fields', 0, 'label'], msg: 'Value error, Too long', type: 'value_error' },
    ],
  });

  it('reads app errors', () => {
    const error = makeError(409, { detail: 'Email already registered', code: 'email_taken' });
    expect(getErrorMessage(error)).toBe('Email already registered');
    expect(getErrorCode(error)).toBe('email_taken');
  });

  it('reads FastAPI validation errors', () => {
    expect(getErrorMessage(validationError)).toBe('Full name: Field required. Label: Too long');
    expect(getFieldErrors(validationError)).toEqual({
      full_name: 'Field required',
      'fields.0.label': 'Too long',
    });
  });

  it('explains network failures and falls back for anything else', () => {
    expect(getErrorMessage(new AxiosError('Network Error'))).toMatch(/could not reach the server/i);
    expect(getErrorMessage(new TypeError('internal detail'), 'Fallback')).toBe('Fallback');
  });
});
