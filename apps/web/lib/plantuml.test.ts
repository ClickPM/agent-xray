import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { encodePlantUmlHex, isPlantUmlLang, plantUmlSvgUrl, PLANTUML_MAX_URL_LENGTH } from "./plantuml";

describe("plantuml", () => {
  it("识别 plantuml 与 puml 语言标签", () => {
    assert.equal(isPlantUmlLang("plantuml"), true);
    assert.equal(isPlantUmlLang("PUML"), true);
    assert.equal(isPlantUmlLang("mermaid"), false);
  });

  it("hex 编码输出 ~h 前缀且与 UTF-8 字节一致", () => {
    assert.equal(encodePlantUmlHex(new TextEncoder().encode("AB")), "~h4142");
  });

  it("plantUmlSvgUrl 生成官方 plantuml.com SVG URL", async () => {
    const url = await plantUmlSvgUrl("@startuml\nAlice -> Bob: Hi\n@enduml");
    assert.ok(url);
    assert.ok(url.startsWith("https://www.plantuml.com/plantuml/svg/"));
  });

  it("空源码或编码后超出长度上限返回 null", async () => {
    assert.equal(await plantUmlSvgUrl("   "), null);
    let seed = 0x12345678;
    const chars: string[] = [];
    for (let i = 0; i < PLANTUML_MAX_URL_LENGTH * 2; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      chars.push(String.fromCharCode(33 + (seed % 94)));
    }
    assert.equal(await plantUmlSvgUrl(chars.join("")), null);
  });
});
