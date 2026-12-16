import { useRemote } from './RemoteContext';
import { reviews } from '../data';
import type { Review } from '../publications';
export type PostDraft = { text: string; spoiler: boolean; animeIds: string[] };
export type ReviewDraft = Pick<
  Review,
  'animeId' | 'rating' | 'title' | 'text' | 'spoiler' | 'date'
> & { countryCode?: string | null };
export function usePublications() {
  const store = useRemote();
  async function saveReview(draft: ReviewDraft, id?: string) {
    const { animeId, rating, title, text, spoiler, date, countryCode } = draft;
    if (rating === undefined) throw new Error('Elegí una puntuación.');
    const body = {
      rating,
      watchedOn: date ? date.split('/').reverse().join('-') : null,
      ...(text.trim() ? { title: title ?? null, text, spoiler } : {}),
    };
    const result = await store.mutate(
      id ? `/reviews/${id}` : text.trim() ? '/reviews' : '/ratings',
      {
        method: id ? 'PATCH' : 'POST',
        body: id ? body : { ...body, animeId, countryCode },
      },
    );
    return result.publication?.id as string | undefined;
  }
  async function savePost(draft: PostDraft, id?: string) {
    const result = await store.mutate(id ? `/posts/${id}` : '/posts', {
      method: id ? 'PATCH' : 'POST',
      body: draft,
    });
    return result.publication.id as string;
  }
  return {
    publications: reviews,
    reviews: reviews.filter((item): item is Review => item.kind === 'review'),
    saveReview,
    savePost,
    // store.mutate ya actualiza likedByMe y likeCount de la publicación.
    toggleLike: (id: string) =>
      store.action(`/publications/${id}/like`, {
        method: store.rawPublications.get(id)?.likedByMe ? 'DELETE' : 'PUT',
      }),
    addComment: async (id: string, text: string, parentId?: string) => {
      await store.mutate(`/publications/${id}/comments`, {
        method: 'POST',
        body: { text, ...(parentId ? { parentId } : {}) },
      });
    },
    getLikedIds: () =>
      [...store.rawPublications.values()]
        .filter((item) => item.likedByMe)
        .map((item) => item.id as string),
  };
}
