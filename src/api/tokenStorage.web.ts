import type { TokenStorage } from './session';
// En web el token dura solo mientras la pestaña está abierta; en el celu se usa SecureStore.
const key = 'ani-ren.session-token.v1';
export const tokenStorage: TokenStorage = {
  get: async () => (typeof window === 'undefined' ? null : window.sessionStorage.getItem(key)),
  set: async (token) => {
    window.sessionStorage.setItem(key, token);
  },
  remove: async () => {
    window.sessionStorage.removeItem(key);
  },
};
