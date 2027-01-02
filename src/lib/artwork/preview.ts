export const artworkPreviewBucket = "artwork-previews-private";
export const artworkPreviewEvent = "artwork-preview-updated";

const originalNamePattern = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-[A-Za-z0-9._-]{1,100}$/;

export function artworkPreviewName(originalName: string) {
  const match = originalNamePattern.exec(originalName);
  return match ? `${match[1]}.jpg` : null;
}

export async function makeArtworkPreview(file: Blob) {
  const bitmap = await createImageBitmap(file);
  try {
    if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 40_000_000) {
      throw new Error("Image dimensions exceed the preview limit.");
    }
    const scale = Math.min(1, 600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Unable to create an image preview.");
    context.fillStyle = "#f5f3ed";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const preview = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      (blob) => blob && blob.type === "image/jpeg"
        ? resolve(blob) : reject(new Error("Unable to encode an image preview.")),
      "image/jpeg", 0.82,
    ));
    if (preview.size > 2_000_000) throw new Error("Image preview is too large.");
    return preview;
  } finally {
    bitmap.close();
  }
}
