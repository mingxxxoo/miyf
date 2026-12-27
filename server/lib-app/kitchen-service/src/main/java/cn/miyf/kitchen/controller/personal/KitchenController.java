package cn.miyf.kitchen.controller.personal;

import cn.miyf.auth.security.MiyfPermission;
import cn.miyf.common.ApiResult;
import cn.miyf.kitchen.bean.dto.KitchenIngredientDto;
import cn.miyf.kitchen.bean.dto.KitchenSaveDto;
import cn.miyf.kitchen.bean.vo.KitchenIngredientVo;
import cn.miyf.kitchen.bean.vo.KitchenInviteVo;
import cn.miyf.kitchen.bean.vo.KitchenVo;
import cn.miyf.kitchen.repository.IngredientCatalogRepository;
import cn.miyf.kitchen.security.KitchenPersonalPopedom;
import cn.miyf.kitchen.service.InviteApplicationService;
import cn.miyf.kitchen.service.KitchenApplicationService;
import cn.miyf.kitchen.service.KitchenIngredientService;
import cn.miyf.oss.bean.vo.UploadedFileVo;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

/**
 * 厨师厨房与邀请。
 * 一用户一厨；邀请码用于食客申请绑定。
 *
 * @author XieMingJie
 * @since 2026-09-15
 */
@Tag(name = "用户端厨房")
@KitchenPersonalPopedom
@RestController
@RequestMapping("/my-kitchen")
@RequiredArgsConstructor
public class KitchenController {

    private final KitchenApplicationService kitchenApplicationService;
    private final InviteApplicationService inviteApplicationService;
    private final KitchenIngredientService ingredientService;
    private final IngredientCatalogRepository catalog;

    /** 登录用户可解析历史图标，选择器仅展示启用项。 */
    @Operation(summary = "查看食材图标")
    @MiyfPermission(code = "kitchen:user:profile:view")
    @GetMapping("/ingredient-icons")
    public ApiResult<List<Map<String,Object>>> icons() {
        return ApiResult.ok(catalog.icons());
    }

    /** 查询本厨房的原料，供建菜和备菜使用。 */
    @MiyfPermission(code = "kitchen:user:profile:view")
    @GetMapping("/ingredients")
    public ApiResult<List<KitchenIngredientVo>> ingredients() {
        return ApiResult.ok(ingredientService.list());
    }

    /** 新增本厨房的基础原料。 */
    @MiyfPermission(code = "kitchen:user:profile:update")
    @PostMapping("/ingredients")
    public ApiResult<Void> addIngredient(@Valid @RequestBody KitchenIngredientDto item) {
        ingredientService.save(null, item);
        return ApiResult.ok();
    }

    /** 更新本厨房的原料默认值。 */
    @MiyfPermission(code = "kitchen:user:profile:update")
    @PutMapping("/ingredients/{id}")
    public ApiResult<Void> updateIngredient(@PathVariable("id") Long id, @Valid @RequestBody KitchenIngredientDto item) {
        ingredientService.save(id, item);
        return ApiResult.ok();
    }

    /** 从当前厨房的原料库移除一项。 */
    @MiyfPermission(code = "kitchen:user:profile:update")
    @DeleteMapping("/ingredients/{id}")
    public ApiResult<Void> deleteIngredient(@PathVariable("id") Long id) {
        ingredientService.delete(id);
        return ApiResult.ok();
    }

    /**
     * 当前厨师厨房。
     *
     * @return 厨房 VO，未创建时 data 为 null
     * @history 1.00 2026-09-15 XieMingJie Created.
     */
    @Operation(summary = "我的厨房")
    @MiyfPermission(code = "kitchen:user:profile:view")
    @GetMapping
    public ApiResult<KitchenVo> mine() {
        return ApiResult.ok(kitchenApplicationService.getMine());
    }

    /**
     * 创建或更新厨房资料。
     *
     * @param dto 厨房内容
     * @return 保存后厨房
     * @history 1.00 2026-09-15 XieMingJie Created.
     */
    @Operation(summary = "创建或更新厨房")
    @MiyfPermission(code = "kitchen:user:profile:update")
    @PutMapping
    public ApiResult<KitchenVo> save(@Valid @RequestBody KitchenSaveDto dto) {
        return ApiResult.ok(kitchenApplicationService.saveMine(dto));
    }

    /**
     * 上传厨房封面。
     *
     * @param file 图片文件
     * @return 上传结果（含 /r/{id}）
     */
    @Operation(summary = "上传厨房封面")
    @MiyfPermission(code = "kitchen:user:profile:update")
    @PostMapping(value = "/cover/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResult<UploadedFileVo> uploadCover(@RequestPart("file") MultipartFile file) {
        return ApiResult.ok(kitchenApplicationService.uploadCover(file));
    }

    /**
     * 当前有效邀请码。
     *
     * @return 邀请 VO
     * @history 1.00 2026-09-15 XieMingJie Created.
     */
    @Operation(summary = "当前邀请码")
    @MiyfPermission(code = "kitchen:user:profile:view")
    @GetMapping("/invite")
    public ApiResult<KitchenInviteVo> invite() {
        return ApiResult.ok(inviteApplicationService.getMine());
    }

    /**
     * 更换邀请码（旧码立即失效）。
     *
     * @return 新邀请 VO
     * @history 1.00 2026-09-15 XieMingJie Created.
     */
    @Operation(summary = "更换邀请码")
    @MiyfPermission(code = "kitchen:user:profile:update")
    @PostMapping("/invite/rotate")
    public ApiResult<KitchenInviteVo> rotate() {
        return ApiResult.ok(inviteApplicationService.rotateMine());
    }
}
