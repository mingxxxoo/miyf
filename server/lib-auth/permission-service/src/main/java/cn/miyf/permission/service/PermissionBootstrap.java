package cn.miyf.permission.service;

import cn.miyf.auth.bean.entity.SysUserEntity;
import cn.miyf.auth.bean.entity.SysUserRoleEntity;
import cn.miyf.auth.repository.mapper.SysUserMapper;
import cn.miyf.auth.repository.mapper.SysUserRoleMapper;
import cn.miyf.auth.security.MiyfPermission;
import cn.miyf.auth.security.PlatformRoles;
import cn.miyf.auth.security.PopedomGroup;
import cn.miyf.auth.security.PopedomRole;
import cn.miyf.auth.security.PopedomRoleType;
import cn.miyf.auth.security.PopedomRoles;
import cn.miyf.auth.security.PopedomScope;
import cn.miyf.common.id.SnowflakeIdGenerator;
import cn.miyf.permission.bean.entity.SysPermGroupEntity;
import cn.miyf.permission.bean.entity.SysPermGroupItemEntity;
import cn.miyf.permission.bean.entity.SysPermissionEntity;
import cn.miyf.permission.bean.entity.SysRoleEntity;
import cn.miyf.permission.bean.entity.SysRolePermGroupEntity;
import cn.miyf.permission.repository.mapper.SysPermGroupItemMapper;
import cn.miyf.permission.repository.mapper.SysPermGroupMapper;
import cn.miyf.permission.repository.mapper.SysPermissionMapper;
import cn.miyf.permission.repository.mapper.SysRoleMapper;
import cn.miyf.permission.repository.mapper.SysRolePermGroupMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.aop.support.AopUtils;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.ApplicationContext;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.core.annotation.AnnotationUtils;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Controller;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.ClassUtils;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.RestController;

import java.lang.reflect.Method;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * 按注解刷新接口权限树和内置权限组。保留用户授权、自定义角色及权限组，
 * 自定义组按接口权限码恢复，避免扫描顺序变化造成错授。
 *
 * @author XieMingJie
 * @since 2026-09-05
 * @history 1.00 2026-09-05 XieMingJie Created.
 */
@Component
@Slf4j
@RequiredArgsConstructor
public class PermissionBootstrap implements ApplicationRunner {

    private static final long SEED_ADMIN_ID = 30001L;
    private static final long SUPER_ADMIN_ROLE_ID = 20001L;
    private static final long ADMIN_USER_ROLE_ID = 40001L;

    private final ApplicationContext applicationContext;
    private final SnowflakeIdGenerator snowflakeIdGenerator;
    private final SysPermissionMapper permissionMapper;
    private final SysPermGroupMapper permGroupMapper;
    private final SysPermGroupItemMapper permGroupItemMapper;
    private final SysRoleMapper roleMapper;
    private final SysRolePermGroupMapper rolePermGroupMapper;
    private final SysUserMapper userMapper;
    private final SysUserRoleMapper userRoleMapper;

    /**
     * 在同一事务中同步内置定义，用户默认角色仅在创建账号时授予。
     *
     * @param args 启动参数
     * @history 1.00 2026-09-05 XieMingJie Created.
     */
    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        Instant now = Instant.now();

        List<PopedomRole> roleDefs = scanRoleDefinitions();
        List<ApiSpec> apiSpecs = scanApiSpecs();
        Map<String, PopedomGroup> groupsByCode = collectGroups(apiSpecs);
        if (apiSpecs.isEmpty() || roleDefs.isEmpty()) {
            throw new IllegalStateException("未扫描到权限或角色，停止刷新授权");
        }
        Map<String, Set<Long>> customGroups = customGroupsByPermission();
        Map<String, Long> roleIdByCode = rebuildRoles(roleDefs, now);
        Map<String, Long> groupIdByCode = rebuildGroups(groupsByCode, now);
        permGroupItemMapper.delete(Wrappers.lambdaQuery());
        permissionMapper.delete(Wrappers.lambdaQuery());
        rebuildPermissions(apiSpecs, groupIdByCode, customGroups, now);
        permissionMapper.applyDisplay(null);
        bindRolesToGroups(groupsByCode, roleIdByCode, groupIdByCode, now);
        bindAllGroupsToSuperAdmin(roleIdByCode, groupIdByCode.values(), now);
        rebindSeedAdmin(roleIdByCode, now);

