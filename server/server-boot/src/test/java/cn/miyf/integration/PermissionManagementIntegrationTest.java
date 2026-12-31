package cn.miyf.integration;

import cn.miyf.MiyfApplication;
import cn.miyf.auth.security.AuthPrincipal;
import cn.miyf.auth.security.JwtService;
import cn.miyf.auth.security.LoginUserContext;
import cn.miyf.auth.security.PrincipalType;
import cn.miyf.common.BusinessException;
import cn.miyf.gateway.security.JwtAuthFilter;
import cn.miyf.gateway.security.MiyfPermissionAuthorizationManager;
import cn.miyf.kitchen.controller.personal.BindingController;
import cn.miyf.permission.bean.dto.PermGroupSaveDto;
import cn.miyf.permission.bean.dto.PermissionDisplayDto;
import cn.miyf.permission.controller.IamPermissionController;
import cn.miyf.permission.repository.mapper.SysPermissionMapper;
import cn.miyf.permission.service.PermissionApplicationService;
import cn.miyf.permission.service.PermissionBootstrap;
import cn.miyf.support.AbstractIntegrationTest;
import org.aopalliance.intercept.MethodInvocation;
import org.apache.ibatis.session.SqlSession;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** 使用独立测试库验证启动同步、权限组边界和原令牌的实时授权。 */
@SpringBootTest(classes = MiyfApplication.class)
@ActiveProfiles("test")
@Transactional
class PermissionManagementIntegrationTest extends AbstractIntegrationTest {
    /** 在工作流引擎建表前迁移空测试库，避免非空库基线跳过 V1。 */
    @DynamicPropertySource
    static void migrateTestDatabase(DynamicPropertyRegistry registry) {
        Flyway.configure().dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
                .locations("classpath:db/migration/postgresql").placeholderReplacement(false).load().migrate();
    }

    @Autowired private PermissionApplicationService service;
    @Autowired private SysPermissionMapper mapper;
    @Autowired private PermissionBootstrap bootstrap;
    @Autowired private JwtService jwt;
    @Autowired private JwtAuthFilter filter;
    @Autowired private MiyfPermissionAuthorizationManager manager;
    @Autowired private JdbcTemplate db;
    @Autowired private SqlSession session;

    @Test
    void retainsDisplayAndCustomGrantsAfterRebuild() {
        var api = mapper.selectByCode("iam:permission:update");
        var dto = new PermissionDisplayDto(api.getCode(), "  编辑展示  ", "说明", 5);
        service.updatePermission(api.getId(), dto);
        var group = service.createPermGroup(new PermGroupSaveDto("test-display", "展示", "", 0,
                "basic", List.of(api.getId().toString()), List.of(api.getCode())));
        service.updatePermGroup(group.getId(), new PermGroupSaveDto("test-display", "新名称", "", 1, "basic", null, null));
        bootstrap.run(null);
        var restored = mapper.selectByCode(api.getCode());
        assertEquals("编辑展示", restored.getName());
        assertTrue(restored.getTreeName().endsWith("-编辑展示"));
        assertEquals("说明", restored.getDescription());
        assertEquals(5, restored.getSortOrder());
        assertEquals(List.of(restored.getId().toString()), service.listPermGroups().stream()
                .filter(g -> g.getId().equals(group.getId())).findFirst().orElseThrow().getPermissionIds());
        service.updatePermission(restored.getId(), dto.setDescription(""));
        assertNull(mapper.selectByCode(api.getCode()).getDescription());
    }

    @Test
    void rejectsBuiltInEditsAndInvalidGrants() {
        var api = mapper.selectByCode("iam:permission:list");
        var fields = new PermGroupSaveDto("test-domain", "测试", "", 0, "basic", List.of(api.getId().toString()), null);
        var group = service.createPermGroup(fields);
        assertThrows(BusinessException.class, () -> service.updatePermGroup(group.getId(),
                fields.setPermissionCodes(List.of("iam:permission:update"))));
        fields.setPermissionCodes(null);
        assertThrows(BusinessException.class, () -> service.updatePermGroup(10030000L, fields));
        assertThrows(BusinessException.class, () -> service.deletePermGroup(10030000L));
        assertThrows(BusinessException.class, () -> service.updatePermGroup(group.getId(), fields.setProduct("health")));
        fields.setProduct("basic").setPermissionIds(List.of(api.getParentId().toString()));
        assertThrows(BusinessException.class, () -> service.updatePermGroup(group.getId(), fields));
        fields.setPermissionIds(List.of(mapper.selectByCode("kitchen:admin:ingredient:manage").getId().toString()));
        assertThrows(BusinessException.class, () -> service.updatePermGroup(group.getId(), fields));
        assertThrows(BusinessException.class, () -> service.updatePermission(api.getId(),
                new PermissionDisplayDto("other", "错误", "", 1)));
    }

    @Test
    void sameTokensObserveRevocationAndRestoration() throws Exception {
        String admin = jwt.createToken(new AuthPrincipal(30001L, "admin", PrincipalType.ADMIN, List.of(), true));
        String app = jwt.createToken(new AuthPrincipal(1L, "app", PrincipalType.USER, List.of("obsolete"), true));
        String version = check(admin, true);
        check(app, true);
        List<Long> defaults = db.queryForList("SELECT id FROM sys_role WHERE is_default", Long.class);
        db.update("UPDATE sys_role SET is_default = false WHERE is_default");
        db.update("DELETE FROM sys_user_role WHERE user_id = 30001");
        assertNotEquals(version, check(admin, false));
        check(app, false);
        defaults.forEach(id -> db.update("UPDATE sys_role SET is_default = true WHERE id = ?", id));
        db.update("INSERT INTO sys_user_role(id, user_id, role_id) VALUES (40001, 30001, 20001)");
        check(admin, true);
        check(app, true);
        db.update("UPDATE sys_user SET status = 'DISABLED' WHERE id = 30001");
        session.clearCache();
        var response = new MockHttpServletResponse();
        filter.doFilter(request(admin), response, (req, res) -> fail("停用账号不能进入业务处理"));
        assertEquals(401, response.getStatus());
    }

    private MockHttpServletRequest request(String token) {
        var request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer " + token);
        return request;
    }

    private String check(String token, boolean granted) throws Exception {
        session.clearCache();
        var response = new MockHttpServletResponse();
        var invocation = mock(MethodInvocation.class);
        boolean admin = jwt.parseToken(token).getType() == PrincipalType.ADMIN;
        when(invocation.getMethod()).thenReturn(admin ? IamPermissionController.class.getMethod("list")
                : BindingController.class.getMethod("mine"));
        filter.doFilter(request(token), response, (req, res) -> {
            AuthPrincipal principal = LoginUserContext.get();
            assertSame(principal, SecurityContextHolder.getContext().getAuthentication().getPrincipal());
            assertFalse(principal.hasPermission("obsolete"));
            assertEquals(granted, !principal.getPermissions().isEmpty());
            assertEquals(granted, manager.authorize(SecurityContextHolder.getContext()::getAuthentication,
                    invocation).isGranted());
        });
        assertEquals(200, response.getStatus());
        assertNull(LoginUserContext.get());
        return response.getHeader("X-Authority-Version");
    }
}
