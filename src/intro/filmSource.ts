import { getAssetManifest, resolvePublicAssetUrl, type VideoAssetEntry } from '../assets/AssetManifest';
import type { ClassId } from '../types/game';

export function movieSources(movie: VideoAssetEntry): string[] {
  const paths = [movie.streamPath, movie.path, movie.fallbackPath]
    .filter((p): p is string => Boolean(p?.trim()))
    .map(path => new URL(resolvePublicAssetUrl(path), document.baseURI).href);
  return [...new Set(paths)];
}

export function releaseMovie(video: HTMLVideoElement): void {
  video.pause();
  video.removeAttribute('src');
  video.load();
}

let ending: HTMLVideoElement | undefined;

// Only the local hero needs a film. Keep the same element through the scene
// change so the browser can reuse the range it has already downloaded.
export function prepareEnding(hero: ClassId): () => void {
  const movie = getAssetManifest().videos?.endings?.[hero];
  const url = movie?.enabled ? movieSources(movie)[0] : undefined;
  if (!url) return () => {};
  if (ending) releaseMovie(ending);
  const video = document.createElement('video');
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  video.src = url;
  ending = video;
  return () => {
    if (ending === video) {
      ending = undefined;
      releaseMovie(video);
    }
  };
}

export function takeMovie(isEnding: boolean, url: string): HTMLVideoElement {
  const warm = isEnding ? ending : document.querySelector<HTMLVideoElement>('#film-preroll');
  if (isEnding) ending = undefined;
  if (warm) {
    warm.removeAttribute('id');
    warm.hidden = false;
    if (warm.src === url && !warm.error) return warm;
    releaseMovie(warm);
    warm.remove();
  }
  const video = document.createElement('video');
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  return video;
}
