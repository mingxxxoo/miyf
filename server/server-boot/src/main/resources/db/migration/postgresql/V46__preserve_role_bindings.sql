-- V26 的内置个人角色与注解角色使用不同编码。全新安装时原位升级，保留 ID 和授权。
UPDATE sys_role r
SET code = CASE r.product WHEN 'kitchen' THEN 'KITCHEN_DEFAULT' ELSE 'HEALTH_DEFAULT' END,
    name = CASE r.product WHEN 'kitchen' THEN '厨房默认角色' ELSE '健康默认角色' END
WHERE (r.id, r.product) IN ((20010, 'kitchen'), (20011, 'health'))
  AND r.code = 'default_person'
  AND NOT EXISTS (
      SELECT 1 FROM sys_role other
      WHERE other.product = r.product AND other.code = upper(r.product) || '_DEFAULT'
  );

UPDATE sys_role SET name = '系统管理员', description = '系统管理员管理全平台'
WHERE id = 20001 AND code = 'SUPER_ADMIN' AND name = '超级管理员';
UPDATE sys_role SET name = '厨房成员', description = '厨房主人管理厨房，已绑定成员在本厨房协作'
WHERE product = 'kitchen' AND code = 'KITCHEN_ORG' AND name = '厨房单位角色';
UPDATE sys_role SET name = '历史健康角色', description = '保留历史授权记录，不再提供单位范围'
WHERE product = 'health' AND code = 'HEALTH_ORG' AND name = '健康单位角色';
