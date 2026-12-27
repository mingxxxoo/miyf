-- 保留旧外键与历史归属，不复制或改写菜品、任务及其快照。
-- 原始菜品与任务迁移已经创建按厨房过滤的组合索引。
COMMENT ON COLUMN sys_perm_group.scope IS '权限域：PERSONAL / KITCHEN / SUPER';
COMMENT ON COLUMN sys_role.data_scope IS '个人数据 SELF 或平台数据 ALL。厨房成员关系独立校验。';
UPDATE sys_menu SET visible=false WHERE path IN ('/iam/org-units','/system/org-units');
UPDATE sys_role SET data_scope='SELF' WHERE data_scope IN ('ORG','ORG_CHILD');
