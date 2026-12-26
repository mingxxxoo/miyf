-- 原料库仅提供录入默认值，已保存的菜谱和任务保留自己的食材快照。
CREATE TABLE kitchen_ingredient (
    id               BIGINT PRIMARY KEY,
    kitchen_id       BIGINT NOT NULL REFERENCES kitchen(id),
    name             VARCHAR(64) NOT NULL,
    category         VARCHAR(24) NOT NULL,
    unit             VARCHAR(16) NOT NULL,
    processing       VARCHAR(200) NOT NULL DEFAULT '',
    create_time      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_modify_time TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX uk_kitchen_ingredient_name ON kitchen_ingredient(kitchen_id, lower(name));
