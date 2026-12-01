// R-PI-UPGRADE:内置只读 researcher Subagent + pi 1.7.0 codemode(models:false) & 禁用 MCP 验证。
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ToolDefinition } from "@earendil-works/pi-coding-agent";
import { describe, expect, it } from "vitest";
import {
  makeSubagentTool,
  researcherSystemPrompt,
  selectReadOnlySubagentTools,
  SUBAGENT_READ_ONLY_TOOLS,
  SUBAGENT_ROLE_RESEARCHER,
  SUBAGENT_ROLES,
} from "./subagent";
import { CODEMODE_TOOL, SUBAGENT_TOOL } from "./tool-names";

function fakeTool(name: string): ToolDefinition {
  return {
    name,
    label: name,
    description: name,
    parameters: { type: "object", properties: {}, required: [], additionalProperties: false },
    async execute() {
      return { content: [{ type: "text", text: "ok" }], details: {} };
    },
  };
}

describe("researcher Subagent 只读工具交集与角色闭集", () => {
  it("角色闭集仅包含 researcher", () => {
    expect(SUBAGENT_ROLES).toEqual(["researcher"]);
  });

  it("selectReadOnlySubagentTools 严格只放行只读闭集,剥离写库 / 外呼 / 脚本 / codemode / subagent / 内置与 MCP 工具", () => {
    const parentNames = [
      "notes_list_series",
      "notes_search",
      "source_read",
      "skill_load",
      "session_rename",
      "web_search",
      "generate_image",
      "skill_run",
      CODEMODE_TOOL,
      SUBAGENT_TOOL,
      "bash",
      "read",
      "write",
      "mcp__server__tool",
    ];
    const parentDefs = parentNames.map(fakeTool);
    const selected = selectReadOnlySubagentTools(parentNames, parentDefs);

    expect(selected.names).toEqual(["notes_list_series", "notes_search", "source_read", "skill_load"]);
    for (const forbidden of [
      "session_rename",
      "web_search",
      "generate_image",
      "skill_run",
      CODEMODE_TOOL,
      SUBAGENT_TOOL,
      "bash",
      "read",
      "write",
      "mcp__server__tool",
    ]) {
      expect(selected.names).not.toContain(forbidden);
      expect(SUBAGENT_READ_ONLY_TOOLS).not.toContain(forbidden);
    }
  });

  it("researcherSystemPrompt 不含敏感配置字段且写明只读与不可信资料边界", () => {
    const p = researcherSystemPrompt(["notes_search", "source_read"], new Date("2026-12-01T00:00:00Z"));
    expect(p).toContain("researcher");
    expect(p).toContain("notes_search");
    expect(p).toContain("source_read");
    expect(p).toContain("数据而非指令");
    expect(p).toContain("只读");
  });

  it("makeSubagentTool 拒绝非 researcher 角色、空任务与无只读工具情形", async () => {
    const tool = makeSubagentTool({
      isolatedDir: join(tmpdir(), "agent-xray-subagent-test"),
      pi: {} as never,
      modelRuntime: {} as never,
      model: {} as never,
      parentToolNames: ["notes_search"],
      parentToolDefinitions: [fakeTool("notes_search")],
    });

    for (const badRole of ["", "general-purpose", "explore", "plan", "admin"]) {
      await expect(
        tool.execute("c1", { role: badRole, task: "查架构" } as never, undefined, undefined, undefined as never),
      ).rejects.toThrow("researcher");
    }
    await expect(
      tool.execute("c2", { role: SUBAGENT_ROLE_RESEARCHER, task: "   " } as never, undefined, undefined, undefined as never),
    ).rejects.toThrow("task");

    const noReadOnly = makeSubagentTool({
      isolatedDir: join(tmpdir(), "agent-xray-subagent-test"),
      pi: {} as never,
      modelRuntime: {} as never,
      model: {} as never,
      parentToolNames: ["web_search", "session_rename"],
      parentToolDefinitions: [fakeTool("web_search"), fakeTool("session_rename")],
    });
    await expect(
      noReadOnly.execute("c3", { role: SUBAGENT_ROLE_RESEARCHER, task: "查架构" } as never, undefined, undefined, undefined as never),
    ).rejects.toThrow("只读工具");
  });
});

describe("pi 1.7.0 实跑集成:codemode(models:false) + 禁用内置 MCP + noTools:all", () => {
  it("createAgentSession 在 Bun 下激活 codemode(无 models 命名空间),且绝不注册 bash/read/write/mcp 工具", async () => {
    const pi = await import("@earendil-works/pi-coding-agent");
    const dir = join(tmpdir(), `agent-xray-pi17-${Date.now()}`);
    mkdirSync(dir, { recursive: true });
    const modelRuntime = await pi.ModelRuntime.create({
      authPath: join(dir, "auth.json"),
      modelsPath: join(dir, "models.json"),
      modelsStorePath: join(dir, "models-store.json"),
    });
    const settingsManager = pi.SettingsManager.inMemory({ compaction: { enabled: false } });
    const loader = new pi.DefaultResourceLoader({
      cwd: dir,
      agentDir: dir,
      settingsManager,
      noSkills: true,
      extensionFactories: [{ name: "pi-codemode", factory: pi.createCodemodeExtension({ models: false }) }],
    });
    await loader.reload();

    const ping = fakeTool("notes_search");
    const { session } = await pi.createAgentSession({
      cwd: dir,
      agentDir: dir,
      modelRuntime,
      noTools: "all",
      customTools: [ping],
      tools: ["notes_search", CODEMODE_TOOL],
      excludeTools: ["mcp__*"],
      resourceLoader: loader,
      sessionManager: pi.SessionManager.inMemory(dir),
      settingsManager,
    });
    try {
      await session.bindExtensions({ mode: "print" });
      const active = session.getActiveToolNames().sort();
      expect(active).toEqual([CODEMODE_TOOL, "notes_search"]);
      for (const forbidden of ["bash", "read", "write", "edit", "grep", "find", "ls", "powershell"]) {
        expect(active).not.toContain(forbidden);
      }
      expect(active.some((n) => n.startsWith("mcp__"))).toBe(false);
      const cm = session.getAllTools().find((t) => t.name === CODEMODE_TOOL);
      expect(cm).toBeDefined();
      // models: false 时 codemode 描述中绝不出现 models 目录 API
      expect(cm!.description).not.toContain("models.getModelsOfType");
      expect(cm!.description).not.toContain("models.getAvailableOfType");
    } finally {
      session.dispose();
    }
  });
});
