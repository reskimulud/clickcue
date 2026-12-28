export type User = { id: string; email: string };

export async function signedInUser(): Promise<User | undefined> {
  const response = await fetch('/account/get-session');
  return ((await response.json()) as { user: User } | null)?.user;
}
