import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Readable } from "node:stream";
import { ApiError } from "./game.ts";

export const APP_RELEASES_DIR = path.resolve(
  process.env.APP_RELEASES_DIR ?? path.join(process.cwd(), "uploads", "app-releases")
);
export const MAX_APK_BYTES = 200 * 1024 * 1024;

export function sanitizeApkFileName(rawName: string): string {
  const base = path.basename(rawName.trim()).replace(/[^a-zA-Z0-9._-]/g, "_");
  if (!base || base === "." || base === "..") {
    return "royal-club-matka.apk";
  }
  return base.toLowerCase().endsWith(".apk") ? base : `${base}.apk`;
}

export function resolveReleaseFilePath(storageName: string): string {
  const safeName = path.basename(storageName);
  if (!safeName || safeName !== storageName) {
    throw new ApiError(400, "Invalid release storage file name.");
  }
  const resolved = path.resolve(APP_RELEASES_DIR, safeName);
  const rootPrefix = `${APP_RELEASES_DIR}${path.sep}`;
  if (!resolved.startsWith(rootPrefix)) {
    throw new ApiError(400, "Invalid release file path.");
  }
  return resolved;
}

export async function removeReleaseFile(storageName: string): Promise<void> {
  try {
    const filePath = resolveReleaseFilePath(storageName);
    await fs.promises.unlink(filePath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }
}

export async function writeApkUploadToDisk(
  inputStream: Readable,
  storageName: string,
  maxBytes = MAX_APK_BYTES
): Promise<{ fileSizeBytes: number; sha256: string }> {
  await fs.promises.mkdir(APP_RELEASES_DIR, { recursive: true });
  const finalPath = resolveReleaseFilePath(storageName);
  const tempPath = `${finalPath}.part-${Date.now()}`;
  const hash = createHash("sha256");
  const writer = fs.createWriteStream(tempPath, { flags: "wx" });

  let totalBytes = 0;
  let headerBytes = Buffer.alloc(0);

  try {
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const fail = (err: Error): void => {
        if (settled) return;
        settled = true;
        inputStream.destroy();
        writer.destroy();
        reject(err);
      };

      writer.on("error", (err) => fail(err));
      inputStream.on("error", (err) => fail(err));

      inputStream.on("data", (chunk: Buffer | string) => {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        totalBytes += buf.length;
        if (totalBytes > maxBytes) {
          fail(new ApiError(413, "APK file exceeds the 200 MB limit."));
          return;
        }
        if (headerBytes.length < 4) {
          headerBytes = Buffer.concat([headerBytes, buf]).subarray(0, 4);
        }
        hash.update(buf);
        if (!writer.write(buf)) {
          inputStream.pause();
          writer.once("drain", () => inputStream.resume());
        }
      });

      inputStream.on("end", () => {
        writer.end();
      });

      writer.on("finish", () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      });
    });

    if (totalBytes < 4) {
      throw new ApiError(400, "Uploaded APK file is empty or incomplete.");
    }
    const isZipApk =
      headerBytes[0] === 0x50 &&
      headerBytes[1] === 0x4b &&
      headerBytes[2] === 0x03 &&
      headerBytes[3] === 0x04;
    if (!isZipApk) {
      throw new ApiError(400, "Upload a valid Android .apk package.");
    }

    await fs.promises.rename(tempPath, finalPath);
    return {
      fileSizeBytes: totalBytes,
      sha256: hash.digest("hex"),
    };
  } catch (error) {
    await fs.promises.unlink(tempPath).catch(() => {});
    throw error;
  }
}
