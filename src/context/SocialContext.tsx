import { users } from '../data';
import { useRemote } from './RemoteContext';
// Las relaciones son siempre las de la cuenta activa: llegan en cada perfil y publicación.
export function useSocial() {
  const store = useRemote();
  return {
    getFollowingIds: () => users.filter((user) => user.isFollowing).map((user) => user.id),
    getFriendIds: () => users.filter((user) => user.isFriend).map((user) => user.id),
    toggleFollowing: async (id: string) => {
      try {
        const raw = (await store.load(`/users/${id}`, {}, true)).user;
        const result = await store.action(`/me/following/${id}`, {
          method: raw?.isFollowing ? 'DELETE' : 'PUT',
        });
        if (result && raw)
          store.ingest({ ...raw, isFollowing: result.isFollowing, isFriend: result.isFriend });
      } catch (e) {
        store.report(e);
      }
    },
  };
}
