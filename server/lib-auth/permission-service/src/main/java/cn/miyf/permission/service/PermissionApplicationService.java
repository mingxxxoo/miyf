package cn.miyf.permission.service;

import cn.miyf.auth.bean.entity.SysUserEntity;
import cn.miyf.auth.bean.entity.SysUserRoleEntity;
import cn.miyf.auth.repository.mapper.SysUserMapper;
import cn.miyf.auth.repository.mapper.SysUserRoleMapper;
import cn.miyf.auth.security.AuthPrincipal;
import cn.miyf.auth.security.SecurityUtils;
import cn.miyf.common.BusinessException;
import cn.miyf.common.ErrorCode;
import cn.miyf.common.id.SnowflakeIdGenerator;
import cn.miyf.common.query.ExcelDownload;
import cn.miyf.common.tree.TreeUtils;
import cn.miyf.organization.service.DataScopeService;
import cn.miyf.permission.bean.dto.PermGroupSaveDto;
import cn.miyf.permission.bean.dto.PermissionDisplayDto;
import cn.miyf.permission.bean.dto.RoleDefaultDto;
import cn.miyf.permission.bean.dto.RoleUsersAddDto;
import cn.miyf.permission.bean.dto.SysMenuSaveDto;
import cn.miyf.permission.bean.dto.SysRoleSaveDto;
import cn.miyf.permission.bean.entity.SysMenuEntity;
import cn.miyf.permission.bean.entity.SysPermGroupEntity;
import cn.miyf.permission.bean.entity.SysPermGroupItemEntity;
import cn.miyf.permission.bean.entity.SysPermissionEntity;
import cn.miyf.permission.bean.entity.SysRoleEntity;
import cn.miyf.permission.bean.entity.SysRolePermGroupEntity;
import cn.miyf.permission.bean.vo.RoleAuthSummaryVo;
import cn.miyf.permission.bean.vo.RoleUserVo;
import cn.miyf.permission.bean.vo.SysMenuTreeVo;
import cn.miyf.permission.bean.vo.SysPermGroupVo;
import cn.miyf.permission.bean.vo.SysPermissionTreeVo;
import cn.miyf.permission.bean.vo.SysRoleVo;
import cn.miyf.permission.repository.mapper.SysMenuMapper;
import cn.miyf.permission.repository.mapper.SysPermGroupItemMapper;
import cn.miyf.permission.repository.mapper.SysPermGroupMapper;
import cn.miyf.permission.repository.mapper.SysPermissionMapper;
import cn.miyf.permission.repository.mapper.SysRoleMapper;
import cn.miyf.permission.repository.mapper.SysRolePermGroupMapper;
import cn.miyf.service.BaseApplicationService;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.io.IOException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * 权限域应用服务：菜单、角色、权限组、权限点、当前用户菜单树。
 *
 * @author XieMingJie
 * @since 2026-09-06
 */
@Service
@RequiredArgsConstructor
public class PermissionApplicationService extends BaseApplicationService {

    private final SysMenuMapper menuMapper;
    private final SysRoleMapper roleMapper;
    private final SysPermissionMapper permissionMapper;
    private final SysPermGroupMapper permGroupMapper;
    private final SysPermGroupItemMapper permGroupItemMapper;
    private final SysRolePermGroupMapper rolePermGroupMapper;
    private final SysUserMapper userMapper;
    private final SysUserRoleMapper userRoleMapper;
    private final SnowflakeIdGenerator snowflakeIdGenerator;
    private final DataScopeService dataScopeService;

    /**
     * 当前用户可见菜单树（自原 IamApplicationService 拆出）。
     *
     * @return 菜单树
     * @history 1.00 2026-09-05 XieMingJie Created.
     */
    public List<SysMenuTreeVo> currentUserMenus() {
        AuthPrincipal principal = SecurityUtils.requireAdmin();
        Set<String> codes = new HashSet<>(principal.getPermissions());
        List<SysMenuEntity> all = menuMapper.selectVisibleMenus();
        List<SysMenuTreeVo> roots = buildMenuTree(all);
        return filterMenuTree(roots, codes);
    }

