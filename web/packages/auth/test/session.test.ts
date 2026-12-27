import { createSession, errorMessage } from '../src';

const jwtExpiringIn = (seconds: number) => {
  const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + seconds }));
  return `header.${payload}.signature`;
};

const reply = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('createSession', () => {
  const assign = vi.fn();
  const fetchMock = vi.fn();
  const session = createSession<{ name: string }>({
    tokenKey: 'test_token',
    userKey: 'test_user',
    cookieName: 'test_session',
    loginPath: '/login',
  });

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('location', { protocol: 'http:', assign });
  });

  afterEach(() => {
    session.clear();
    session.onStepUp(null);
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  test('keeps the token, the user and a marker cookie without the token in it', () => {
    const token = jwtExpiringIn(3600);
    session.save(token, { name: 'Asha' });

    expect(session.token()).toBe(token);
    expect(session.user()).toEqual({ name: 'Asha' });
    expect(document.cookie).toContain('test_session=1');
    expect(document.cookie).not.toContain(token);
  });

  test('sets no cookie for a token that has already expired', () => {
    session.save(jwtExpiringIn(-10), { name: 'Asha' });
    expect(document.cookie).not.toContain('test_session');
  });

  test('sends the token and keeps the other headers', async () => {
    const token = jwtExpiringIn(3600);
    session.save(token, { name: 'Asha' });
    fetchMock.mockResolvedValue(reply(200));

    await session.fetch('/v1/x', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/v1/x');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'content-type': 'application/json', Authorization: `Bearer ${token}` });
  });

  test('signs out and returns to the login page on 401', async () => {
    session.save(jwtExpiringIn(3600), { name: 'Asha' });
    fetchMock.mockResolvedValue(reply(401));

    await session.fetch('/v1/x');

    expect(session.token()).toBeNull();
    expect(document.cookie).not.toContain('test_session');
    expect(assign).toHaveBeenCalledWith('/login');
  });

  test('asks for a step-up once and retries with the new token', async () => {
    session.save(jwtExpiringIn(3600), { name: 'Asha' });
    const fresh = jwtExpiringIn(7200);
    session.onStepUp(async () => {
      session.setToken(fresh);
      return true;
    });
    fetchMock
      .mockResolvedValueOnce(reply(403, { error: { code: 'STEP_UP_REQUIRED' } }))
      .mockResolvedValueOnce(reply(200));

    const res = await session.fetch('/v1/x', { method: 'DELETE' });

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe(`Bearer ${fresh}`);
  });

  test('asks only once when two requests need a step-up together', async () => {
    const handler = vi.fn(() => new Promise<boolean>((resolve) => setTimeout(() => resolve(true), 5)));
    session.onStepUp(handler);
    fetchMock.mockImplementation(async () =>
      fetchMock.mock.calls.length <= 2 ? reply(403, { error: { code: 'STEP_UP_REQUIRED' } }) : reply(200)
    );

    const results = await Promise.all([session.fetch('/v1/a'), session.fetch('/v1/b')]);

    expect(results.map((r) => r.status)).toEqual([200, 200]);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test('does not retry when the step-up is cancelled or the 403 has another reason', async () => {
    const handler = vi.fn().mockResolvedValue(false);
    session.onStepUp(handler);
    fetchMock.mockResolvedValueOnce(reply(403, { error: { code: 'STEP_UP_REQUIRED' } }));
    expect((await session.fetch('/v1/x')).status).toBe(403);
    expect(handler).toHaveBeenCalledTimes(1);

    fetchMock.mockResolvedValueOnce(reply(403, { error: { code: 'FORBIDDEN' } }));
    expect((await session.fetch('/v1/x')).status).toBe(403);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

test('errorMessage reads every error shape the services use', async () => {
  expect(await errorMessage(reply(400, { error: { message: 'a' } }), 'x')).toBe('a');
  expect(await errorMessage(reply(400, { message: 'b' }), 'x')).toBe('b');
  expect(await errorMessage(reply(400, { error: 'c' }), 'x')).toBe('c');
  expect(await errorMessage(new Response('not json', { status: 500 }), 'x')).toBe('x');
});
