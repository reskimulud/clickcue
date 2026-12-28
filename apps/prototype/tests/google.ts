// Stand in for Google's token endpoint. The authorization code names the test
// identity. Every other request fails, so a test can never reach a provider.
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

export const googleClient = { clientId: 'test-client', clientSecret: 'test-only' };

export async function fakeGoogle(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = input instanceof Request ? input.url : String(input);
  const code = new URLSearchParams(String(init?.body)).get('code');
  if (url !== 'https://oauth2.googleapis.com/token' || !code)
    throw new Error(`Unexpected request to ${url}`);
  const claims = {
    sub: `google-${code}`,
    email: `${code}@example.test`,
    email_verified: true,
    name: 'Private Name',
    picture: 'https://example.test/private.jpg',
  };
  return Response.json({
    access_token: 'private-access-token',
    id_token: [encode({ alg: 'none' }), encode(claims), 'unsigned'].join('.'),
    token_type: 'Bearer',
  });
}