    private List<SysMenuTreeVo> filterMenuTree(List<SysMenuTreeVo> nodes, Set<String> codes) {
        boolean wildcard = codes.contains("*");
        List<SysMenuTreeVo> result = new ArrayList<>();
        for (SysMenuTreeVo node : nodes) {
            List<SysMenuTreeVo> children = filterMenuTree(node.getChildren(), codes);
            node.setChildren(children);
            boolean hasCode = StringUtils.hasText(node.getPermissionCode());
            if (hasCode) {
                if (wildcard || codes.contains(node.getPermissionCode())) {
                    result.add(node);
                }
            } else if ("DIR".equals(node.getMenuType())) {
                if (!children.isEmpty()) {
                    result.add(node);
                }
            } else {
                result.add(node);
            }
        }
        return result;
    }

    private SysMenuTreeVo toMenuVo(SysMenuEntity menu) {
        return new SysMenuTreeVo()
                .setId(menu.getId())
                .setParentId(menu.getParentId())
                .setName(menu.getName())
                .setPath(menu.getPath())
                .setComponent(menu.getComponent())
                .setIcon(menu.getIcon())
                .setMenuType(menu.getMenuType())
                .setPermissionCode(menu.getPermissionCode())
                .setSortOrder(menu.getSortOrder())
                .setProduct(menu.getProduct())
                .setVisible(menu.getVisible())
                .setStatus(menu.getStatus())
                .setChildren(new ArrayList<>());
    }

    /**
     * 菜单无限极树（管理端）。
     *
     * @return 菜单树根列表
     * @history 1.00 2026-09-08 XieMingJie Created.
     */
    public List<SysMenuTreeVo> listMenusTree() {
        List<SysMenuEntity> all = menuMapper.selectList(Wrappers.<SysMenuEntity>lambdaQuery()
                .orderByAsc(SysMenuEntity::getSortOrder)
                .orderByAsc(SysMenuEntity::getId));
        return buildMenuTree(all);
    }

    /**
     * 菜单平铺列表（兼容写操作与内部查询）。
     *
     * @return 菜单实体
     * @history 1.00 2026-09-08 XieMingJie Created.
     */
    public List<SysMenuEntity> listMenus() {
        return menuMapper.selectList(Wrappers.<SysMenuEntity>lambdaQuery()
                .orderByAsc(SysMenuEntity::getSortOrder)
                .orderByAsc(SysMenuEntity::getId));
    }

    /**
     * 权限点无限极树。
     *
     * @return 权限树根列表
     * @history 1.00 2026-09-08 XieMingJie Created.
     */
    public List<SysPermissionTreeVo> listPermissionsTree() {
        List<SysPermissionEntity> all = permissionMapper.selectList(Wrappers.<SysPermissionEntity>lambdaQuery()
                .orderByAsc(SysPermissionEntity::getSortOrder)
                .orderByAsc(SysPermissionEntity::getCode));
        return TreeUtils.builder(
                        SysPermissionTreeVo::getId,
                        SysPermissionTreeVo::getParentId,
                        SysPermissionTreeVo::getChildren,
                        SysPermissionTreeVo::setChildren)
                .rootWhen(pid -> pid == null)
                .sortBy(Comparator
                        .comparing(SysPermissionTreeVo::getSortOrder, Comparator.nullsLast(Integer::compareTo))
                        .thenComparing(SysPermissionTreeVo::getCode, Comparator.nullsLast(String::compareTo)))
                .buildMapped(all, this::toPermissionTreeVo);
    }

    /**
     * 权限点平铺列表。
     *
     * @return 权限点实体
     * @history 1.00 2026-09-08 XieMingJie Created.
     */
    public List<SysPermissionEntity> listPermissions() {
        return permissionMapper.selectList(Wrappers.<SysPermissionEntity>lambdaQuery()
                .orderByAsc(SysPermissionEntity::getCode));
    }

