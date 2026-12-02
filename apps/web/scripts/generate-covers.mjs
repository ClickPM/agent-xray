// R-V2-PERF: 调用 dmit gpt-image-2.6 生成 Notes 封面与头图，并用 sharp 裁切压缩为 WebP。
//
// 跑法（需先在同一个 pwsh 进程注入 User 级环境变量）：
//   $env:CLIPROXY_API_KEY=[Environment]::GetEnvironmentVariable('CLIPROXY_API_KEY','User')
//   cd apps/web && node scripts/generate-covers.mjs
//
// 可选参数：
//   --only=slug1,slug2   只重新向 API 生成指定 slug（其余优先读 raw 目录已有原图）
//   --skip-existing      若 raw 目录已有 <slug>.png 则跳过 API 请求直接复用
//   --from-raw           不请求 API，直接从 raw 目录重新后处理并生成 TS 与 contact sheet
//   --concurrency=3      并发 API 请求数（默认 3）

import sharp from "sharp";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const API_URL = "https://api.cking000.com/v1/images/generations";
const REQUEST_TIMEOUT_MS = 180_000;
const MAX_RETRIES = 2;

const SERIES_WIDTH = 960;
const SERIES_HEIGHT = 540;
const SERIES_MAX_BYTES = 60 * 1024;

const THUMB_WIDTH = 320;
const THUMB_HEIGHT = 180;
const THUMB_MAX_BYTES = 12 * 1024;

const HERO_WIDTH = 1600;
const HERO_HEIGHT = 320;
const HERO_MAX_BYTES = 70 * 1024;

const DEFAULT_RAW_DIR =
  process.env.COVERS_RAW_DIR ||
  "C:\\Users\\Click\\.gemini\\antigravity\\brain\\542d90d1-5bf3-4cb3-b0bd-c1aef278ad55\\scratch\\covers-raw";
const DEFAULT_CONTACT_SHEET =
  "C:\\Users\\Click\\.gemini\\antigravity\\brain\\542d90d1-5bf3-4cb3-b0bd-c1aef278ad55\\scratch\\covers-contact-sheet.png";

const __dirname = dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = resolve(__dirname, "..");
const PROMPTS_PATH = join(__dirname, "covers.prompts.json");
const COVERS_DIR = join(WEB_ROOT, "public", "covers");
const GENERATED_TS_PATH = join(WEB_ROOT, "lib", "covers.generated.ts");

function parseArgs(argv) {
  let only = null;
  let skipExisting = false;
  let fromRaw = false;
  let concurrency = 3;

  for (const arg of argv) {
    if (arg.startsWith("--only=")) {
      only = new Set(
        arg
          .slice("--only=".length)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      );
    } else if (arg === "--skip-existing") {
      skipExisting = true;
    } else if (arg === "--from-raw") {
      fromRaw = true;
    } else if (arg.startsWith("--concurrency=")) {
      const n = Number(arg.slice("--concurrency=".length));
      if (Number.isFinite(n) && n >= 1 && n <= 8) concurrency = Math.floor(n);
    }
  }
  return { only, skipExisting, fromRaw, concurrency };
}

function buildPrompt(prompts, item) {
  const catStyle = prompts.categories?.[item.category]?.style ?? "";
  return [prompts.sharedStyle, catStyle, `Specific composition motif: ${item.motif}`]
    .filter(Boolean)
    .join(" ");
}

