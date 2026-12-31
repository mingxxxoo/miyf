package cn.miyf.integration;

import cn.miyf.MiyfApplication;
import cn.miyf.auth.security.AuthPrincipal;
import cn.miyf.auth.security.DataScope;
import cn.miyf.auth.security.LoginUserContext;
import cn.miyf.auth.security.PrincipalType;
import cn.miyf.common.BusinessException;
import cn.miyf.health.service.HealthCrudApplicationService;
import cn.miyf.support.AbstractIntegrationTest;
import cn.miyf.user.service.SysUserApplicationService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** 在独立 PostgreSQL 测试库验证分页过滤、总数和仅本人可见范围。 */
@SpringBootTest(classes = MiyfApplication.class)
@ActiveProfiles("test")
class AdminPagingIntegrationTest extends AbstractIntegrationTest {
    @Autowired
    private SysUserApplicationService users;
    @Autowired
    private HealthCrudApplicationService health;

    @Test
    void userPageFiltersBeforeCounting() {
        asAdmin(1L, "iam:user:list");
        var result = users.pageUsers(1, 1, "ADMIN");
        assertFalse(result.records().isEmpty());
        assertEquals(1, result.pageSize());
        assertEquals(0, users.pageUsers(1, 10, "%_no_match_").total());
        assertThrows(BusinessException.class, () -> users.pageUsers(0, 10, null));
        assertThrows(BusinessException.class, () -> users.pageUsers(1, 101, null));
    }

    @Test
    void emptyPersonalScopeHidesRecordsAndTotals() {
        LoginUserContext.set(new AuthPrincipal(-1L, "test-scope", PrincipalType.ADMIN,
                List.of("iam:user:list", "health:subject:list", "health:sample:list"), true, null, DataScope.SELF));
        assertEquals(0, users.pageUsers(1, 10, null).total());
        assertEquals(0, health.pageSubjects(null, 1, 10).total());
        assertEquals(0, health.pageSamples(null, null, 1, 10).total());
        assertThrows(BusinessException.class, () -> health.pageSubjects(null, 1, 0));
        assertThrows(BusinessException.class, () -> health.pageSamples(null, null, 1, 101));
    }
}