    /**
     * 按标识保存展示信息，防止重建后旧页面的编号指向其他接口。
     *
     * @param id 当前节点编号
     * @param dto 接口展示配置
     */
    @Transactional
    public void updatePermission(Long id, PermissionDisplayDto dto) {
        SysPermissionEntity node = permissionMapper.selectById(id);
        if (node == null || !"API".equals(node.getNodeType()) || !dto.getCode().equals(node.getCode())) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "接口权限无效，请刷新后重试");
        }
        dto.setName(dto.getName().strip());
        dto.setDescription(StringUtils.hasText(dto.getDescription()) ? dto.getDescription().strip() : null);
        permissionMapper.saveDisplay(dto);
        if (permissionMapper.applyDisplay(node.getCode()) != 1) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "权限层级已变化，请刷新后重试");
        }
    }

    private List<SysMenuTreeVo> buildMenuTree(List<SysMenuEntity> menus) {
        return TreeUtils.builder(
                        SysMenuTreeVo::getId,
                        SysMenuTreeVo::getParentId,
                        SysMenuTreeVo::getChildren,
                        SysMenuTreeVo::setChildren)
                .rootWhen(pid -> pid == null)
                .sortBy(Comparator
                        .comparing(SysMenuTreeVo::getSortOrder, Comparator.nullsLast(Integer::compareTo))
                        .thenComparing(SysMenuTreeVo::getId, Comparator.nullsLast(Long::compareTo)))
                .buildMapped(menus, this::toMenuVo);
    }

    private SysPermissionTreeVo toPermissionTreeVo(SysPermissionEntity entity) {
        return new SysPermissionTreeVo()
                .setId(entity.getId())
                .setParentId(entity.getParentId())
                .setCode(entity.getCode())
                .setName(entity.getName())
                .setDescription(entity.getDescription())
                .setGroupCode(entity.getGroupCode())
                .setPermNo(entity.getPermNo())
                .setProduct(entity.getProduct())
                .setTreeName(entity.getTreeName())
                .setNodeType(entity.getNodeType())
                .setSortOrder(entity.getSortOrder())
                .setChildren(new ArrayList<>());
    }

    /**
     * 角色列表。
     *
     * @param product 产品线，可空
     * @return 角色 VO
     * @history 1.00 2026-09-08 XieMingJie Created.
     */
    public List<SysRoleVo> listRoles(String product) {
        var query = Wrappers.<SysRoleEntity>lambdaQuery().orderByAsc(SysRoleEntity::getCode);
        if (StringUtils.hasText(product)) {
            query.eq(SysRoleEntity::getProduct, product.trim());
        }
        return roleMapper.selectList(query).stream().map(this::toRoleVo).toList();
    }

    /**
     * 角色授权摘要（角色数 / 去重用户数）。
     *
     * @param product 产品线，可空
     * @return 摘要
     * @history 1.00 2026-09-08 XieMingJie Created.
     */
    public RoleAuthSummaryVo authSummary(String product) {
        List<SysRoleVo> roles = listRoles(product);
        Set<Long> userIds = new HashSet<>();
        for (SysRoleVo role : roles) {
            List<SysUserRoleEntity> binds = userRoleMapper.selectList(
                    Wrappers.<SysUserRoleEntity>lambdaQuery().eq(SysUserRoleEntity::getRoleId, role.getId()));
            for (SysUserRoleEntity bind : binds) {
                userIds.add(bind.getUserId());
            }
        }
        return new RoleAuthSummaryVo().setRoleCount(roles.size()).setUserCount(userIds.size());
    }

    /**
     * 创建角色并绑定权限组。
     *
     * @param dto 请求
     * @return 角色 VO
     * @history 1.00 2026-09-08 XieMingJie Created.
     */
    @Transactional
    public SysRoleVo createRole(SysRoleSaveDto dto) {
        Instant now = Instant.now();
        SysRoleEntity entity = new SysRoleEntity()
                .setCode(dto.getCode())
                .setName(dto.getName())
                .setDescription(dto.getDescription())
                .setProduct(normalizeProduct(dto.getProduct()))
                .setDataScope(normalizeDataScope(dto.getDataScope()))
                .setIsDefault(false);
        entity.setId(snowflakeIdGenerator.nextId());
        entity.setCreateTime(now);
        entity.setLastModifyTime(now);
        roleMapper.insert(entity);
        bindRoleGroups(entity.getId(), parseIds(dto.getGroupIds()));
        return toRoleVo(entity);
    }

    /**
     * 更新角色；groupIds 非 null 时重绑权限组。
     *
     * @param id  角色 ID
     * @param dto 请求
     * @return 角色 VO
     * @history 1.00 2026-09-08 XieMingJie Created.
     */
    @Transactional
    public SysRoleVo updateRole(Long id, SysRoleSaveDto dto) {
        SysRoleEntity entity = requireRole(id);
        entity.setCode(dto.getCode());
        entity.setName(dto.getName());
        entity.setDescription(dto.getDescription());
        if (StringUtils.hasText(dto.getProduct())) {
            entity.setProduct(normalizeProduct(dto.getProduct()));
        }
        if (StringUtils.hasText(dto.getDataScope())) {
            entity.setDataScope(normalizeDataScope(dto.getDataScope()));
        }
        entity.setLastModifyTime(Instant.now());
        roleMapper.updateById(entity);
        if (dto.getGroupIds() != null) {
            bindRoleGroups(id, parseIds(dto.getGroupIds()));
        }
        return toRoleVo(entity);
    }

    /**
     * 设置/取消默认角色（同产品线仅保留一个默认）。
     *
     * @param id  角色 ID
     * @param dto 是否默认
     * @return 角色 VO
     * @history 1.00 2026-09-08 XieMingJie Created.
     */
    @Transactional
    public SysRoleVo setDefaultRole(Long id, RoleDefaultDto dto) {
        SysRoleEntity entity = requireRole(id);
        if (dto.isDefault()) {
            var defaultQuery = Wrappers.<SysRoleEntity>lambdaQuery().eq(SysRoleEntity::getIsDefault, true);
            if (StringUtils.hasText(entity.getProduct())) {
                defaultQuery.eq(SysRoleEntity::getProduct, entity.getProduct());
            }
            List<SysRoleEntity> defaults = roleMapper.selectList(defaultQuery);
            Instant now = Instant.now();
            for (SysRoleEntity other : defaults) {
                if (!Objects.equals(other.getId(), id)) {
                    other.setIsDefault(false);
                    other.setLastModifyTime(now);
                    roleMapper.updateById(other);
                }
            }
            entity.setIsDefault(true);
        } else {
            entity.setIsDefault(false);
        }
        entity.setLastModifyTime(Instant.now());
        roleMapper.updateById(entity);
        return toRoleVo(entity);
    }

    /**
     * 删除角色（级联角色-权限组与用户-角色绑定）。
     *
     * @param id 角色 ID
     * @history 1.00 2026-09-08 XieMingJie Created.
     */
    @Transactional
    public void deleteRole(Long id) {
        requireRole(id);
        rolePermGroupMapper.deleteByRoleId(id);
        userRoleMapper.delete(Wrappers.<SysUserRoleEntity>lambdaQuery().eq(SysUserRoleEntity::getRoleId, id));
        roleMapper.deleteById(id);
    }

    /**
     * 列出角色下用户（按数据范围过滤）。
     *
     * @param roleId 角色 ID
     * @return 用户列表
     * @history 1.00 2026-09-08 XieMingJie Created.
     */
    public List<RoleUserVo> listRoleUsers(Long roleId) {
        requireRole(roleId);
        AuthPrincipal principal = dataScopeService.requireAdmin();
        List<SysUserRoleEntity> binds = userRoleMapper.selectList(
                Wrappers.<SysUserRoleEntity>lambdaQuery().eq(SysUserRoleEntity::getRoleId, roleId));
        if (binds.isEmpty()) {
            return List.of();
        }
        Set<Long> userIds = binds.stream().map(SysUserRoleEntity::getUserId).collect(Collectors.toSet());
        if (userIds.isEmpty()) {
            return List.of();
        }
        return userMapper.selectList(Wrappers.<SysUserEntity>lambdaQuery().in(SysUserEntity::getId, userIds)).stream()
                .filter(u -> dataScopeService.canAccessUser(principal, u.getId(), u.getOrgUnitId()))
                .map(u -> new RoleUserVo()
                        .setId(u.getId())
                        .setUsername(u.getUsername())
                        .setNickname(u.getNickname())
                        .setStatus(u.getStatus()))
                .toList();
    }

    /**
     * 批量为角色添加用户（已存在则跳过）。
     *
     * @param roleId 角色 ID
     * @param dto    用户 ID 列表
     * @history 1.00 2026-09-08 XieMingJie Created.
     */
    @Transactional
    public void addRoleUsers(Long roleId, RoleUsersAddDto dto) {
        requireRole(roleId);
        AuthPrincipal principal = dataScopeService.requireAdmin();
        List<Long> userIds = parseIds(dto.getUserIds());
        if (userIds == null || userIds.isEmpty()) {
            return;
        }
        Instant now = Instant.now();
        for (Long userId : userIds) {
            SysUserEntity user = userMapper.selectById(userId);
            if (user == null) {
                throw new BusinessException(ErrorCode.NOT_FOUND, "用户不存在: " + userId);
            }
            dataScopeService.assertCanAccessUser(principal, user.getId(), user.getOrgUnitId());
            Long exists = userRoleMapper.selectCount(Wrappers.<SysUserRoleEntity>lambdaQuery()
                    .eq(SysUserRoleEntity::getRoleId, roleId)
                    .eq(SysUserRoleEntity::getUserId, userId));
            if (exists != null && exists > 0) {
                continue;
            }
            SysUserRoleEntity bind = new SysUserRoleEntity()
                    .setUserId(userId)
                    .setRoleId(roleId);
            bind.setId(snowflakeIdGenerator.nextId());
            bind.setCreateTime(now);
            userRoleMapper.insert(bind);
        }
    }

    /**
     * 从角色移除用户。
     *
     * @param roleId 角色 ID
     * @param userId 用户 ID
     * @history 1.00 2026-09-08 XieMingJie Created.
     */
    @Transactional
    public void removeRoleUser(Long roleId, Long userId) {
        requireRole(roleId);
        AuthPrincipal principal = dataScopeService.requireAdmin();
        SysUserEntity user = userMapper.selectById(userId);
        if (user != null) {
            dataScopeService.assertCanAccessUser(principal, user.getId(), user.getOrgUnitId());
        }
        userRoleMapper.deleteByUserIdAndRoleId(userId, roleId);
    }

    /**
     * 通过只读游标导出角色成员，每行沿用成员列表的数据范围判断。
     *
     * @param roleId 角色 ID
     * @param response 下载响应
     * @history 1.00 2026-09-08 XieMingJie Created.
     */
    @Transactional(readOnly = true)
    public void exportRoleUsers(Long roleId, HttpServletResponse response) throws IOException {
        SysRoleEntity role = requireRole(roleId);
        AuthPrincipal principal = dataScopeService.requireAdmin();
        try (var users = userMapper.scanRoleUsers(roleId)) {
            ExcelDownload.write(response, "角色成员", List.of("角色编号", "角色编码", "角色名称", "用户编号", "用户名", "昵称", "状态"),
                    users, user -> dataScopeService.canAccessUser(principal, user.getId(), user.getOrgUnitId())
                            ? List.of(roleId.toString(), role.getCode(), role.getName(), user.getId().toString(),
                            user.getUsername(), Objects.toString(user.getNickname(), ""), user.getStatus()) : null);
        }
    }

    private SysRoleVo toRoleVo(SysRoleEntity entity) {
        List<SysRolePermGroupEntity> binds = rolePermGroupMapper.selectList(
                Wrappers.<SysRolePermGroupEntity>lambdaQuery().eq(SysRolePermGroupEntity::getRoleId, entity.getId()));
        List<String> groupIds = binds.stream()
                .map(SysRolePermGroupEntity::getGroupId)
                .filter(Objects::nonNull)
                .map(String::valueOf)
                .toList();
        int userCount = userRoleMapper.countByRoleId(entity.getId());
        return new SysRoleVo()
                .setId(entity.getId())
                .setCode(entity.getCode())
                .setName(entity.getName())
                .setDescription(entity.getDescription())
                .setIsDefault(Boolean.TRUE.equals(entity.getIsDefault()))
                .setProduct(StringUtils.hasText(entity.getProduct()) ? entity.getProduct() : "system")
                .setDataScope(normalizeDataScope(entity.getDataScope()))
                .setUserCount(userCount)
                .setGroupIds(new ArrayList<>(groupIds))
                .setCreateTime(entity.getCreateTime())
                .setLastModifyTime(entity.getLastModifyTime());
    }

    private static String normalizeProduct(String product) {
        if (!StringUtils.hasText(product)) {
            return "system";
        }
        String p = product.trim().toLowerCase();
        return switch (p) {
            case "kitchen", "health", "basic", "system" -> p;
            case "iam" -> "basic";
            default -> p;
        };
    }

    private static String normalizeDataScope(String dataScope) {
        return "ALL".equalsIgnoreCase(dataScope) ? "ALL" : "SELF";
    }


    /**
     * 权限组列表。
     *
     * @return 权限组 VO
     * @history 1.00 2026-09-08 XieMingJie Created.
     */
    public List<SysPermGroupVo> listPermGroups() {
        List<SysPermGroupEntity> groups = permGroupMapper.selectList(Wrappers.<SysPermGroupEntity>lambdaQuery()
                .orderByAsc(SysPermGroupEntity::getSortOrder)
                .orderByAsc(SysPermGroupEntity::getCode));
        return toPermGroupVos(groups);
    }

    /**
     * 创建权限组并绑定权限点。
     *
     * @param dto 请求
     * @return 权限组 VO
     * @history 1.00 2026-09-08 XieMingJie Created.
     */
    @Transactional
    public SysPermGroupVo createPermGroup(PermGroupSaveDto dto) {
        dto.setCode(dto.getCode().strip());
        if (permGroupMapper.selectByCode(dto.getCode()) != null) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "权限组编码已存在");
        }
        Instant now = Instant.now();
        SysPermGroupEntity entity = new SysPermGroupEntity()
                .setCode(dto.getCode())
                .setName(dto.getName())
                .setDescription(dto.getDescription())
                .setSortOrder(dto.getSortOrder() == null ? 0 : dto.getSortOrder())
                .setProduct(StringUtils.hasText(dto.getProduct()) ? dto.getProduct().trim() : "system");
        entity.setId(snowflakeIdGenerator.nextId());
        entity.setCreateTime(now);
        entity.setLastModifyTime(now);
        domain(entity.getProduct());
        permGroupMapper.insert(entity);
        bindGroupPermissions(entity, dto);
        return toPermGroupVo(entity);
    }

    /**
     * 更新权限组；permissionIds 非 null 时重绑权限点。
     *
     * @param id  权限组 ID
     * @param dto 请求
     * @return 权限组 VO
     * @history 1.00 2026-09-08 XieMingJie Created.
     */
    @Transactional
    public SysPermGroupVo updatePermGroup(Long id, PermGroupSaveDto dto) {
        SysPermGroupEntity entity = requireEditableGroup(id);
        if (!entity.getCode().equals(dto.getCode())) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "权限组编码不可修改");
        }
        entity.setName(dto.getName());
        entity.setDescription(dto.getDescription());
        if (dto.getSortOrder() != null) {
            entity.setSortOrder(dto.getSortOrder());
        }
        if (dto.getProduct() != null) {
            if (!domain(entity.getProduct()).equals(domain(dto.getProduct()))
                    && !permGroupItemMapper.selectPermissionIdsByGroupId(id).isEmpty()) {
                throw new BusinessException(ErrorCode.BAD_REQUEST, "请先清空并保存原产品域的权限");
            }
            entity.setProduct(dto.getProduct().trim());
        }
        entity.setLastModifyTime(Instant.now());
        permGroupMapper.updateById(entity);
        if (dto.getPermissionIds() != null) {
            bindGroupPermissions(entity, dto);
        }
        return toPermGroupVo(entity);
    }

    /**
     * 删除权限组（级联角色绑定与组内权限点）。
     *
     * @param id 权限组 ID
     * @history 1.00 2026-09-08 XieMingJie Created.
     */
    @Transactional
    public void deletePermGroup(Long id) {
        requireEditableGroup(id);
        rolePermGroupMapper.deleteByGroupId(id);
        permGroupItemMapper.deleteByGroupId(id);
        permGroupMapper.deleteById(id);
    }

    private List<SysPermGroupVo> toPermGroupVos(List<SysPermGroupEntity> groups) {
        if (groups == null || groups.isEmpty()) {
            return List.of();
        }
        List<Long> groupIds = groups.stream().map(SysPermGroupEntity::getId).filter(Objects::nonNull).toList();
        Map<Long, List<String>> permIdsByGroup = new HashMap<>();
        if (!groupIds.isEmpty()) {
            List<SysPermGroupItemEntity> items = permGroupItemMapper.selectByGroupIds(groupIds);
            for (SysPermGroupItemEntity item : items) {
                if (item.getGroupId() == null || item.getPermissionId() == null) {
                    continue;
                }
                permIdsByGroup
                        .computeIfAbsent(item.getGroupId(), k -> new ArrayList<>())
                        .add(String.valueOf(item.getPermissionId()));
            }
        }
        List<SysPermGroupVo> vos = new ArrayList<>(groups.size());
        for (SysPermGroupEntity g : groups) {
            vos.add(toPermGroupVo(g, permIdsByGroup.getOrDefault(g.getId(), List.of())));
        }
        return vos;
    }

    private SysPermGroupVo toPermGroupVo(SysPermGroupEntity entity) {
        List<Long> ids = permGroupItemMapper.selectPermissionIdsByGroupId(entity.getId());
        List<String> permissionIds = ids == null
                ? List.of()
                : ids.stream().filter(Objects::nonNull).map(String::valueOf).toList();
        return toPermGroupVo(entity, permissionIds);
    }

    private SysPermGroupVo toPermGroupVo(SysPermGroupEntity entity, List<String> permissionIds) {
        return new SysPermGroupVo()
                .setId(entity.getId())
                .setCode(entity.getCode())
                .setName(entity.getName())
                .setDescription(entity.getDescription())
                .setSortOrder(entity.getSortOrder())
                .setProduct(entity.getProduct())
                .setScope(entity.getScope())
                .setPermissionIds(permissionIds == null ? new ArrayList<>() : new ArrayList<>(permissionIds))
                .setCreateTime(entity.getCreateTime())
                .setLastModifyTime(entity.getLastModifyTime());
    }

    /**
     * 创建菜单。
     *
     * @param dto 请求
     * @return 菜单实体
     * @history 1.00 2026-09-08 XieMingJie Created.
     */
    @Transactional
    public SysMenuEntity createMenu(SysMenuSaveDto dto) {
        Instant now = Instant.now();
        SysMenuEntity entity = fromMenuDto(dto);
        entity.setId(snowflakeIdGenerator.nextId());
        entity.setCreateTime(now);
        entity.setLastModifyTime(now);
        menuMapper.insert(entity);
        return entity;
    }

    /**
     * 更新菜单（校验父级不成环）。
     *
     * @param id  菜单 ID
     * @param dto 请求
     * @return 菜单实体
     * @history 1.00 2026-09-08 XieMingJie Created.
     */
    @Transactional
    public SysMenuEntity updateMenu(Long id, SysMenuSaveDto dto) {
        SysMenuEntity entity = requireMenu(id);
        Long parentId = parseId(dto.getParentId());
        assertMenuParentNotCycle(id, parentId);
        entity.setParentId(parentId);
        entity.setName(dto.getName());
        entity.setPath(dto.getPath());
        entity.setComponent(dto.getComponent());
        entity.setIcon(dto.getIcon());
        entity.setMenuType(dto.getMenuType());
        entity.setPermissionCode(dto.getPermissionCode());
        entity.setProduct(resolveMenuProduct(dto.getProduct(), parentId));
        if (dto.getSortOrder() != null) {
            entity.setSortOrder(dto.getSortOrder());
        }
        if (dto.getVisible() != null) {
            entity.setVisible(dto.getVisible());
        }
        if (StringUtils.hasText(dto.getStatus())) {
            entity.setStatus(dto.getStatus());
        }
        entity.setLastModifyTime(Instant.now());
        menuMapper.updateById(entity);
        return entity;
    }

    /**
     * 删除菜单。
     *
     * @param id 菜单 ID
     * @history 1.00 2026-09-08 XieMingJie Created.
     */
    @Transactional
    public void deleteMenu(Long id) {
        requireMenu(id);
        menuMapper.deleteById(id);
    }

    private SysRoleEntity requireRole(Long id) {
        SysRoleEntity entity = roleMapper.selectById(id);
        if (entity == null) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "角色不存在");
        }
        return entity;
    }

    private void bindRoleGroups(Long roleId, List<Long> groupIds) {
        rolePermGroupMapper.deleteByRoleId(roleId);
        if (groupIds == null) {
            return;
        }
        Instant now = Instant.now();
        for (Long groupId : groupIds) {
            SysRolePermGroupEntity bind = new SysRolePermGroupEntity()
                    .setRoleId(roleId)
                    .setGroupId(groupId);
            bind.setId(snowflakeIdGenerator.nextId());
            bind.setCreateTime(now);
            rolePermGroupMapper.insert(bind);
        }
    }

    /** 内置组由启动扫描维护，锁定手工组以串行处理切换域和授权。 */
    private SysPermGroupEntity requireEditableGroup(Long id) {
        SysPermGroupEntity group = permGroupMapper.selectForUpdate(id);
        if (group == null) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "权限组不存在");
        }
        if (group.getScope() != null) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "内置权限组只读");
        }
        return group;
    }

    /** 历史 IAM 和系统设置与基础权限共享产品域。 */
    private String domain(String product) {
        return switch (product == null ? "basic" : product.trim().toLowerCase(Locale.ROOT)) {
            case "iam", "system", "basic" -> "basic";
            case "kitchen" -> "kitchen";
            case "health" -> "health";
            default -> throw new BusinessException(ErrorCode.BAD_REQUEST, "无效产品域");
        };
    }

    private void bindGroupPermissions(SysPermGroupEntity group, PermGroupSaveDto dto) {
        List<String> ids = dto.getPermissionIds();
        if (ids == null) return;
        List<Long> permissionIds = parseIds(ids).stream().distinct().toList();
        if (permissionIds.size() != ids.size()) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "权限编号为空或重复");
        }
        if (!permissionIds.isEmpty()) {
            List<SysPermissionEntity> nodes = permissionMapper.selectByIds(permissionIds);
            String target = domain(group.getProduct());
            if (nodes.size() != permissionIds.size() || nodes.stream().anyMatch(node ->
                    !"API".equals(node.getNodeType()) || !target.equals(domain(node.getProduct())))) {
                throw new BusinessException(ErrorCode.BAD_REQUEST, "仅可分配当前产品域的有效接口权限");
            }
            // 兼容只传 ID 的旧客户端。新页面同时提交标识，以识别重启扫描后被复用的 ID。
            if (dto.getPermissionCodes() != null) {
                Map<Long, String> codes = new HashMap<>();
                nodes.forEach(node -> codes.put(node.getId(), node.getCode()));
                if (!permissionIds.stream().map(codes::get).toList().equals(dto.getPermissionCodes())) {
                    throw new BusinessException(ErrorCode.BAD_REQUEST, "权限编号已变化，请刷新列表后重新分配");
                }
            }
        }
        Long groupId = group.getId();
        permGroupItemMapper.deleteByGroupId(groupId);
        Instant now = Instant.now();
        for (Long permissionId : permissionIds) {
            SysPermGroupItemEntity item = new SysPermGroupItemEntity()
                    .setGroupId(groupId)
                    .setPermissionId(permissionId);
            item.setId(snowflakeIdGenerator.nextId());
            item.setCreateTime(now);
            permGroupItemMapper.insert(item);
        }
    }

    private SysMenuEntity requireMenu(Long id) {
        SysMenuEntity entity = menuMapper.selectById(id);
        if (entity == null) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "角色不存在");
        }
        return entity;
    }

    /**
     * 禁止将父级设为自身或子孙节点，避免菜单树成环。
     */
    private void assertMenuParentNotCycle(Long menuId, Long parentId) {
        if (parentId == null) {
            return;
        }
        if (Objects.equals(menuId, parentId)) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "父级菜单不能指向自己");
        }
        Long cursor = parentId;
        int guard = 0;
        while (cursor != null && guard++ < 1000) {
            if (Objects.equals(cursor, menuId)) {
                throw new BusinessException(ErrorCode.BAD_REQUEST, "父级菜单不能选择自身的子节点");
            }
            SysMenuEntity parent = menuMapper.selectById(cursor);
            cursor = parent == null ? null : parent.getParentId();
        }
    }

    private SysMenuEntity fromMenuDto(SysMenuSaveDto dto) {
        Long parentId = parseId(dto.getParentId());
        return new SysMenuEntity()
                .setParentId(parentId)
                .setName(dto.getName())
                .setPath(dto.getPath())
                .setComponent(dto.getComponent())
                .setIcon(dto.getIcon())
                .setMenuType(dto.getMenuType())
                .setPermissionCode(dto.getPermissionCode())
                .setProduct(resolveMenuProduct(dto.getProduct(), parentId))
                .setSortOrder(dto.getSortOrder() == null ? 0 : dto.getSortOrder())
                .setVisible(dto.getVisible() == null || dto.getVisible())
                .setStatus(StringUtils.hasText(dto.getStatus()) ? dto.getStatus() : "ENABLED");
    }

    private String resolveMenuProduct(String raw, Long parentId) {
        if (StringUtils.hasText(raw)) {
            return raw.trim().toLowerCase(Locale.ROOT);
        }
        if (parentId != null) {
            SysMenuEntity parent = menuMapper.selectById(parentId);
            if (parent != null && StringUtils.hasText(parent.getProduct())) {
                return parent.getProduct().trim().toLowerCase(Locale.ROOT);
            }
        }
        return "system";
    }

    private Long parseId(String raw) {
        if (!StringUtils.hasText(raw)) {
            return null;
        }
        try {
            return Long.valueOf(raw.trim());
        } catch (NumberFormatException ex) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "ID 格式无效: " + raw);
        }
    }

    private List<Long> parseIds(List<String> raws) {
        if (raws == null) {
            return null;
        }
        return raws.stream().map(this::parseId).filter(Objects::nonNull).toList();
    }
}
