import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { statSync } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const automaticDownloadHashes = new Map([
  ["downloads/lucka-1-tusen.png", "01D5FD852F7237EE2193D6C193A6510895847F73DE98B3B680C7F6D57C62125F"],
  ["downloads/lucka-3-vadertips.pdf", "A3370D3E08CBECE112D9C3E61D275B6E7B85F6D160F256F6ADACD30AC5FDF3B5"],
  ["downloads/lucka-4-epa.gif", "0727316F62A57A3B5E5AB42FACAF3168FB8F8F1D4E3D79B59D7D0DA1FE33C3AD"],
  ["downloads/lucka-5-julefrid.pdf", "149F7681F3D6B75C46CDC56AF34B8B638F9F6BBC96A147B4C06C9F7B676322D5"],
  ["downloads/lucka-12-morot.pdf", "933241403FF8686FED9114B18702448C62A191C5FCD010F11358B80A3A68A718"],
  ["downloads/lucka-19-SIMA.pdf", "3CBADD84A5F46AAFC828F840913136C126367FE9E82430DEB6E704BF459E265E"],
  ["downloads/lucka-20-örterochhusapotek.pdf", "2A7576FE7B6B6C9725FD923E27FF67715E81B1E84ACBBD118342C08ECF27648A"],
  ["downloads/lucka-23-varmboga.pdf", "F1FF87146B5B887BAC8D5CC5CA5D38C54DF954AAC728A65864DEC2186655C3B1"]
]);

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === ".git" || entry.name === "node_modules") return [];
      return listFiles(fullPath);
    }
    return [fullPath];
  }));
  return nested.flat();
}

