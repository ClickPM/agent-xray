// Notes 附件的统一类型白名单、大小上限与内容校验(R-NOTES-RICH)。
//
// 消费方:
//   - `apps/api/mcp/tools.ts` (`notes_asset_put` / `notes_assets_list`)
//   - `apps/api/notes/assets.ts` (安全响应头判定)
//   - `apps/api/notes/store.ts` / `series.ts` (文档类附件枚举与元数据)
//
// 图片魔数判据仍复用 `shared/image-magic.ts`(唯一正本,agent/imagegen.ts 也用它),
// 这里只在其上扩出 Notes 专用的可预览文档类型(HTML / PPTX)。
// **SVG 仍永久排除**(不在白名单内)。
import { unzipSync } from "fflate";
import { magicMatches } from "./image-magic";

export const HTML_CONTENT_TYPE = "text/html";
export const PPTX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation";

/** 允许上传到 notes_assets 的类型白名单 → 允许的小写扩展名 */
export const NOTES_ASSET_TYPES: Readonly<Record<string, readonly string[]>> = {
  "image/webp": ["webp"],
  "image/png": ["png"],
  "image/jpeg": ["jpg", "jpeg"],
  "image/gif": ["gif"],
  [HTML_CONTENT_TYPE]: ["html", "htm"],
  [PPTX_CONTENT_TYPE]: ["pptx"],
};

export const NOTES_ASSET_CONTENT_TYPES = Object.keys(NOTES_ASSET_TYPES) as [
  string,
  ...string[],
];

/** 仅可在线预览的文档类 MIME(不含正文配图) */
export const DOCUMENT_CONTENT_TYPES = [HTML_CONTENT_TYPE, PPTX_CONTENT_TYPE] as const;

export type NotesDocumentKind = "html" | "pptx";

export function documentKindOf(contentType: string): NotesDocumentKind | null {
  if (contentType === HTML_CONTENT_TYPE) return "html";
  if (contentType === PPTX_CONTENT_TYPE) return "pptx";
  return null;
}

/** 图片与 HTML 上限 4 MiB;PPTX(常含截图与媒体)上限 20 MiB。配套 endpoint.ts 的 30 MiB bodyLimit。 */
export const MAX_IMAGE_OR_HTML_BYTES = 4 * 1024 * 1024;
export const MAX_PPTX_BYTES = 20 * 1024 * 1024;

/** PPTX 防解压炸弹上限:条目数 ≤ 2000、解压总字节 ≤ 100 MiB */
export const MAX_PPTX_ENTRIES = 2000;
export const MAX_PPTX_UNCOMPRESSED_BYTES = 100 * 1024 * 1024;

export function maxAssetBytesFor(contentType: string): number {
  return contentType === PPTX_CONTENT_TYPE ? MAX_PPTX_BYTES : MAX_IMAGE_OR_HTML_BYTES;
}

/** 文档附件的站内在线预览页路径;图片无独立预览页(回 null) */
export function assetPreviewUrl(
  seriesSlug: string,
  name: string,
  contentType: string,
): string | null {
  return documentKindOf(contentType) ? `/notes/${seriesSlug}/files/${name}` : null;
}

export type AssetValidationResult = { ok: true } | { ok: false; reason: string };

/** 常见二进制文件头:防止把二进制文件伪装成 text/html 上传 */
function looksLikeBinaryHeader(buf: Buffer): boolean {
  if (buf.length >= 4) {
    // ZIP (PK\x03\x04 / PK\x05\x06)
    if (buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05)) return true;
    // PDF (%PDF)
    if (buf.subarray(0, 4).toString("latin1") === "%PDF") return true;
    // ELF (\x7fELF)
    if (buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) return true;
    // WEBP (RIFF....WEBP)
    if (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString("latin1") === "RIFF" &&
      buf.subarray(8, 12).toString("latin1") === "WEBP"
    ) {
      return true;
    }
  }
  // PNG
  if (buf.length >= 8 && buf.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return true;
  // JPEG
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  // GIF
  if (
    buf.length >= 6 &&
    (buf.subarray(0, 6).toString("latin1") === "GIF87a" ||
      buf.subarray(0, 6).toString("latin1") === "GIF89a")
  ) {
    return true;
  }
  return false;
}

function validateHtmlBytes(buf: Buffer): AssetValidationResult {
  if (buf.length === 0) return { ok: false, reason: "HTML 内容为空" };
  if (looksLikeBinaryHeader(buf)) {
    return { ok: false, reason: "文件头为二进制格式,与 text/html 不符" };
  }
  if (buf.includes(0x00)) {
    return { ok: false, reason: "HTML 内容含 NUL 字节,疑似二进制文件" };
  }
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(buf);
    if (text.trim().length === 0) {
      return { ok: false, reason: "HTML 内容仅含空白字符" };
    }
  } catch {
    return { ok: false, reason: "HTML 文件不是合法的 UTF-8 文本" };
  }
  return { ok: true };
}

function validatePptxBytes(buf: Buffer): AssetValidationResult {
  // OOXML .pptx 必须是 ZIP 容器(Local File Header = PK\x03\x04)
  if (buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b || buf[2] !== 0x03 || buf[3] !== 0x04) {
    return { ok: false, reason: "文件头不是合法的 ZIP/PPTX 格式" };
  }

  let entryCount = 0;
  let declaredTotal = 0;
  let hasContentTypes = false;
  let hasPresentation = false;
  let bombReason: string | null = null;

  try {
    // 借 fflate.unzipSync 的 filter 在**解压任何条目之前**先扫全部中央目录元信息:
    // 只读名字与 originalSize、一律回 false 不真正分配解压缓冲 —— 既验证 ZIP 结构合法性、
    // 必含 OOXML 文件,又在解压炸弹分配内存之前直接挡住。
    unzipSync(buf, {
      filter(file) {
        entryCount += 1;
        if (entryCount > MAX_PPTX_ENTRIES) {
          bombReason = `PPTX 条目数超过 ${MAX_PPTX_ENTRIES} 上限`;
          return false;
        }
        declaredTotal += file.originalSize;
        if (declaredTotal > MAX_PPTX_UNCOMPRESSED_BYTES) {
          bombReason = `PPTX 解压后体积超过 ${MAX_PPTX_UNCOMPRESSED_BYTES} 字节上限`;
          return false;
        }
        if (file.name === "[Content_Types].xml") hasContentTypes = true;
        if (file.name === "ppt/presentation.xml") hasPresentation = true;
        return false;
      },
    });
  } catch {
    return { ok: false, reason: "PPTX ZIP 结构损坏或无法解析" };
  }

  if (bombReason) return { ok: false, reason: bombReason };
  if (!hasContentTypes || !hasPresentation) {
    return {
      ok: false,
      reason: "文件不是有效的 PPTX 演示文稿(缺少 [Content_Types].xml 或 ppt/presentation.xml)",
    };
  }
  return { ok: true };
}

/** 校验上传的字节内容与声明的 contentType 是否一致 */
export function validateNotesAssetBytes(
  contentType: string,
  bytes: Uint8Array,
): AssetValidationResult {
  const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  if (contentType === HTML_CONTENT_TYPE) return validateHtmlBytes(buf);
  if (contentType === PPTX_CONTENT_TYPE) return validatePptxBytes(buf);
  if (!magicMatches(contentType, buf)) {
    return { ok: false, reason: `文件头与 contentType ${contentType} 不符` };
  }
  return { ok: true };
}
