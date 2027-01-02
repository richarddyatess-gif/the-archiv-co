import sharp from "sharp";

export async function makePublicDerivative(bytes: Uint8Array) {
  const jpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
    .every((value, index) => bytes[index] === value);
  if ((!jpeg && !png) || bytes.length > 50_000_000) throw new Error("Unsupported image format or size.");
  const image = sharp(bytes, { limitInputPixels: 40_000_000, animated: false, failOn: "warning" });
  const metadata = await image.metadata();
  if ((jpeg && metadata.format !== "jpeg") || (png && metadata.format !== "png")) throw new Error("Unsupported image format.");
  const result = await image.rotate().resize(1600, 1600, {
    fit: "inside", withoutEnlargement: true,
  }).webp({ quality: 82, effort: 3 }).toBuffer();
  if (result.length > 8_000_000) throw new Error("Processed image exceeds the size limit.");
  return result;
}
