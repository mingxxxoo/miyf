package cn.miyf.gateway.security;

import cn.miyf.auth.security.AuthPrincipal;
import cn.miyf.auth.security.JwtService;
import cn.miyf.auth.security.LoginUserContext;
import cn.miyf.auth.security.PrincipalType;
import cn.miyf.permission.security.RequestAuthorityService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

/**
 * JWT 认证过滤器：从 Authorization Bearer 解析并写入 SecurityContext。
 *
 * @author XieMingJie
 * @since 2026-09-04 17:06
 */
@Component
@Slf4j
@RequiredArgsConstructor
public class JwtAuthFilter extends OncePerRequestFilter {

    private final JwtService jwtService;
    private final RequestAuthorityService authorities;

    
    /**
     * 解析 Token；无效 Token 不阻断，交由后续授权规则处理。
     *
     * @param request     请求
     * @param response    响应
     * @param filterChain 链
     * @history 1.00 2026-09-04 17:06 XieMingJie Created.
     */
    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        try {
            String header = request.getHeader(HttpHeaders.AUTHORIZATION);
            if (header != null && header.startsWith("Bearer ")) {
                String token = header.substring(7).trim();
                if (!token.isEmpty()) {
                    AuthPrincipal identity = null;
                    try {
                        identity = jwtService.parseToken(token);
                    } catch (RuntimeException ignored) {
                        SecurityContextHolder.clearContext();
                        LoginUserContext.clear();
                    }
                    if (identity != null) {
                        AuthPrincipal principal;
                        try {
                            principal = authorities.resolve(identity);
                        } catch (RuntimeException failure) {
                            // 查询故障不能降级到历史权限，也不能将临时故障误判为登录过期。
                            log.error("实时授权查询失败: {}", failure.getClass().getSimpleName());
                            response.sendError(HttpServletResponse.SC_SERVICE_UNAVAILABLE);
                            return;
                        }
                        if (principal == null) {
                            response.sendError(HttpServletResponse.SC_UNAUTHORIZED);
                            return;
                        }
                        if (principal.getType() == PrincipalType.ADMIN) {
                            String version = principal.getRoleCodes() + "|" + principal.getPermissions()
                                    + "|" + principal.getDataScope() + "|" + principal.getOrgUnitId();
                            response.setHeader("X-Authority-Version",
                                    UUID.nameUUIDFromBytes(version.getBytes(StandardCharsets.UTF_8)).toString());
                        }
                        UsernamePasswordAuthenticationToken authentication =
                                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());
                        SecurityContextHolder.getContext().setAuthentication(authentication);
                        // 同步写入 ThreadLocal，供业务层通过 LoginUserContext / LocalThreadMap 读取
                        LoginUserContext.set(principal);
                    }
                }
            }
            filterChain.doFilter(request, response);
        } finally {
            // 容器线程池会复用线程，必须清理 ThreadLocal
            LoginUserContext.clear();
            SecurityContextHolder.clearContext();
        }
    }
}
