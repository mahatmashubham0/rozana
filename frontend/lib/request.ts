let refreshing: Promise<Response> | undefined;
export async function send(path: string, body: object = {}, method = 'POST') {
  const run = () =>
    fetch('/api/' + path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(body),
    });
  let res = await run();
  if (
    res.status === 401 &&
    !['auth/refresh', 'auth/login', 'auth/register'].includes(path)
  ) {
    refreshing ??= fetch('/api/auth/refresh', { method: 'POST' }).finally(
      () => {
        refreshing = undefined;
      },
    );
    if (!(await refreshing).ok) {
      window.location.replace('/login');
      throw Error('Please sign in again.');
    }
    res = await run();
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 429)
      throw Error('Too many attempts. Please wait a minute and try again.');
    if (res.status >= 500)
      throw Error('Service unavailable. Please try again in a moment.');
    const message = data?.message;
    throw Error(
      Array.isArray(message)
        ? message[0]
        : message || 'Unable to complete the request.',
    );
  }
  return data;
}
export const feedback = (error: unknown) =>
  error instanceof Error && !(error instanceof TypeError)
    ? error.message
    : 'Connection failed. Check your internet and try again.';
