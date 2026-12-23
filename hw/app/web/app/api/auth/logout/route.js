import { route } from '../../../../lib/api.js';
import { logout } from '../../../../lib/auth.js';

export const POST = route(null, async () => {
  await logout();
  return new Response(null, { status: 204 });
});
