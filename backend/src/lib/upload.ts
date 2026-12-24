import { get, put } from "@vercel/blob";
import multer from "multer";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { HttpError } from "../middleware/auth";
import { BACKEND_ROOT } from "./config";

export const UPLOAD_DIR = path.resolve(BACKEND_ROOT, process.env.UPLOAD_DIR ?? "uploads");
export const hasBlobStorage = () => Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
if (!hasBlobStorage() && !process.env.VERCEL) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
const signature = (b: Buffer) => b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? ["jpg", "image/jpeg"] as const
  : b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) ? ["png", "image/png"] as const
  : b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP" ? ["webp", "image/webp"] as const : null;

export async function savePrivateBlob(buffer: Buffer, pathname: string, contentType = "image/jpeg"): Promise<string> {
  if (!hasBlobStorage()) throw new HttpError(503, "Connect a private Vercel Blob store before uploading images.");
  try {
    const blob = await put(pathname, buffer, { access: "private", contentType, addRandomSuffix: false });
    return `vercel-blob:${blob.pathname}`;
  } catch (error) {
    console.error("Private Vercel Blob upload failed", error);
    throw new HttpError(502, "Private image storage is unavailable. Check the Vercel Blob store connection.");
  }
}

export async function readPrivateBlob(reference: string): Promise<{ buffer: Buffer; contentType: string }> {
  if (!reference.startsWith("vercel-blob:")) throw new HttpError(404, "Image not found");
  try {
    const blob = await get(reference.slice("vercel-blob:".length), { access: "private" });
    if (!blob || blob.statusCode !== 200 || !blob.stream) throw new HttpError(404, "Image not found");
    return { buffer: Buffer.from(await new Response(blob.stream).arrayBuffer()), contentType: blob.blob.contentType || "application/octet-stream" };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error("Private Vercel Blob read failed", error);
    throw new HttpError(502, "Private image storage is unavailable.");
  }
}

// New hosted uploads are private Blob objects. Local development keeps its existing local-file behavior.
export async function saveImage(file?: Express.Multer.File, folder = "uploads"): Promise<string> {
  if (!file) throw new HttpError(400, "Image is required");
  const detected = signature(file.buffer);
  if (!detected) throw new HttpError(415, "Only JPEG, PNG or WebP images are allowed");
  const [ext, contentType] = detected;
  const name = `${crypto.randomUUID()}.${ext}`;
  if (hasBlobStorage()) return savePrivateBlob(file.buffer, `${folder}/${name}`, contentType);
  if (process.env.VERCEL) throw new HttpError(503, "Connect a private Vercel Blob store before uploading images.");
  await fs.promises.writeFile(path.join(UPLOAD_DIR, name), file.buffer);
  return `/uploads/${name}`;
}