function sanitizeErrorText(text) {
  if (!text) return "";
  return String(text)
    .replace(/Bearer\s+[^\s"']+/gi, "Bearer [REDACTED]")
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, "[REDACTED]")
    .slice(0, 300);
}

async function fetchImageFromApi({ model, size, prompt, apiKey, slug }) {
  let lastErr = null;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ model, prompt, size, n: 1 }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (!res.ok) {
        const bodyText = sanitizeErrorText(await res.text().catch(() => ""));
        throw new Error(`HTTP ${res.status} for ${slug}${bodyText ? `: ${bodyText}` : ""}`);
      }

      const json = await res.json();
      const entry = json?.data?.[0];
      if (!entry) {
        throw new Error(`Empty data[0] in API response for ${slug}`);
      }

      if (typeof entry.b64_json === "string" && entry.b64_json.length > 0) {
        return Buffer.from(entry.b64_json, "base64");
      }

      if (typeof entry.url === "string" && entry.url.length > 0) {
        const imgRes = await fetch(entry.url, {
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        if (!imgRes.ok) {
          throw new Error(`Failed downloading image URL (HTTP ${imgRes.status}) for ${slug}`);
        }
        return Buffer.from(await imgRes.arrayBuffer());
      }

      throw new Error(`Response for ${slug} had neither b64_json nor url`);
    } catch (err) {
      lastErr = err;
      const msg = sanitizeErrorText(err?.message ?? String(err));
      if (attempt < MAX_RETRIES) {
        console.warn(`[retry ${attempt + 1}/${MAX_RETRIES}] ${slug}: ${msg}`);
        await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
      }
    }
  }
  throw new Error(`Exhausted retries for ${slug}: ${sanitizeErrorText(lastErr?.message)}`);
}

async function encodeWebpUnderBudget(pipelineFactory, maxBytes, qualities) {
  let bestBuf = null;
  let bestQuality = qualities[qualities.length - 1];
  for (const quality of qualities) {
    const buf = await pipelineFactory().webp({ quality, effort: 6 }).toBuffer();
    bestBuf = buf;
    bestQuality = quality;
    if (buf.length <= maxBytes) {
      return { buf, quality };
    }
  }
  return { buf: bestBuf, quality: bestQuality };
}

async function cleanPreviousHashedFiles(slug) {
  const files = await readdir(COVERS_DIR);
  const re = new RegExp(`^${slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.[0-9a-f]{8}(\\.thumb)?\\.webp$`);
  await Promise.all(
    files
      .filter((f) => re.test(f))
      .map((f) => rm(join(COVERS_DIR, f), { force: true })),
  );
}

function sha8(buf) {
  return createHash("sha256").update(buf).digest("hex").slice(0, 8);
}

async function processItem(item, rawPath) {
  const rawBuf = await readFile(rawPath);

  if (item.kind === "hero") {
    const { buf, quality } = await encodeWebpUnderBudget(
      () =>
        sharp(rawBuf).resize(HERO_WIDTH, HERO_HEIGHT, {
          fit: "cover",
          position: "centre",
        }),
      HERO_MAX_BYTES,
      [74, 70, 65, 60, 54, 48, 42, 36, 30],
    );
    const hash = sha8(buf);
    const filename = `hero.${hash}.webp`;
    await cleanPreviousHashedFiles("hero");
    await writeFile(join(COVERS_DIR, filename), buf);
    return {
      slug: "hero",
      kind: "hero",
      category: "hero",
      src: `/covers/${filename}`,
      width: HERO_WIDTH,
      height: HERO_HEIGHT,
      bytes: buf.length,
      quality,
      buf,
    };
  }

  const { buf: mainBuf, quality: mainQ } = await encodeWebpUnderBudget(
    () =>
      sharp(rawBuf).resize(SERIES_WIDTH, SERIES_HEIGHT, {
        fit: "cover",
        position: "centre",
      }),
    SERIES_MAX_BYTES,
    [72, 68, 63, 58, 52, 46, 40, 34, 28],
  );
  const { buf: thumbBuf, quality: thumbQ } = await encodeWebpUnderBudget(
    () =>
      sharp(rawBuf).resize(THUMB_WIDTH, THUMB_HEIGHT, {
        fit: "cover",
        position: "centre",
      }),
    THUMB_MAX_BYTES,
    [70, 64, 58, 52, 46, 40, 34, 28],
  );

  const hash = sha8(mainBuf);
  const mainFile = `${item.slug}.${hash}.webp`;
  const thumbFile = `${item.slug}.${hash}.thumb.webp`;
  await cleanPreviousHashedFiles(item.slug);
  await writeFile(join(COVERS_DIR, mainFile), mainBuf);
  await writeFile(join(COVERS_DIR, thumbFile), thumbBuf);

  return {
    slug: item.slug,
    kind: "series",
    category: item.category,
    src: `/covers/${mainFile}`,
    thumb: `/covers/${thumbFile}`,
    width: SERIES_WIDTH,
    height: SERIES_HEIGHT,
    bytes: mainBuf.length,
    thumbBytes: thumbBuf.length,
    quality: mainQ,
    thumbQuality: thumbQ,
    buf: mainBuf,
  };
}

