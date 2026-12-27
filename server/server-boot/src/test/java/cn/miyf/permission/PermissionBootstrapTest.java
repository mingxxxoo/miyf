package cn.miyf.permission;

import cn.miyf.auth.repository.mapper.SysUserMapper;
import cn.miyf.auth.repository.mapper.SysUserRoleMapper;
import cn.miyf.auth.security.PlatformRoleDefinitions;
import cn.miyf.common.id.SnowflakeIdGenerator;
import cn.miyf.kitchen.controller.admin.IngredientCatalogController;
import cn.miyf.permission.bean.entity.SysPermGroupEntity;
import cn.miyf.permission.bean.entity.SysPermGroupItemEntity;
import cn.miyf.permission.bean.entity.SysPermissionEntity;
import cn.miyf.permission.bean.entity.SysRoleEntity;
import cn.miyf.permission.repository.mapper.SysPermGroupItemMapper;
import cn.miyf.permission.repository.mapper.SysPermGroupMapper;
import cn.miyf.permission.repository.mapper.SysPermissionMapper;
import cn.miyf.permission.repository.mapper.SysRoleMapper;
import cn.miyf.permission.repository.mapper.SysRolePermGroupMapper;
import cn.miyf.permission.service.PermissionBootstrap;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationContext;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.only;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** 验证接口扫描顺序变化后，手工授权仍然对应原来的权限码。 */
class PermissionBootstrapTest {
    private final ApplicationContext context = mock(ApplicationContext.class);
    private final SysPermissionMapper permissions = mock(SysPermissionMapper.class);
    private final SysPermGroupMapper groups = mock(SysPermGroupMapper.class);
    private final SysPermGroupItemMapper items = mock(SysPermGroupItemMapper.class);
    private final SysRoleMapper roles = mock(SysRoleMapper.class);
    private final SysRolePermGroupMapper grants = mock(SysRolePermGroupMapper.class);
    private final SysUserRoleMapper users = mock(SysUserRoleMapper.class);
    private final PermissionBootstrap bootstrap = new PermissionBootstrap(context, mock(SnowflakeIdGenerator.class),
            permissions, groups, items, roles, grants, mock(SysUserMapper.class), users);

    @Test
    void emptyScanDoesNotClearPermissions() {
        when(context.getBeanDefinitionNames()).thenReturn(new String[0]);
        assertThrows(IllegalStateException.class, () -> bootstrap.run(null));
        verifyNoInteractions(permissions, groups, roles, items, users, grants);
    }

    @Test
    void retainsCustomGrantsByCodeAndDropsRetiredApi() {
        when(context.getBeanDefinitionNames()).thenReturn(new String[]{"role", "catalog"});
        when(context.getBean("role")).thenReturn(new PlatformRoleDefinitions());
        when(context.getBean("catalog")).thenReturn(new IngredientCatalogController(null, null));
        SysRoleEntity admin = new SysRoleEntity().setCode("SUPER_ADMIN").setProduct("system");
        admin.setId(20001L);
        when(roles.selectList(any())).thenReturn(List.of(admin));
        SysPermGroupEntity custom = new SysPermGroupEntity();
        custom.setId(82L);
        when(groups.selectList(any())).thenReturn(List.of(custom));
        SysPermissionEntity active = new SysPermissionEntity().setCode("kitchen:admin:ingredient:manage");
        active.setId(71L);
        SysPermissionEntity retired = new SysPermissionEntity().setCode("iam:org:list");
        retired.setId(72L);
        when(permissions.selectList(any())).thenReturn(List.of(active, retired));
        when(items.selectByGroupIds(List.of(82L))).thenReturn(List.of(
                new SysPermGroupItemEntity().setGroupId(82L).setPermissionId(71L),
                new SysPermGroupItemEntity().setGroupId(82L).setPermissionId(72L)));

        bootstrap.run(null);

        verifyNoInteractions(users);
        verify(roles, only()).selectList(any());
        verify(grants, never()).delete(any());
        verify(groups, never()).delete(any());
        var saved = ArgumentCaptor.forClass(SysPermGroupItemEntity.class);
        verify(items, times(2)).insert(saved.capture());
        var links = saved.getAllValues();
        assertEquals(82L, links.get(1).getGroupId());
        assertNotEquals(71L, links.get(1).getPermissionId());
        assertEquals(links.get(0).getPermissionId(), links.get(1).getPermissionId());
    }
}
