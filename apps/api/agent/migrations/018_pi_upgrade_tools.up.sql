-- R-PI-UPGRADE:pi SDK 升至 1.7.0 后开放内置 codemode 与只读 researcher subagent(所有者裁定 2026-12-01)。
--
-- 两项均为默认开启、非高危(dangerous=FALSE):
--   - codemode:运行在 QuickJS-WASM 隔离沙箱内,强制 models:false(不泄模型目录),
--     且所有嵌套调用穿过本会话白名单与 xray-guard 守卫;绝不注册内置 MCP。
--   - subagent:仅允许 researcher 角色,子会话仅拥有父会话工具 ∩ 只读闭集
--     (notes_* / source_* / skill_load),禁写库 / 外呼 / 脚本执行 / codemode / MCP / 递归子 Agent。
--
-- 两个工具名均为 snake_case,随时可经 MCP 的 tool_config_set 单独关闭(无需发版)。
-- ON CONFLICT DO NOTHING 保证迁移幂等。
INSERT INTO tool_config (name, enabled, dangerous, note) VALUES
    ('codemode', TRUE, FALSE, 'R-PI-UPGRADE 沙箱执行组:QuickJS-WASM 沙箱编排已授权工具(models:false,禁用 MCP)'),
    ('subagent', TRUE, FALSE, 'R-PI-UPGRADE 沙箱执行组:内置只读 researcher 子 Agent(仅只读工具交集)')
ON CONFLICT (name) DO NOTHING;
