-- 历史 NORMAL、HIDDEN 均已处理，保留原可见性和评分。
ALTER TABLE kitchen_comment DROP CONSTRAINT ck_kitchen_comment_status;
ALTER TABLE kitchen_comment ADD CONSTRAINT ck_kitchen_comment_status
    CHECK (status IN ('PENDING', 'NORMAL', 'HIDDEN'));
ALTER TABLE kitchen_comment ALTER COLUMN status SET DEFAULT 'PENDING';
CREATE INDEX idx_comment_review ON kitchen_comment(status, create_time DESC);

ALTER TABLE sys_dict_type ADD COLUMN application VARCHAR(32) NOT NULL DEFAULT 'globe';
ALTER TABLE sys_dict_type DROP CONSTRAINT uk_sys_dict_type_code;
ALTER TABLE sys_dict_type ADD CONSTRAINT uk_sys_dict_application_code UNIQUE(application, code);

-- 保留已有自定义路径，只为原厨房目录补齐缺少的菜单。
INSERT INTO sys_menu(id, parent_id, name, path, component, icon, menu_type, permission_code, sort_order, visible, product)
SELECT v.id, k.id, v.name, v.path, v.component, v.icon, 'MENU', v.permission_code, v.position, TRUE, 'kitchen'
FROM sys_menu k CROSS JOIN (VALUES
    (50102, '菜品管理', '/kitchen/dishes', 'kitchen/Dishes', 'ShopOutlined', 'kitchen:dish:list', 4),
    (50150, '基础食材', '/kitchen/ingredients', 'kitchen/Ingredients', 'AppstoreOutlined', 'kitchen:admin:ingredient:manage', 5)
) AS v(id, name, path, component, icon, permission_code, position)
WHERE k.id = 50100 AND NOT EXISTS (SELECT 1 FROM sys_menu m WHERE m.path = v.path)
ON CONFLICT DO NOTHING;
