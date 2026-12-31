-- 既有评论保留为主评论，删除主评论时同时清理其回复。
ALTER TABLE community_comment ADD COLUMN parent_id BIGINT
    REFERENCES community_comment(id) ON DELETE CASCADE;
CREATE INDEX community_comment_parent_idx ON community_comment(parent_id, id);
