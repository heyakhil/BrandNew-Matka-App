import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { test } from "node:test";

test("appReleases validates APK magic bytes, computes sha256, and guards storage path", async () => {
  const tempRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), "rcm-apk-test-"));
  process.env.APP_RELEASES_DIR = tempRoot;
  const {
    removeReleaseFile,
    resolveReleaseFilePath,
    sanitizeApkFileName,
    writeApkUploadToDisk,
  } = await import("../src/appReleases.ts");

  assert.equal(sanitizeApkFileName("Royal Club v1.1.apk"), "Royal_Club_v1.1.apk");
  assert.equal(sanitizeApkFileName("../../evil"), "evil.apk");
  assert.throws(() => resolveReleaseFilePath("../escape.apk"), /Invalid release storage file name/);

  await assert.rejects(
    () => writeApkUploadToDisk(Readable.from([Buffer.from("not-an-apk")]), "bad.apk"),
    /valid Android \.apk/
  );

  const validApkBytes = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00]);
  const result = await writeApkUploadToDisk(
    Readable.from([validApkBytes]),
    "valid-release.apk"
  );
  assert.equal(result.fileSizeBytes, validApkBytes.length);
  assert.equal(result.sha256.length, 64);

  const storedPath = resolveReleaseFilePath("valid-release.apk");
  assert.equal(fs.existsSync(storedPath), true);
  await removeReleaseFile("valid-release.apk");
  assert.equal(fs.existsSync(storedPath), false);

  await fs.promises.rm(tempRoot, { recursive: true, force: true });
});