        log.info("Permission rebuild done: roles={}, groups={}, apis={}",
                roleIdByCode.size(), groupIdByCode.size(), apiSpecs.size());
    }

    /**
     * 手工创建的权限组没有注解域。只保存其 API 权限码，已下线的接口不会恢复。
     */
    private Map<String, Set<Long>> customGroupsByPermission() {
        List<Long> ids = permGroupMapper.selectList(Wrappers.<SysPermGroupEntity>lambdaQuery()
                .isNull(SysPermGroupEntity::getScope)).stream().map(SysPermGroupEntity::getId).toList();
        if (ids.isEmpty()) {
            return Map.of();
        }
        Map<Long, String> codes = new HashMap<>();
        for (SysPermissionEntity api : permissionMapper.selectList(Wrappers.<SysPermissionEntity>lambdaQuery()
                .eq(SysPermissionEntity::getNodeType, "API"))) {
            codes.put(api.getId(), api.getCode());
        }
        Map<String, Set<Long>> groups = new HashMap<>();
        for (SysPermGroupItemEntity item : permGroupItemMapper.selectByGroupIds(ids)) {
            String code = codes.get(item.getPermissionId());
            if (code != null) {
                groups.computeIfAbsent(code, ignored -> new HashSet<>()).add(item.getGroupId());
            }
        }
        return groups;
    }

    private List<PopedomRole> scanRoleDefinitions() {
        Map<String, PopedomRole> byCode = new LinkedHashMap<>();
        for (String beanName : applicationContext.getBeanDefinitionNames()) {
            Object bean;
            try {
                bean = applicationContext.getBean(beanName);
            } catch (Exception ex) {
                continue;
            }
            Class<?> type = ClassUtils.getUserClass(AopUtils.getTargetClass(bean));
            PopedomRoles multi = AnnotationUtils.findAnnotation(type, PopedomRoles.class);
            if (multi != null) {
                for (PopedomRole role : multi.value()) {
                    putRoleDef(byCode, role);
                }
            }
            PopedomRole single = AnnotationUtils.findAnnotation(type, PopedomRole.class);
            if (single != null) {
                putRoleDef(byCode, single);
            }
        }
        return new ArrayList<>(byCode.values());
    }

    private static void putRoleDef(Map<String, PopedomRole> byCode, PopedomRole role) {
        if (role == null || !StringUtils.hasText(role.code())) {
            return;
        }
        byCode.putIfAbsent(role.code().trim(), role);
    }

    private List<ApiSpec> scanApiSpecs() {
        List<ApiSpec> specs = new ArrayList<>();
        Set<String> seenCodes = new HashSet<>();
        for (String beanName : applicationContext.getBeanDefinitionNames()) {
            Object bean;
            try {
                bean = applicationContext.getBean(beanName);
            } catch (Exception ex) {
                continue;
            }
            Class<?> userClass = ClassUtils.getUserClass(AopUtils.getTargetClass(bean));
            if (!isController(userClass)) {
                continue;
            }
            PopedomGroup popedom = AnnotationUtils.findAnnotation(userClass, PopedomGroup.class);
            if (popedom == null) {
                continue;
            }
            Tag tag = AnnotationUtils.findAnnotation(userClass, Tag.class);
            String bizLabel = resolveBizLabel(userClass, tag);
            for (Method method : userClass.getDeclaredMethods()) {
                Set<MiyfPermission> permissionSet =
                        AnnotatedElementUtils.getMergedRepeatableAnnotations(method, MiyfPermission.class);
                for (MiyfPermission meta : permissionSet) {
                    if (meta == null || !StringUtils.hasText(meta.code())) {
                        continue;
                    }
                    String code = meta.code().trim();
                    if (!seenCodes.add(code)) {
                        continue;
                    }
                    String apiName = resolveApiName(meta, method);
                    specs.add(new ApiSpec(popedom, meta, bizLabel, apiName));
                }
            }
        }
        return specs;
    }

    private static Map<String, PopedomGroup> collectGroups(List<ApiSpec> apiSpecs) {
        Map<String, PopedomGroup> map = new LinkedHashMap<>();
        for (ApiSpec spec : apiSpecs) {
            PopedomGroup group = spec.popedom();
            map.putIfAbsent(group.value().trim(), group);
        }
        return map;
    }

    private Map<String, Long> rebuildRoles(List<PopedomRole> roleDefs, Instant now) {
        Map<String, Long> roleIdByCode = new HashMap<>();
        List<SysRoleEntity> existingRoles = roleMapper.selectList(Wrappers.lambdaQuery());
        for (PopedomRole def : roleDefs) {
            String code = def.code().trim();
            String product = StringUtils.hasText(def.product()) ? def.product().trim() : "system";
            SysRoleEntity existing = existingRoles.stream()
                    .filter(r -> product.equals(r.getProduct()) && code.equals(r.getCode()))
                    .findFirst().orElse(null);
            if (existing != null) {
                if (PlatformRoles.SUPER_ADMIN.equals(code) && existing.getId() != SUPER_ADMIN_ROLE_ID) {
                    throw new IllegalStateException("系统管理员角色编号冲突");
                }
                roleIdByCode.put(code, existing.getId());
                continue;
            }
            long id = PlatformRoles.SUPER_ADMIN.equals(code) ? SUPER_ADMIN_ROLE_ID : snowflakeIdGenerator.nextId();
            SysRoleEntity role = new SysRoleEntity()
                    .setCode(code)
                    .setName(def.name().trim())
                    .setDescription(StringUtils.hasText(def.description()) ? def.description().trim() : null)
                    .setIsDefault(def.type() == PopedomRoleType.DEFAULT && existingRoles.stream()
                            .noneMatch(r -> product.equals(r.getProduct()) && Boolean.TRUE.equals(r.getIsDefault())))
                    .setProduct(product)
                    // 厨房权限由业务层按当前成员关系单独校验。
                    .setDataScope(resolveDataScope(def.type()));
            role.setId(id);
            role.setCreateTime(now);
            role.setLastModifyTime(now);
            roleMapper.insert(role);
            roleIdByCode.put(code, id);
        }
        // 确保超管角色一定存在（即使未扫到定义）
        if (!roleIdByCode.containsKey(PlatformRoles.SUPER_ADMIN)) {
            SysRoleEntity superAdmin = new SysRoleEntity()
                    .setCode(PlatformRoles.SUPER_ADMIN)
                    .setName("系统管理员")
                    .setDescription("系统管理员管理全平台")
                    .setIsDefault(false)
                    .setDataScope("ALL");
            superAdmin.setId(SUPER_ADMIN_ROLE_ID);
            superAdmin.setCreateTime(now);
            superAdmin.setLastModifyTime(now);
            roleMapper.insert(superAdmin);
            roleIdByCode.put(PlatformRoles.SUPER_ADMIN, SUPER_ADMIN_ROLE_ID);
        }
        return roleIdByCode;
    }

    private Map<String, Long> rebuildGroups(Map<String, PopedomGroup> groupsByCode, Instant now) {
        Map<String, Long> groupIdByCode = new HashMap<>();
        for (PopedomGroup group : groupsByCode.values()) {
            String code = group.value().trim();
            long id = Long.parseLong(code);
            SysPermGroupEntity entity = new SysPermGroupEntity()
                    .setCode(code)
                    .setName(resolveGroupDisplayName(group))
                    .setProduct(StringUtils.hasText(group.product()) ? group.product().trim() : null)
                    .setScope(group.scope().name())
                    .setSortOrder(group.sort());
            entity.setId(id);
            entity.setLastModifyTime(now);
            if (permGroupMapper.selectById(id) == null) {
                entity.setCreateTime(now);
                permGroupMapper.insert(entity);
            } else {
                permGroupMapper.updateById(entity);
            }
            groupIdByCode.put(code, id);
        }
        return groupIdByCode;
    }

    private void rebuildPermissions(List<ApiSpec> apiSpecs,
                                    Map<String, Long> groupIdByCode,
                                    Map<String, Set<Long>> customGroups,
                                    Instant now) {
        Map<String, AtomicInteger> bizSeqByGroup = new HashMap<>();
        Map<String, AtomicInteger> apiSeqByGroup = new HashMap<>();
        Map<String, Long> scopeRootIdByGroup = new HashMap<>();
        Map<String, Long> bizNodeIdByKey = new HashMap<>();

        for (ApiSpec spec : apiSpecs) {
            PopedomGroup group = spec.popedom();
            String groupCode = group.value().trim();
            Long groupId = groupIdByCode.get(groupCode);
            if (groupId == null) {
                continue;
            }
            PopedomScope scope = group.scope();
            String scopeLabel = scope.getLabel();

            Long rootId = scopeRootIdByGroup.computeIfAbsent(groupCode, gc ->
                    insertTreeNode(gc, 0, "ROOT",
                            treeCode(gc, "scope"),
                            scopeLabel,
                            scopeLabel,
                            null,
                            group.product(),
                            0,
                            now));

            String bizKey = groupCode + "|" + spec.bizLabel();
            Long bizId = bizNodeIdByKey.get(bizKey);
            if (bizId == null) {
                int bizSeq = bizSeqByGroup.computeIfAbsent(groupCode, k -> new AtomicInteger(100)).getAndIncrement();
                String bizTreeName = scopeLabel + "-" + spec.bizLabel();
                bizId = insertTreeNode(groupCode, bizSeq, "BIZ",
                        treeCode(groupCode, "biz:" + spec.bizLabel()),
                        spec.bizLabel(),
                        bizTreeName,
                        rootId,
                        group.product(),
                        bizSeq,
                        now);
                bizNodeIdByKey.put(bizKey, bizId);
            }

            int apiSeq = apiSeqByGroup.computeIfAbsent(groupCode, k -> new AtomicInteger(10000)).getAndIncrement();
            String apiTreeName = scopeLabel + "-" + spec.bizLabel() + "-" + spec.apiName();
            long apiId = insertApiLeaf(groupCode, apiSeq, spec.meta().code().trim(), spec.apiName(),
                    apiTreeName, bizId, group.product(), now);

            bindPermission(groupId, apiId, now);
            for (Long customId : customGroups.getOrDefault(spec.meta().code().trim(), Set.of())) {
                if (!groupIdByCode.containsValue(customId)) {
                    bindPermission(customId, apiId, now);
                }
            }
        }
    }

    private void bindPermission(Long groupId, long apiId, Instant now) {
        SysPermGroupItemEntity item = new SysPermGroupItemEntity()
                .setGroupId(groupId).setPermissionId(apiId);
        item.setId(snowflakeIdGenerator.nextId());
        item.setCreateTime(now);
        permGroupItemMapper.insert(item);
    }

    private long insertTreeNode(String groupCode,
                                int seq,
                                String nodeType,
                                String code,
                                String name,
                                String treeName,
                                Long parentId,
                                String product,
                                int sortOrder,
                                Instant now) {
        String permNo = formatPermNo(groupCode, seq);
        long id = parsePermId(permNo);
        SysPermissionEntity node = new SysPermissionEntity()
                .setCode(code)
                .setName(name)
                .setGroupCode(groupCode)
                .setPermNo(permNo)
                .setParentId(parentId)
                .setProduct(product)
                .setTreeName(treeName)
                .setNodeType(nodeType)
                .setSortOrder(sortOrder);
        node.setId(id);
        node.setCreateTime(now);
        node.setLastModifyTime(now);
        permissionMapper.insert(node);
        return id;
    }

    private long insertApiLeaf(String groupCode,
                               int seq,
                               String code,
                               String name,
                               String treeName,
                               Long parentId,
                               String product,
                               Instant now) {
        String permNo = formatPermNo(groupCode, seq);
        long id = parsePermId(permNo);
        SysPermissionEntity api = new SysPermissionEntity()
                .setCode(code)
                .setName(name)
                .setGroupCode(groupCode)
                .setPermNo(permNo)
                .setParentId(parentId)
                .setProduct(product)
                .setTreeName(treeName)
                .setNodeType("API")
                .setSortOrder(seq);
        api.setId(id);
        api.setCreateTime(now);
        api.setLastModifyTime(now);
        permissionMapper.insert(api);
        return id;
    }

    private void bindRolesToGroups(Map<String, PopedomGroup> groupsByCode,
                                   Map<String, Long> roleIdByCode,
                                   Map<String, Long> groupIdByCode,
                                   Instant now) {
        for (Map.Entry<String, PopedomGroup> entry : groupsByCode.entrySet()) {
            Long groupId = groupIdByCode.get(entry.getKey());
            if (groupId == null) {
                continue;
            }
            for (String roleCode : entry.getValue().roles()) {
                if (!StringUtils.hasText(roleCode)) {
                    continue;
                }
                Long roleId = roleIdByCode.get(roleCode.trim());
                if (roleId == null) {
                    log.warn("Role code {} declared on group {} not found in role definitions", roleCode, entry.getKey());
                    continue;
                }
                insertRoleGroupBind(roleId, groupId, now);
            }
        }
    }

    /**
     * 超管角色绑定当前全部权限组（配置类型 SUPER，而非名称字符串）。
     */
    private void bindAllGroupsToSuperAdmin(Map<String, Long> roleIdByCode,
                                           Iterable<Long> groupIds,
                                           Instant now) {
        Long superRoleId = roleIdByCode.get(PlatformRoles.SUPER_ADMIN);
        if (superRoleId == null) {
            log.warn("SUPER_ADMIN role missing after rebuild");
            return;
        }
        for (Long groupId : groupIds) {
            insertRoleGroupBind(superRoleId, groupId, now);
        }
    }

    private void insertRoleGroupBind(Long roleId, Long groupId, Instant now) {
        if (rolePermGroupMapper.selectByRoleAndGroup(roleId, groupId) != null) {
            return;
        }
        SysRolePermGroupEntity bind = new SysRolePermGroupEntity()
                .setRoleId(roleId)
                .setGroupId(groupId);
        bind.setId(snowflakeIdGenerator.nextId());
        bind.setCreateTime(now);
        rolePermGroupMapper.insert(bind);
    }

    private void rebindSeedAdmin(Map<String, Long> roleIdByCode, Instant now) {
        // 种子账号可能已改名，不能把同名新账号自动提升为系统管理员。
        SysUserEntity admin = userMapper.selectById(SEED_ADMIN_ID);
        Long superRoleId = roleIdByCode.get(PlatformRoles.SUPER_ADMIN);
        if (admin == null || superRoleId == null) {
            log.warn("Skip admin rebind: adminUser={}, superRoleId={}", admin != null, superRoleId);
            return;
        }
        if (userRoleMapper.selectCount(Wrappers.<SysUserRoleEntity>lambdaQuery()
                .eq(SysUserRoleEntity::getUserId, admin.getId())
                .eq(SysUserRoleEntity::getRoleId, superRoleId)) > 0) {
            return;
        }
        SysUserRoleEntity bind = new SysUserRoleEntity()
                .setUserId(admin.getId())
                .setRoleId(superRoleId);
        bind.setId(ADMIN_USER_ROLE_ID);
        bind.setCreateTime(now);
        userRoleMapper.insert(bind);
    }


    /**
     * 仅系统管理员具有全平台范围，厨房协作不扩展个人数据范围。
     *
     * @param type 角色类型
     * @return 数据范围码
     * @history 1.00 2026-09-10 XieMingJie Created.
     */
    private static String resolveDataScope(PopedomRoleType type) {
        if (type == PopedomRoleType.SUPER) {
            return "ALL";
        }
        return "SELF";
    }

    private static String resolveGroupDisplayName(PopedomGroup group) {
        if (StringUtils.hasText(group.name())) {
            return group.name().trim();
        }
        return group.scope().getLabel() + "-" + group.service().trim();
    }

    private static String resolveBizLabel(Class<?> userClass, Tag tag) {
        if (tag != null && StringUtils.hasText(tag.name())) {
            return tag.name().trim();
        }
        String simple = userClass.getSimpleName();
        return simple.replace("Controller", "").replace("Admin", "");
    }

    private static String resolveApiName(MiyfPermission meta, Method method) {
        if (StringUtils.hasText(meta.name())) {
            return meta.name().trim();
        }
        Operation operation = AnnotationUtils.findAnnotation(method, Operation.class);
        if (operation != null && StringUtils.hasText(operation.summary())) {
            return operation.summary().trim();
        }
        return meta.code().trim();
    }

    private static boolean isController(Class<?> type) {
        return AnnotationUtils.findAnnotation(type, RestController.class) != null
                || AnnotationUtils.findAnnotation(type, Controller.class) != null;
    }

    private static String treeCode(String groupCode, String suffix) {
        return "tree:" + groupCode + ":" + suffix;
    }

    private static String formatPermNo(String groupCode, int seq) {
        return groupCode + String.format("%08d", seq);
    }

    private static long parsePermId(String permNo) {
        return Long.parseLong(permNo);
    }

    private record ApiSpec(PopedomGroup popedom, MiyfPermission meta, String bizLabel, String apiName) {
    }
}