function renderGeneratedTs(results) {
  const hero = results.find((r) => r.kind === "hero");
  const series = results.filter((r) => r.kind === "series");

  const lines = [
    "// 生成物，勿手改。由 apps/web/scripts/generate-covers.mjs 自动生成。",
    "",
    "export interface GeneratedCoverEntry {",
    "  readonly src: string;",
    "  readonly thumb: string;",
    "  readonly category: string;",
    `  readonly width: ${SERIES_WIDTH};`,
    `  readonly height: ${SERIES_HEIGHT};`,
    "}",
    "",
    "export interface GeneratedHeroCover {",
    "  readonly src: string;",
    `  readonly width: ${HERO_WIDTH};`,
    `  readonly height: ${HERO_HEIGHT};`,
    "}",
    "",
    "export const HERO_COVER_IMG: GeneratedHeroCover = {",
    `  src: ${JSON.stringify(hero?.src ?? "/covers/hero.webp")},`,
    `  width: ${HERO_WIDTH},`,
    `  height: ${HERO_HEIGHT},`,
    "};",
    "",
    "export const COVERS: Record<string, GeneratedCoverEntry> = {",
  ];

  for (const s of series) {
    lines.push(
      `  ${JSON.stringify(s.slug)}: { src: ${JSON.stringify(s.src)}, thumb: ${JSON.stringify(s.thumb)}, category: ${JSON.stringify(s.category)}, width: ${SERIES_WIDTH}, height: ${SERIES_HEIGHT} },`,
    );
  }
  lines.push("};", "");
  return lines.join("\n");
}

function escapeXml(str) {
  return str.replace(/[<>&'"]/g, (ch) => {
    if (ch === "<") return "&lt;";
    if (ch === ">") return "&gt;";
    if (ch === "&") return "&amp;";
    if (ch === "'") return "&apos;";
    return "&quot;";
  });
}

async function buildContactSheet(results, outputPath) {
  const cols = 3;
  const tileW = 420;
  const imgH = 236;
  const labelH = 44;
  const tileH = imgH + labelH;
  const gap = 16;
  const pad = 24;

  const series = results.filter((r) => r.kind === "series");
  const hero = results.find((r) => r.kind === "hero");

  const rows = Math.ceil(series.length / cols);
  const sheetW = pad * 2 + cols * tileW + (cols - 1) * gap;
  const heroBoxW = sheetW - pad * 2;
  const heroImgH = Math.round((heroBoxW * HERO_HEIGHT) / HERO_WIDTH);
  const heroBlockH = hero ? heroImgH + labelH + gap : 0;
  const sheetH = pad * 2 + heroBlockH + rows * tileH + (rows - 1) * gap;

  const composites = [];

  if (hero) {
    const heroTile = await sharp(hero.buf).resize(heroBoxW, heroImgH).png().toBuffer();
    const labelSvg = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${heroBoxW}" height="${labelH}">
        <rect width="${heroBoxW}" height="${labelH}" fill="#ffffff"/>
        <text x="12" y="27" font-family="monospace" font-size="15" font-weight="600" fill="#111111">hero (1600x320) · ${(hero.bytes / 1024).toFixed(1)} KB</text>
      </svg>`,
    );
    composites.push({ input: heroTile, left: pad, top: pad });
    composites.push({ input: labelSvg, left: pad, top: pad + heroImgH });
  }

  for (let i = 0; i < series.length; i++) {
    const item = series[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = pad + col * (tileW + gap);
    const y = pad + heroBlockH + row * (tileH + gap);

    const thumbImg = await sharp(item.buf).resize(tileW, imgH).png().toBuffer();
    const label = `${item.category} / ${item.slug} · ${(item.bytes / 1024).toFixed(1)}KB + ${(item.thumbBytes / 1024).toFixed(1)}KB`;
    const labelSvg = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${tileW}" height="${labelH}">
        <rect width="${tileW}" height="${labelH}" fill="#ffffff"/>
        <text x="10" y="27" font-family="monospace" font-size="12" font-weight="600" fill="#111111">${escapeXml(label)}</text>
      </svg>`,
    );

    composites.push({ input: thumbImg, left: x, top: y });
    composites.push({ input: labelSvg, left: x, top: y + imgH });
  }

  await mkdir(dirname(outputPath), { recursive: true });
  await sharp({
    create: {
      width: sheetW,
      height: sheetH,
      channels: 4,
      background: { r: 234, g: 235, b: 235, alpha: 1 },
    },
  })
    .composite(composites)
    .png()
    .toFile(outputPath);
}

