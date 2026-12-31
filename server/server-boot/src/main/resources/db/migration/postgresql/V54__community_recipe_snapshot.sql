-- 旧动态及仅关联菜名的动态不公开做法，不从当前菜谱回填。
ALTER TABLE community_post ADD COLUMN recipe_snapshot TEXT;
