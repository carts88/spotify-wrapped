import { clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs) {
  return twMerge(clsx(inputs))
}

/** URL of a Spotify image list entry: the largest for 'large', otherwise a small one. */
export function spotifyImage(images, size = 'small') {
  if (!images?.length) return null;
  return images[size === 'large' ? 0 : images.length > 1 ? images.length - 2 : 0].url;
}
