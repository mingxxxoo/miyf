package cn.miyf.auth.repository.mapper;

import cn.miyf.auth.bean.entity.SysUserEntity;
import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.cursor.Cursor;

/**
 * 系统用户 Mapper。
 *
 * @author XieMingJie
 * @since 2026-09-05
 */
@Mapper
public interface SysUserMapper extends BaseMapper<SysUserEntity> {

    /** 按角色读取授权用户，游标仅在调用方的只读事务内使用。 */
    Cursor<SysUserEntity> scanRoleUsers(@Param("roleId") Long roleId);

    /**
     * 按用户名查询（未删除）。
     *
     * @param username 登录名
     * @return 用户实体
     * @history 1.00 2026-09-05 XieMingJie Created.
     */
    SysUserEntity selectByUsername(@Param("username") String username);
}
