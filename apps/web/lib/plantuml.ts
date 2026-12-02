// 移植自 @agegr/pi-web@0.20.0 `lib/plantuml.ts`:
// ```plantuml / ```puml 代码块默认只展示源码,访客点击「在 plantuml.com 渲染」后
// 才把文本经 PlantUML 编码拼入 URL 并以 <img referrerPolicy="no-referrer"> 加载。
// 点击前不发起任何外部请求;超长(>6000B)不发出。

export const PLANTUML_SVG_SERVER = "https://www.plantuml.com/plantuml/svg/";
export const PLANTUML_MAX_URL_LENGTH = 6000;

export function isPlantUmlLang(lang: string | undefined): boolean {
  const normalized = (lang ?? "").trim().toLowerCase();
  return normalized === "plantuml" || normalized === "puml";
}

const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";

export function encodePlantUmlBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i];
    const b2 = bytes[i + 1] ?? 0;
    const b3 = bytes[i + 2] ?? 0;
    out +=
      ALPHABET[b1 >> 2] +
      ALPHABET[((b1 & 0x3) << 4) | (b2 >> 4)] +
      ALPHABET[((b2 & 0xf) << 2) | (b3 >> 6)] +
      ALPHABET[b3 & 0x3f];
  }
  return out;
}

export function encodePlantUmlHex(bytes: Uint8Array): string {
  let out = "~h";
  for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
  return out;
}

async function deflateRaw(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === "undefined") return null;
  try {
    const compressed = new Blob([bytes as BlobPart])
      .stream()
      .pipeThrough(new CompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(compressed).arrayBuffer());
  } catch {
    return null;
  }
}

export async function encodePlantUml(code: string): Promise<string> {
  const bytes = new TextEncoder().encode(code);
  const deflated = await deflateRaw(bytes);
  return deflated ? encodePlantUmlBase64(deflated) : encodePlantUmlHex(bytes);
}

export async function plantUmlSvgUrl(code: string): Promise<string | null> {
  const trimmed = code.trim();
  if (!trimmed) return null;
  const url = PLANTUML_SVG_SERVER + (await encodePlantUml(trimmed));
  return url.length <= PLANTUML_MAX_URL_LENGTH ? url : null;
}