function localFile(reference, ownerFile) {
  if (!reference || reference.includes("${") ||
      /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(reference)) return null;

  const cleanReference = reference.split(/[?#]/, 1)[0];
  if (/^(?:image|audio|video)\//i.test(cleanReference) ||
      cleanReference.startsWith("/")) {
    if (!cleanReference.startsWith("/")) return null;
    return path.join(root, ...decodeURIComponent(cleanReference.slice(1)).split("/"));
  }
  return fileURLToPath(new URL(cleanReference, pathToFileURL(ownerFile)));
}

function assertLocalFile(reference, ownerFile, sourceFile = ownerFile) {
  const target = localFile(reference, ownerFile);
  if (!target) return;
  assert.ok(
    target.startsWith(root + path.sep),
    `Asset reference escapes the repository: ${reference} in ${path.relative(root, sourceFile)}`
  );
  assert.ok(
    requireFileExists(target),
    `Missing asset ${reference} referenced by ${path.relative(root, sourceFile)}`
  );
}

function requireFileExists(target) {
  try {
    return statSync(target).isFile();
  } catch {
    return false;
  }
}

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex").toUpperCase();
}

test("the GitHub Pages root serves underscore-prefixed asset folders", async () => {
  await assert.doesNotReject(() => stat(path.join(root, ".nojekyll")));
});

test("the calendar has 24 valid doors with existing content and cover files", async () => {
  const doors = JSON.parse(await readFile(path.join(root, "calendar.json"), "utf8"));
  assert.equal(doors.length, 24);
  assert.deepEqual(doors.map(({ day }) => day).sort((a, b) => a - b),
    Array.from({ length: 24 }, (_, index) => index + 1));

  const days = new Set();
  for (const door of doors) {
    assert.ok(!days.has(door.day), `Duplicate calendar day ${door.day}`);
    days.add(door.day);
    assert.ok(["vhs", "cassette", "nes"].includes(door.mediaType));
    assert.ok(["video", "image", "audio", "game", "live"].includes(door.contentType));
    assertLocalFile(door.cover, path.join(root, "calendar.json"));

    if (door.contentType === "live") {
      assert.match(door.videoId, /^[A-Za-z0-9_-]{11}$/);
    } else {
      assertLocalFile(door.source, path.join(root, "calendar.json"));
    }

    if (door.downloadAfterAudio) {
      assertLocalFile(door.downloadAfterAudio, path.join(root, "calendar.json"));
    }
    if (door.downloadAfterVideo) {
      assertLocalFile(door.downloadAfterVideo, path.join(root, "calendar.json"));
    }
  }
});

test("automatic door-opening downloads are byte-for-byte unchanged", async () => {
  const doors = JSON.parse(await readFile(path.join(root, "calendar.json"), "utf8"));
  const actualPaths = [...new Set(doors.flatMap((door) =>
    [door.downloadAfterAudio, door.downloadAfterVideo].filter(Boolean)
  ))].sort();
  assert.deepEqual(actualPaths, [...automaticDownloadHashes.keys()].sort());

  for (const [relativePath, expectedHash] of automaticDownloadHashes) {
    const contents = await readFile(path.join(root, ...relativePath.split("/")));
    assert.equal(sha256(contents), expectedHash, `${relativePath} changed`);
  }
});

test("PNG artwork is replaced by valid WebP while download and browser icons remain", async () => {
  const files = await listFiles(root);
  const pngFiles = files.filter((file) => /\.png$/i.test(file))
    .map((file) => path.relative(root, file).split(path.sep).join("/"))
    .sort();
  assert.deepEqual(pngFiles, [
    "apple-touch-icon.png",
    "downloads/lucka-1-tusen.png",
    "favicon-16x16.png",
    "favicon-32x32.png"
  ]);

  const webpFiles = files.filter((file) => /\.webp$/i.test(file));
  assert.ok(webpFiles.length >= 263, `Expected converted artwork; found ${webpFiles.length} WebP files`);
  for (const file of webpFiles) {
    const header = await readFile(file);
    assert.equal(header.toString("ascii", 0, 4), "RIFF", `${path.relative(root, file)} is not RIFF`);
    assert.equal(header.toString("ascii", 8, 12), "WEBP", `${path.relative(root, file)} is not WebP`);
  }
});

test("the TV static clip stays under one MiB", async () => {
  const video = await stat(path.join(root, "assets", "TV", "static.mp4"));
  assert.ok(video.size < 1024 * 1024, `TV static is ${video.size} bytes`);
});

test("literal local image, media, script, style, and font references resolve", async () => {
  const files = await listFiles(root);
  const textFiles = files.filter((file) =>
    file !== fileURLToPath(import.meta.url) && /\.(?:html|css|js|mjs)$/i.test(file)
  );
  const attributePattern = /\b(?:src|href|poster|data-src|data-idle-src|data-playing-src)\s*=\s*(["'])(.*?)\1/gi;
  const cssUrlPattern = /url\(\s*(["']?)(.*?)\1\s*\)/gi;
  const literalPattern = /(["'`])([^"'`]*[A-Za-z0-9_-]\.(?:png|webp|svg|jpe?g|gif|mp4|webm|mov|mp3|wav|ogg|woff2?|ttf|ico|css|js))\1/gi;

  for (const file of textFiles) {
    const source = await readFile(file, "utf8");
    const patterns = path.extname(file).toLowerCase() === ".html"
      ? [attributePattern, cssUrlPattern]
      : path.extname(file).toLowerCase() === ".css"
        ? [cssUrlPattern]
        : [literalPattern];
    for (const pattern of patterns) {
      pattern.lastIndex = 0;
      for (const match of source.matchAll(pattern)) {
        if (pattern === literalPattern &&
            (match[2].startsWith("/") || match[2].includes("\\"))) continue;
        if (pattern === literalPattern &&
            source.slice(0, match.index).trimEnd().endsWith("+")) continue;
        const isMargitSource = file.includes(
          `${path.sep}games${path.sep}Margits Matmaraton${path.sep}src${path.sep}`
        );
        const isImageAsset = /\.(?:png|webp|svg|jpe?g|gif)$/i.test(match[2]);
        const designDirectory = path.join(root, "games", "Margits Matmaraton", "Design");
        const usesEnvironmentBase = isMargitSource && isImageAsset &&
          match[2].startsWith("envir/");
        const usesSpriteBase = isMargitSource && isImageAsset &&
          path.basename(file) === "sprites.js";
        const usesMegaMargitBase = usesSpriteBase &&
          ["walk-spritesheet.webp", "throw.webp"].includes(match[2]);
        const ownerFile = usesMegaMargitBase
          ? path.join(designDirectory, "mega-margit", "asset-base.js")
          : usesEnvironmentBase || usesSpriteBase
            ? path.join(designDirectory, "asset-base.js")
            : file;
        assertLocalFile(match[2], ownerFile, file);
      }
    }
  }
});
