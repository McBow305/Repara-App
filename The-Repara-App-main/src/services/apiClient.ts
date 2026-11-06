import { auth } from './firebase';

/**
 * Wrapper around fetch() that attaches the current user's Firebase ID token
 * as a Bearer token, so our /api/* server routes can verify the caller
 * before spending Gemini/Resend quota on their behalf.
 *
 * Throws if there is no signed-in user, since every /api/* route requires
 * authentication server-side.
 */
export const authedFetch = async (input: string, init: RequestInit = {}): Promise<Response> => {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('You must be signed in to do that.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
};
