import * as tus from "tus-js-client";

export const artworkOriginalBucket = "artwork-originals-private";
export const maxArtworkOriginalBytes = 50_000_000;

export function validateArtworkOriginal(file: { type: string; size: number }, header: Uint8Array) {
  if (file.size < 1 || file.size > maxArtworkOriginalBytes) return false;
  if (file.type === "image/jpeg") {
    return header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  }
  if (file.type === "image/png") {
    return [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, index) => header[index] === value);
  }
  return false;
}

export function artworkOriginalName(name: string) {
  return name.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 100) || "artwork";
}

export function uploadArtworkOriginal(options: {
  file: File;
  projectUrl: string;
  publishableKey: string;
  accessToken: string;
  objectName: string;
  onProgress: (sent: number, total: number) => void;
}) {
  return new Promise<void>((resolve, reject) => {
    const transfer = new tus.Upload(options.file, {
      endpoint: `${options.projectUrl}/storage/v1/upload/resumable`,
      headers: { authorization: `Bearer ${options.accessToken}`, apikey: options.publishableKey },
      metadata: { bucketName: artworkOriginalBucket, objectName: options.objectName, contentType: options.file.type },
      chunkSize: 6 * 1024 * 1024,
      retryDelays: [0, 3000, 5000, 10000],
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      onProgress: options.onProgress,
      onError: reject,
      onSuccess: () => resolve(),
    });
    transfer.start();
  });
}
