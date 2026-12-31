import type { ImageInfo } from '../src/shared/images';

const KEY_RE = /^[0-9a-f-]{36}\.(?:jpg|png|gif|webp)$/;

export const isValidImageKey = (key: string) => KEY_RE.test(key);

/** Works out the image type from the file's first bytes, rather than trusting the client's label. */
export function sniffImageType(buffer: ArrayBuffer): string | null {
  const head = String.fromCharCode(...new Uint8Array(buffer.slice(0, 12)));
  if (head.startsWith('\xff\xd8\xff')) return 'image/jpeg';
  if (head.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (head.startsWith('GIF87a') || head.startsWith('GIF89a')) return 'image/gif';
  if (head.startsWith('RIFF') && head.slice(8) === 'WEBP') return 'image/webp';
  return null;
}

export const imageUrl = (key: string) => `/api/images/${key}`;

/** The keys of all uploaded images that some page text refers to. */
export function imageKeysIn(body: string): Set<string> {
  return new Set(Array.from(body.matchAll(/\/api\/images\/([0-9a-f-]{36}\.[a-z]+)/g), (m) => m[1]));
}

/** Every uploaded image, newest first, with the pages that use it. */
export async function listImages(bucket: R2Bucket, db: D1Database): Promise<ImageInfo[]> {
  const { results: pages } = await db
    .prepare("SELECT slug, title, body FROM pages WHERE body LIKE '%/api/images/%' ORDER BY title")
    .all<{ slug: string; title: string; body: string }>();
  const usedOn = new Map<string, ImageInfo['usedOn']>();
  for (const { slug, title, body } of pages) {
    for (const key of imageKeysIn(body)) {
      usedOn.set(key, [...(usedOn.get(key) ?? []), { slug, title }]);
    }
  }

  const images: ImageInfo[] = [];
  let cursor: string | undefined;
  do {
    const list = await bucket.list({ cursor, include: ['customMetadata'] });
    for (const o of list.objects) {
      images.push({
        key: o.key,
        url: imageUrl(o.key),
        size: o.size,
        uploadedAt: o.uploaded.toISOString(),
        uploadedBy: o.customMetadata?.uploadedBy ?? null,
        usedOn: usedOn.get(o.key) ?? [],
      });
    }
    cursor = list.truncated ? list.cursor : undefined;
  } while (cursor);
  return images.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}
