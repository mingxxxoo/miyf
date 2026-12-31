package cn.miyf.permission.controller;

import cn.miyf.auth.security.IamAdminPopedom;
import cn.miyf.auth.security.MiyfPermission;
import cn.miyf.common.ApiResult;
import cn.miyf.permission.bean.dto.PermissionDisplayDto;
import cn.miyf.permission.bean.vo.SysPermissionTreeVo;
import cn.miyf.permission.service.PermissionApplicationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * 权限点查询与接口展示配置维护。
 * 权限点由启动期 Bootstrap 扫描注解写入，本接口返回无限极权限树。
 *
 * @author XieMingJie
 * @since 2026-09-05
 */
@Tag(name = "IAM-权限")
@IamAdminPopedom
@RestController
@RequestMapping("/iam/permissions")
@RequiredArgsConstructor
public class IamPermissionController {

    private final PermissionApplicationService permissionApplicationService;

    
    /**
     * 查询权限点无限极树（服务端 TreeUtils 组树）。
     *
     * @return 权限树根列表
     * @history 1.00 2026-09-08 XieMingJie Created.
     */
    @Operation(summary = "权限树")
    @MiyfPermission(code = "iam:permission:list")
    @GetMapping
    public ApiResult<List<SysPermissionTreeVo>> list() {
        return ApiResult.ok(permissionApplicationService.listPermissionsTree());
    }

    /**
     * 修改接口展示信息，保留注解定义的标识和授权关系。
     *
     * @param id 权限节点编号
     * @param dto 展示配置
     * @return 保存结果
     */
    @Operation(summary = "编辑接口权限")
    @MiyfPermission(code = "iam:permission:update")
    @PutMapping("/{id}")
    public ApiResult<Void> update(@PathVariable Long id, @Valid @RequestBody PermissionDisplayDto dto) {
        permissionApplicationService.updatePermission(id, dto);
        return ApiResult.ok();
    }
}
