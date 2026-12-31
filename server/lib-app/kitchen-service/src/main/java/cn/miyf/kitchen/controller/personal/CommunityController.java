package cn.miyf.kitchen.controller.personal;

import cn.miyf.auth.security.MiyfPermission;
import cn.miyf.common.ApiResult;
import cn.miyf.kitchen.bean.dto.CommunityPostDto;
import cn.miyf.kitchen.bean.vo.CommunityCommentVo;
import cn.miyf.kitchen.bean.vo.CommunityCountsVo;
import cn.miyf.kitchen.bean.vo.CommunityPostVo;
import cn.miyf.kitchen.security.KitchenPersonalPopedom;
import cn.miyf.kitchen.service.CommunityApplicationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

/** 圈子个人端接口，供登录用户跨厨房分享菜品和日常。 */
@Tag(name = "圈子")
@KitchenPersonalPopedom
@RestController
@RequestMapping("/community")
@RequiredArgsConstructor
public class CommunityController {
    private final CommunityApplicationService service;

    /** 获取指定游标之前的动态，首次请求不传游标。 */
    @Operation(summary = "浏览圈子")
    @MiyfPermission(code = "kitchen:user:community:list")
    @GetMapping
    public ApiResult<List<CommunityPostVo>> list(@RequestParam(defaultValue = "9223372036854775807") long before,
                                                 @RequestParam(defaultValue = "false") boolean mine) {
        return ApiResult.ok(service.list(before, mine));
    }

    /** 上传当前用户的动态配图。 */
    @Operation(summary = "上传圈子图片")
    @MiyfPermission(code = "kitchen:user:community:upload")
    @PostMapping("/images")
    public ApiResult<String> upload(@RequestPart("file") MultipartFile file) {
        return ApiResult.ok(service.upload(file));
    }

    /** 发布文字、图片或菜品。 */
    @Operation(summary = "发布动态")
    @MiyfPermission(code = "kitchen:user:community:publish")
    @PostMapping
    public ApiResult<Void> publish(@Valid @RequestBody CommunityPostDto dto) {
        service.publish(dto);
        return ApiResult.ok();
    }

    /** 删除本人动态。 */
    @Operation(summary = "删除自己的动态")
    @MiyfPermission(code = "kitchen:user:community:delete")
    @DeleteMapping("/{id}")
    public ApiResult<Void> delete(@PathVariable Long id) {
        service.deletePost(id);
        return ApiResult.ok();
    }

    /** 设置当前用户的点赞状态。 */
    @Operation(summary = "点赞或取消点赞")
    @MiyfPermission(code = "kitchen:user:community:like")
    @PutMapping("/{id}/like")
    public ApiResult<Void> like(@PathVariable Long id, @RequestParam boolean liked) {
        service.like(id, liked);
        return ApiResult.ok();
    }

    /** 未指定 parentId 时查看主评论，否则分页查看该评论下的一级回复。 */
    @Operation(summary = "查看评论")
    @MiyfPermission(code = "kitchen:user:community:comments")
    @GetMapping("/{id}/comments")
    public ApiResult<List<CommunityCommentVo>> comments(@PathVariable Long id,
            @RequestParam(required = false) Long parentId,
            @RequestParam(defaultValue = "9223372036854775807") long before) {
        return ApiResult.ok(service.comments(id, before, parentId));
    }

    /** 发表评论，指定 parentId 时回复同一动态下的主评论。 */
    @Operation(summary = "发表评论")
    @MiyfPermission(code = "kitchen:user:community:comment")
    @PostMapping("/{id}/comments")
    public ApiResult<CommunityCountsVo> comment(@PathVariable Long id, @RequestParam(required = false) Long parentId,
            @RequestBody Map<String, String> body) {
        return ApiResult.ok(service.comment(id, body.get("content"), parentId));
    }

    /** 删除本人评论及下属回复，返回操作后的计数。 */
    @Operation(summary = "删除自己的评论")
    @MiyfPermission(code = "kitchen:user:community:remove-comment")
    @DeleteMapping("/comments/{id}")
    public ApiResult<CommunityCountsVo> deleteComment(@PathVariable Long id) {
        return ApiResult.ok(service.deleteComment(id));
    }
}