async function runPool(items, concurrency, fn) {
  let nextIdx = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIdx < items.length) {
      const idx = nextIdx++;
      await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const prompts = JSON.parse(await readFile(PROMPTS_PATH, "utf8"));
  const items = prompts.items ?? [];

  await mkdir(DEFAULT_RAW_DIR, { recursive: true });
  await mkdir(COVERS_DIR, { recursive: true });

  const toFetch = items.filter((item) => {
    if (opts.fromRaw) return false;
    if (opts.only && !opts.only.has(item.slug)) return false;
    if (opts.skipExisting && existsSync(join(DEFAULT_RAW_DIR, `${item.slug}.png`))) return false;
    return true;
  });

  if (toFetch.length > 0) {
    const apiKey = process.env.CLIPROXY_API_KEY;
    if (!apiKey) {
      console.error("Missing CLIPROXY_API_KEY environment variable.");
      process.exit(1);
    }

    console.log(`Generating ${toFetch.length} image(s) via ${prompts.model} (concurrency=${opts.concurrency})...`);
    await runPool(toFetch, opts.concurrency, async (item) => {
      const prompt = buildPrompt(prompts, item);
      const rawBuf = await fetchImageFromApi({
        model: prompts.model,
        size: prompts.size,
        prompt,
        apiKey,
        slug: item.slug,
      });
      const rawPath = join(DEFAULT_RAW_DIR, `${item.slug}.png`);
      await sharp(rawBuf).png().toFile(rawPath);
      console.log(`  [raw] ${item.slug}.png saved`);
    });
  }

  const readyItems = items.filter((item) => existsSync(join(DEFAULT_RAW_DIR, `${item.slug}.png`)));
  const results = [];
  for (const item of readyItems) {
    const res = await processItem(item, join(DEFAULT_RAW_DIR, `${item.slug}.png`));
    results.push(res);
    const sizeInfo =
      res.kind === "hero"
        ? `${(res.bytes / 1024).toFixed(1)} KB (q=${res.quality})`
        : `${(res.bytes / 1024).toFixed(1)} KB (q=${res.quality}) + thumb ${(res.thumbBytes / 1024).toFixed(1)} KB (q=${res.thumbQuality})`;
    console.log(`  [webp] ${res.slug} -> ${res.src} (${sizeInfo})`);
  }

  if (readyItems.length === items.length) {
    const tsContent = renderGeneratedTs(results);
    await writeFile(GENERATED_TS_PATH, tsContent, "utf8");
    console.log(`Updated ${GENERATED_TS_PATH}`);

    await buildContactSheet(results, DEFAULT_CONTACT_SHEET);
    console.log(`Contact sheet saved to ${DEFAULT_CONTACT_SHEET}`);

    const totalBytes = results.reduce((sum, r) => sum + r.bytes + (r.thumbBytes ?? 0), 0);
    console.log(`Total new covers size: ${(totalBytes / 1024).toFixed(1)} KB (${totalBytes} B)`);
  } else {
    console.log(`Processed ${readyItems.length}/${items.length} items (partial run; skipped covers.generated.ts & contact sheet).`);
  }
}

main().catch((err) => {
  console.error(sanitizeErrorText(err?.message ?? String(err)));
  process.exit(1);
});
