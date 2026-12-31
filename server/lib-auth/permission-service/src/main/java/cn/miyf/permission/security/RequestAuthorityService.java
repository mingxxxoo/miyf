package cn.miyf.permission.security;

import cn.miyf.auth.bean.entity.SysUserEntity;
import cn.miyf.auth.repository.mapper.SysUserMapper;
import cn.miyf.auth.security.AuthPrincipal;
import cn.miyf.auth.security.DataScope;
import cn.miyf.auth.security.PrincipalType;
import cn.miyf.permission.bean.entity.SysPermissionEntity;
import cn.miyf.permission.bean.entity.SysRoleEntity;
import cn.miyf.permission.repository.mapper.SysPermissionMapper;
import cn.miyf.permission.repository.mapper.SysRoleMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** 在同一数据库快照内加载角色、数据范围和接口权限，避免使用令牌中已撤销的授权。 */
@Service
@RequiredArgsConstructor
public class RequestAuthorityService {
    private final SysUserMapper users;
    private final SysRoleMapper roles;
    private final SysPermissionMapper permissions;

    /**
     * 管理员使用当前账号角色，微信和鸿蒙用户沿用登录时的默认角色规则。
     *
     * @param token 已通过签名和有效期校验的身份
     * @return 请求主体，管理员已删除或停用时返回空
     */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public AuthPrincipal resolve(AuthPrincipal token) {
        List<SysRoleEntity> assigned;
        List<String> codes;
        String username = token.getUsername();
        Long org = token.getOrgUnitId();
        if (token.getType() == PrincipalType.ADMIN) {
            SysUserEntity user = users.selectById(token.getId());
            if (user == null || !"ENABLED".equals(user.getStatus())) return null;
            username = user.getUsername();
            org = user.getOrgUnitId();
            assigned = roles.findByUserId(token.getId());
            codes = permissions.findByUserId(token.getId()).stream().map(SysPermissionEntity::getCode).toList();
        } else {
            assigned = roles.selectList(Wrappers.<SysRoleEntity>lambdaQuery().eq(SysRoleEntity::getIsDefault, true));
            codes = permissions.findDefaultPermissionCodes();
        }
        // 无角色时不能沿用历史数据范围，也不能使用 widest 的全量默认值。
        DataScope scope = assigned.isEmpty() ? DataScope.SELF : DataScope.widest(
                assigned.stream().map(role -> DataScope.parse(role.getDataScope())).toList());
        return new AuthPrincipal(token.getId(), username, token.getType(), codes, true, org, scope,
                assigned.stream().map(SysRoleEntity::getCode).distinct().sorted().toList());
    }
}
