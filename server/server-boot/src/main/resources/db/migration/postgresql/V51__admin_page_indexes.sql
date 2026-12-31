-- 与后台列表及导出共用的默认排序一致，时间相同的记录由主键确定顺序。
CREATE INDEX idx_kitchen_user_page ON kitchen_user (create_time DESC, id DESC);
CREATE INDEX idx_kitchen_page ON kitchen (last_modify_time DESC, id DESC);
CREATE INDEX idx_kitchen_order_page ON kitchen_order (create_time DESC, id DESC);
CREATE INDEX idx_kitchen_binding_page ON kitchen_binding (applied_at DESC, id DESC);
CREATE INDEX idx_kitchen_comment_page ON kitchen_comment (create_time DESC, id DESC);
CREATE INDEX idx_dish_admin_page ON dish (sort_order, last_modify_time DESC, id DESC)
    WHERE is_template = FALSE;
