// Shared between the browser app and the Pages Functions API.

export interface UploadedImage {
  url: string;
}

export interface ImageInfo extends UploadedImage {
  key: string;
  size: number;
  uploadedAt: string;
  uploadedBy: string | null;
  /** Pages whose current text shows this image. */
  usedOn: { slug: string; title: string }[];
}

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** Accepted types and the extension each is stored under. SVG is left out on purpose: it can carry scripts. */
export const IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
};

export const UNSUPPORTED_IMAGE = 'Only JPEG, PNG, GIF and WebP images can be added';
export const IMAGE_TOO_BIG = `Images can be at most ${MAX_IMAGE_BYTES / 1024 / 1024} MB`;
