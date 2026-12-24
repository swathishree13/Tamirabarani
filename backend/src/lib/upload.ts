import multer from "multer";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { HttpError } from "../middleware/auth";
import { BACKEND_ROOT } from "./config";
export const UPLOAD_DIR = path.resolve(BACKEND_ROOT, process.env.UPLOAD_DIR ?? "uploads");
if (!process.env.CLOUDINARY_URL && !process.env.VERCEL) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}
export const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
const sig = (b: Buffer) => b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? "jpg"
  : b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) ? "png"
  : b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP" ? "webp" : null;
// Validates real file content (magic bytes), not the client-supplied MIME type. Swap for Cloudinary via the same signature.
export async function saveImage(file?: Express.Multer.File): Promise<string> {
  if (!file) throw new HttpError(400, "Image is required");
  const ext = sig(file.buffer);
  if (!ext) throw new HttpError(415, "Only JPEG, PNG or WebP images are allowed");
  const cloudinaryUrl = process.env.CLOUDINARY_URL;
  if (cloudinaryUrl) {
    try {
      return await saveCloudinaryBuffer(file.buffer, ext, "thamirabarani/reports");
    } catch (error) {
      console.error("Cloudinary upload failed", error);
      throw new HttpError(502, "Image hosting is unavailable");
    }
  }
  if (process.env.VERCEL) throw new HttpError(503, "CLOUDINARY_URL is required for image uploads on Vercel");
  const name = `${crypto.randomUUID()}.${ext}`;
  await fs.promises.writeFile(path.join(UPLOAD_DIR, name), file.buffer);
  return `/uploads/${name}`;
}

export async function saveCloudinaryBuffer(buffer: Buffer, ext: "jpg" | "png" | "webp", folder: string): Promise<string> {
  const raw = process.env.CLOUDINARY_URL;
  if (!raw) throw new Error("CLOUDINARY_URL is not configured");
  const u = new URL(raw);
  const cloudName = u.hostname;
  const apiKey = decodeURIComponent(u.username);
  const apiSecret = decodeURIComponent(u.password);
  const timestamp = Math.floor(Date.now() / 1000);
  const publicId = `${crypto.randomUUID()}`;
  const params = `folder=${folder}&public_id=${publicId}&timestamp=${timestamp}`;
  // Cloudinary accepts SHA-256 signatures by default, and some accounts require it.
  const signature = crypto.createHash("sha256").update(params + apiSecret).digest("hex");
  const form = new FormData();
  const bytes = new ArrayBuffer(buffer.byteLength);
  new Uint8Array(bytes).set(buffer);
  form.append("file", new Blob([bytes], { type: ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg" }), `${publicId}.${ext}`);
  form.append("api_key", apiKey);
  form.append("timestamp", String(timestamp));
  form.append("signature", signature);
  form.append("folder", folder);
  form.append("public_id", publicId);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, { method: "POST", body: form });
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 500);
    throw new Error(`Cloudinary returned ${response.status}${detail ? `: ${detail}` : ""}`);
  }
  const result = await response.json() as { secure_url?: string };
  if (!result.secure_url) throw new Error("Cloudinary did not return a secure URL");
  return result.secure_url;
}
