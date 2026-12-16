// Las imágenes del backend usan rutas relativas: cambiar de host no obliga a reescribir la base.
export function mediaUrl(url: string): string {
  if (!url.startsWith('/')) return url;
  const base = process.env.EXPO_PUBLIC_API_URL;
  return base ? new URL(url, base).toString() : url;
}
