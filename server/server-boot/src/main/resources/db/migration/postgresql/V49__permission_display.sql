-- 接口编号随扫描顺序变化，展示配置使用稳定的权限标识关联。
CREATE TABLE sys_permission_display (
    code VARCHAR(128) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    description VARCHAR(255),
    sort_order INTEGER NOT NULL,
    create_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_modify_time TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
