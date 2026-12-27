-- 兼容迁移历史已到 V41、但实际缺少原料表的数据库。正常升级保留已有表和原料。
DO $$
BEGIN
    IF to_regclass('kitchen_ingredient') IS NULL AND EXISTS (
        SELECT 1 FROM pg_catalog.pg_class
        WHERE relname = 'kitchen_ingredient' AND relkind IN ('r', 'p')
    ) THEN
        -- 其他 schema 已有原料表时，先排查连接配置，避免创建空表遮蔽已有数据。
        RAISE EXCEPTION 'kitchen_ingredient exists outside search_path; check database schema and search_path';
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS kitchen_ingredient (
    id               BIGINT PRIMARY KEY,
    kitchen_id       BIGINT NOT NULL REFERENCES kitchen(id),
    name             VARCHAR(64) NOT NULL,
    category         VARCHAR(24) NOT NULL,
    unit             VARCHAR(16) NOT NULL,
    processing       VARCHAR(200) NOT NULL DEFAULT '',
    create_time      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_modify_time TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_kitchen_ingredient_name
    ON kitchen_ingredient(kitchen_id, lower(name));
