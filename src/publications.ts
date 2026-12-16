// Datos comunes a los dos tipos de publicación. No son clases ni otro contexto.
export type PublicationBase = {
  id: string;
  userId: string;
  text: string;
  title?: string;
  time: string;
  createdAt: string;
  tags: string[];
  spoiler: boolean;
  likes: number;
  comments: number;
};

export type Review = PublicationBase & {
  kind: 'review';
  animeId: string;
  rating?: number;
  date?: string;
};

export type Post = PublicationBase & {
  kind: 'post';
  animeIds: string[];
  // Impide agregar puntuación o un único anime como si fuera una review.
  animeId?: never;
  rating?: never;
};

export type Publication = Review | Post;

export const normalizeTag = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '');

export const publicationAnimeIds = (entry: Publication) =>
  entry.kind === 'review' ? [entry.animeId] : entry.animeIds;
