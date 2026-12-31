package cn.miyf.kitchen.controller.admin;

import cn.miyf.auth.security.MiyfPermission;
import cn.miyf.auth.security.SecurityUtils;
import cn.miyf.common.ApiResult;
import cn.miyf.common.BusinessException;
import cn.miyf.common.ErrorCode;
import cn.miyf.kitchen.bean.dto.IngredientIconDto;
import cn.miyf.kitchen.bean.dto.KitchenIngredientDto;
import cn.miyf.kitchen.repository.IngredientCatalogRepository;
import cn.miyf.kitchen.security.KitchenAdminPopedom;
import cn.miyf.oss.enums.FileAccessPermission;
import cn.miyf.oss.service.FileResourceApplicationService;
import com.baomidou.mybatisplus.core.toolkit.IdWorker;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.Set;

/** 系统管理员维护全平台原料模板与图标。 */
@Tag(name = "默认食材与图标")
@KitchenAdminPopedom
@RestController
@RequestMapping("/admin/ingredient-catalog")
@RequiredArgsConstructor
public class IngredientCatalogController {
    private final IngredientCatalogRepository catalog;
    private final FileResourceApplicationService files;

    /** 查询全量目录，包含停用项。 */
    @Operation(summary = "查看默认食材与图标")
    @MiyfPermission(code = "kitchen:admin:ingredient:manage")
    @GetMapping
    public ApiResult<Map<String,List<Map<String,Object>>>> list() {
        SecurityUtils.requireAdmin();
        return ApiResult.ok(Map.of("icons", catalog.icons(), "defaults", catalog.defaults()));
    }

    /** 修改图标展示属性或新增自定义图片，改名不影响已保存的原料。 */
    @Operation(summary = "维护食材图标")
    @MiyfPermission(code = "kitchen:admin:ingredient:manage")
    @PostMapping("/icons")
    public ApiResult<Void> icon(@Valid @RequestBody IngredientIconDto icon) {
        SecurityUtils.requireAdmin();
        icon.setName(icon.getName().strip());
        if (icon.getSvg() != null) {
            icon.setSvg(IngredientSvg.validate(icon.getSvg()));
            // 每次换图都分配独立资源地址，食材引用的 iconKey 保持不变。
            icon.setImagePath("/r/ingredient-icons/v1/" + IdWorker.getId() + ".svg");
        } else if (icon.getImagePath() != null) {
            validateImage(icon.getImagePath());
        }
        if (icon.getIconKey() == null) {
            if (icon.getImagePath() == null) {
                throw new BusinessException(ErrorCode.BAD_REQUEST, "请上传图标图片");
            }
            catalog.addIcon(icon.setIconKey("img_" + IdWorker.getId()));
        } else if (catalog.updateIcon(icon) == 0) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "图标不存在");
        }
        return ApiResult.ok();
    }

    /** 图标面向全平台，禁止把临时资源、私有资源或非图片登记到目录。 */
    private void validateImage(String path) {
        long id;
        try {
            id = Long.parseLong(path.substring(3).split("[.]")[0]);
        } catch (NumberFormatException ex) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "图片编号无效");
        }
        var meta = files.requireMeta(id);
        if (!"kitchen".equalsIgnoreCase(meta.getAppCode()) || !"ingredient-icon".equals(meta.getSource())
                || meta.getAccessPermission() != FileAccessPermission.PUBLIC || Boolean.TRUE.equals(meta.getTemp())
                || meta.getFileSize() == null || meta.getFileSize() <= 0 || meta.getFileSize() > 2097152
                || meta.getMimeType() == null || !Set.of("image/png", "image/jpeg", "image/webp").contains(meta.getMimeType())) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "请上传 2 MB 以内的公开 PNG、JPG 或 WebP 图标");
        }
    }

    /** 模板启用和向所有厨房补齐缺项由同一数据库事务完成。 */
    @Operation(summary = "维护默认食材")
    @MiyfPermission(code = "kitchen:admin:ingredient:manage")
    @PostMapping("/defaults")
    public ApiResult<Void> save(@RequestParam(required = false) Long id, @RequestParam boolean enabled,
                                @Valid @RequestBody KitchenIngredientDto item) {
        SecurityUtils.requireAdmin();
        item.setName(item.getName().strip()).setCategory(item.getCategory().strip()).setUnit(item.getUnit().strip())
                .setProcessing(item.getProcessing() == null ? "" : item.getProcessing().strip());
        if (item.getIconKey() == null || !catalog.selectable(item.getIconKey(), id)) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "请选择可用图标");
        }
        try {
            if (id == null) {
                catalog.addDefault(item, enabled);
            } else if (catalog.updateDefault(id, item, enabled) == 0) {
                throw new BusinessException(ErrorCode.NOT_FOUND, "食材不存在");
            }
        } catch (DuplicateKeyException ex) {
            throw new BusinessException(ErrorCode.CONFLICT, "已有同名默认食材");
        }
        return ApiResult.ok();
    }
}
