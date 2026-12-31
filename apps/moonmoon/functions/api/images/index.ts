import {
  IMAGE_TOO_BIG,
  IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  UNSUPPORTED_IMAGE,
  type UploadedImage,
} from '../../../src/shared/images';
import { error, json, type Handler } from '../../../server/env';
import { imageUrl, listImages, sniffImageType } from '../../../server/images';

export const onRequestGet: Handler = async ({ env }) => json(await listImages(env.IMAGES, env.DB));

// The request body is the image file itself.
export const onRequestPost: Handler = async ({ env, request, data }) => {
  // Requiring an image content type also makes browsers preflight (and so
  // block) uploads attempted from other sites.
  if (!request.headers.get('content-type')?.startsWith('image/')) return error(415, UNSUPPORTED_IMAGE);
  if (Number(request.headers.get('content-length')) > MAX_IMAGE_BYTES) return error(413, IMAGE_TOO_BIG);
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > MAX_IMAGE_BYTES) return error(413, IMAGE_TOO_BIG);
  const type = sniffImageType(bytes);
  if (!type) return error(415, UNSUPPORTED_IMAGE);

  const key = `${crypto.randomUUID()}.${IMAGE_TYPES[type]}`;
  await env.IMAGES.put(key, bytes, {
    httpMetadata: { contentType: type },
    customMetadata: { uploadedBy: data.email },
  });
  const uploaded: UploadedImage = { url: imageUrl(key) };
  return json(uploaded, 201);
};
