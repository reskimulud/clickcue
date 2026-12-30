// Shared by the authorization endpoint and Studio. Better Auth separately checks
// the registered redirect in the HTTPS client metadata and the PKCE verifier.
function address(value: string) {
  const url = URL.parse(value);
  if (!url || url.username || url.password || value.includes('#') || value.includes('\\')) return;
  if (url.protocol === 'https:') return url;
  // Require a canonical IP literal and an explicit port. URL also accepts aliases
  // such as 127.1, which must not expand the loopback exception.
  if (
    url.protocol === 'http:' &&
    (url.hostname === '127.0.0.1' || url.hostname === '[::1]') &&
    Number(url.port) > 0 &&
    url.href === value
  )
    return url;
}

export function assistantClient(value: string) {
  if (value.length > 2048) return;
  const url = address(value);
  return url?.protocol === 'https:' ? url : undefined;
}

export function assistantRedirect(query: URLSearchParams) {
  const clients = query.getAll('client_id');
  const redirects = query.getAll('redirect_uri');
  if (clients.length !== 1 || redirects.length !== 1) return;
  const client = assistantClient(clients[0]);
  const callback = address(redirects[0]);
  if (!client || !callback) return;
  if (callback.protocol === 'https:') {
    if (callback.origin !== client.origin) return;
  } else {
    const methods = query.getAll('code_challenge_method');
    const challenges = query.getAll('code_challenge');
    if (
      methods.length !== 1 ||
      methods[0] !== 'S256' ||
      challenges.length !== 1 ||
      !/^[A-Za-z0-9_-]{43}$/.test(challenges[0])
    )
      return;
  }
  return { clientId: clients[0], clientHost: client.host, callback };
}

// A port can vary between logins, never within a signed authorization flow.
export function assistantReturn(callback: URL, value: string) {
  const target = address(value);
  if (target?.origin === callback.origin && target.pathname === callback.pathname) return target;
}
