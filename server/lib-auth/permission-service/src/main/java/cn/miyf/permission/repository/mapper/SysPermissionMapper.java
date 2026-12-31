package cn.miyf.permission.repository.mapper;

import cn.miyf.permission.bean.dto.PermissionDisplayDto;
import cn.miyf.permission.bean.entity.SysPermissionEntity;
import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

/**
 * 权限 Mapper；按用户解析权限码见 XML。
 *
 * @author XieMingJie
 * @since 2026-09-05
 */
@Mapper
public interface SysPermissionMapper extends BaseMapper<SysPermissionEntity> {

    /** 按稳定的权限标识保存人工配置。 */
    void saveDisplay(PermissionDisplayDto dto);

    /** 将展示配置应用到指定接口，启动重建时传空以同步全部有效接口。 */
    int applyDisplay(@Param("code") String code);

    /** 一次加载所有默认角色授权的应用端接口。 */
    List<String> findDefaultPermissionCodes();

    /**
     * 按权限码查询。
     *
     * @param code 权限码
     * @return 权限
     * @history 1.00 2026-09-05 XieMingJie Created.
     */
    SysPermissionEntity selectByCode(@Param("code") String code);

    /**
     * 按 16 位业务编号查询。
     *
     * @param permNo 业务编号
     * @return 权限
     * @history 1.00 2026-09-06 XieMingJie Created.
     */
    SysPermissionEntity selectByPermNo(@Param("permNo") String permNo);

    /**
     * 按用户解析权限（user→role→perm_group→permission）。
     *
     * @param userId 用户 ID
     * @return 权限列表
     * @history 1.00 2026-09-05 XieMingJie Created.
     */
    List<SysPermissionEntity> findByUserId(@Param("userId") Long userId);

    /**
     * 查询角色已绑定权限组下的全部权限。
     *
     * @param roleId 角色 ID
     * @return 权限列表
     * @history 1.00 2026-09-05 XieMingJie Created.
     */
    List<SysPermissionEntity> findByRoleId(@Param("roleId") Long roleId);
}
