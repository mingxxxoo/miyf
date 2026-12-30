-- 圈子跨厨房共享，只保留发布时的菜名，不向其他厨房开放菜谱。
CREATE TABLE community_post (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL,
    content VARCHAR(1000) NOT NULL,
    image_ids VARCHAR(200) NOT NULL,
    dish_id BIGINT,
    dish_name TEXT,
    create_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_modify_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (content <> '' OR image_ids <> '' OR dish_id IS NOT NULL)
);

CREATE TABLE community_like (
    post_id BIGINT NOT NULL REFERENCES community_post(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL,
    create_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_modify_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (post_id, user_id)
);

CREATE TABLE community_comment (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    post_id BIGINT NOT NULL REFERENCES community_post(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL,
    content VARCHAR(300) NOT NULL CHECK (content <> ''),
    create_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_modify_time TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX community_comment_post_idx ON community_comment(post_id, id);
