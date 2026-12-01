-- R-NOTES-RICH: notes_assets 新增可选展示标题列,用于系列目录页「附件与演示」与独立预览页标题。
-- 存量配图行默认空串(前端展示时回落文件名),零破坏。
-- agent_ro 角色仍对 notes_assets 无任何权限(docs/security.md §1 第 2 层)。
ALTER TABLE notes_assets
    ADD COLUMN title TEXT NOT NULL DEFAULT '';
