package cn.miyf.auth.security;

import cn.miyf.common.BusinessException;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * JWT 与 BCrypt 基础单测。
 *
 * @author XieMingJie
 * @since 2026-09-04 17:06
 */
class JwtServiceTest {

    /**
     * 签发后应能解析回同一主体。
     *
     * @history 1.00 2026-09-04 17:06 XieMingJie Created.
     */
    @Test
    void shouldCreateAndParseToken() {
        JwtProperties properties = new JwtProperties();
        properties.setSecret("unit-test-secret-key-32bytes-min!!");
        properties.setExpireSeconds(3600);
        TokenVersionService versions = mock(TokenVersionService.class);
        when(versions.current(PrincipalType.ADMIN, 10001L)).thenReturn(3L);
        when(versions.matches(PrincipalType.ADMIN, 10001L, 3L)).thenReturn(true, false);
        JwtService jwtService = new JwtService(properties, versions);

        AuthPrincipal principal = new AuthPrincipal(
                10001L,
                "admin",
                PrincipalType.ADMIN,
                List.of("kitchen:dish:list", "kitchen:order:list"),
                true,
                100L,
                DataScope.ORG_CHILD
        );
        String token = jwtService.createToken(principal);
        AuthPrincipal parsed = jwtService.parseToken(token);

        assertEquals(principal.getId(), parsed.getId());
        assertEquals(PrincipalType.ADMIN, parsed.getType());
        assertEquals(DataScope.ORG_CHILD, parsed.getDataScope());
        assertEquals(100L, parsed.getOrgUnitId());
        assertTrue(parsed.hasPermission("kitchen:dish:list"));
        // 版本失效后，同一令牌不能再用于登录。
        assertThrows(BusinessException.class, () -> jwtService.parseToken(token));
    }

    /**
     * 种子密码 change-me 应可被 BCrypt 校验（用于核对迁移脚本哈希）。
     *
     * @history 1.00 2026-09-04 17:06 XieMingJie Created.
     */
    @Test
    void seedPasswordShouldMatchBcrypt() {
        BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
        String hash = encoder.encode("change-me");
        assertTrue(encoder.matches("change-me", hash));
        // 打印便于更新 V2__seed.sql（测试日志可见）
        System.out.println("BCRYPT_CHANGE_ME=" + hash);
    }
}
