CREATE TABLE ingredient_icon (
    icon_key VARCHAR(32) PRIMARY KEY,
    name VARCHAR(32) NOT NULL,
    category VARCHAR(24) NOT NULL,
    image_path VARCHAR(64),
    sort_order INTEGER NOT NULL DEFAULT 0,
    enabled BOOLEAN NOT NULL DEFAULT true,
    create_time TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_modify_time TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO ingredient_icon(icon_key, name, category, sort_order)
SELECT key, key, category, pos * 10 FROM (VALUES
    ('蔬菜','番茄 白菜 西兰花 黄瓜 茄子 辣椒 胡萝卜 白萝卜 土豆 洋葱 葱 姜 大蒜 蘑菇 莲藕 南瓜 豌豆'),
    ('肉蛋水产','猪肉 牛肉 鸡腿 鸡蛋 鱼 虾 螃蟹'),
    ('主食乳品','大米 面条 玉米 豆腐 牛奶 黄油'),
    ('调料','盐 糖 生抽 食用油 胡椒 番茄酱 花生酱'),
    ('水果及其他','苹果 香蕉 柠檬 葡萄 西瓜 草莓 花生 水 通用')
) groups(category, names)
CROSS JOIN LATERAL unnest(string_to_array(names,' ')) WITH ORDINALITY AS icons(key,pos);

CREATE TABLE ingredient_default (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(64) NOT NULL,
    category VARCHAR(24) NOT NULL,
    unit VARCHAR(16) NOT NULL,
    processing VARCHAR(200) NOT NULL DEFAULT '',
    icon_key VARCHAR(32) NOT NULL REFERENCES ingredient_icon(icon_key),
    enabled BOOLEAN NOT NULL DEFAULT true,
    create_time TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_modify_time TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_ingredient_default_name ON ingredient_default(lower(name));

-- 在当前事务的临时表中运行 V43 的原始种子函数。即使平台还没有厨房，也不依赖任何用户数据。
CREATE TEMP TABLE kitchen_ingredient (LIKE kitchen_ingredient INCLUDING DEFAULTS INCLUDING INDEXES) ON COMMIT DROP;
SELECT miyf_seed_kitchen_ingredients(0);
INSERT INTO ingredient_default(name, category, unit, processing, icon_key)
SELECT name, category, unit, processing, icon_key FROM pg_temp.kitchen_ingredient ORDER BY id;
DROP TABLE pg_temp.kitchen_ingredient;

-- 保留 V43 的新厨房触发器，和启用模板的事务串行化，避免同时创建时漏补。
CREATE OR REPLACE FUNCTION miyf_seed_kitchen_ingredients(target_id BIGINT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock_shared(441901);
    INSERT INTO kitchen_ingredient (id,kitchen_id,name,category,unit,processing,icon_key)
    SELECT nextval('seq_kitchen_ingredient_seed'),target_id,name,category,unit,processing,icon_key
    FROM ingredient_default WHERE enabled ORDER BY id
    ON CONFLICT (kitchen_id,lower(name)) DO NOTHING;
END $$;

CREATE FUNCTION miyf_distribute_ingredient() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.enabled AND (TG_OP = 'INSERT' OR NOT OLD.enabled OR lower(OLD.name) <> lower(NEW.name)) THEN
        PERFORM pg_advisory_xact_lock(441901);
        INSERT INTO kitchen_ingredient (id,kitchen_id,name,category,unit,processing,icon_key)
        SELECT nextval('seq_kitchen_ingredient_seed'),id,NEW.name,NEW.category,NEW.unit,NEW.processing,NEW.icon_key
        FROM kitchen
        ON CONFLICT (kitchen_id,lower(name)) DO NOTHING;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER trg_distribute_ingredient AFTER INSERT OR UPDATE ON ingredient_default
FOR EACH ROW EXECUTE FUNCTION miyf_distribute_ingredient();
