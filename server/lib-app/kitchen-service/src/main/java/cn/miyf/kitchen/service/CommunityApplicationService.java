package cn.miyf.kitchen.service;

import cn.miyf.auth.security.SecurityUtils;
import cn.miyf.common.BusinessException;
import cn.miyf.common.ErrorCode;
import cn.miyf.kitchen.bean.dto.CommunityPostDto;
import cn.miyf.kitchen.bean.model.template.DishTemplateStatus;
import cn.miyf.kitchen.bean.vo.CommunityCommentVo;
import cn.miyf.kitchen.bean.vo.CommunityPostVo;
import cn.miyf.kitchen.repository.CommunityRepository;
import cn.miyf.oss.bean.dto.FileUploadCommand;
import cn.miyf.oss.enums.FileAccessPermission;
import cn.miyf.oss.service.FileResourceApplicationService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/** 全平台登录用户的动态和互动。仅关联菜品时检查厨房成员资格。 */
@Service
@RequiredArgsConstructor
public class CommunityApplicationService {
    private final CommunityRepository repository;
    private final DishTemplateApplicationService templates;
    private final FileResourceApplicationService files;

    /**
     * 按游标读取动态，交由统一的文件访问响应处理器签发图片链接。
     * @param before 不包含在结果中的动态编号上界
     * @param mine 是否仅查询当前登录用户发布的动态
     * @return 按编号倒序排列的一页动态
     */
    public List<CommunityPostVo> list(long before, boolean mine) {
        var posts = repository.posts(SecurityUtils.currentUserId(), before, mine);
        for (var post : posts) {
            post.setImages(Arrays.stream(post.getImageIds().split(","))
                    .filter(id -> !id.isEmpty()).map(id -> "/r/" + id).toList());
        }
        return posts;
    }

    /** 存储圈子专用图片，返回字符串编号以免小程序丢失长整型精度。 */
    public String upload(MultipartFile file) {
        SecurityUtils.currentUserId();
        if (file.isEmpty() || file.getSize() > 10 * 1024 * 1024 || file.getContentType() == null
                || !Set.of("image/jpeg", "image/png", "image/webp").contains(file.getContentType())) {
            throw new BusinessException(ErrorCode.INVALID_FILE, "请选择不超过 10 MB 的 JPG、PNG 或 WebP 图片");
        }
        var command = new FileUploadCommand().setAppCode("kitchen").setSource("community")
                .setTemp(false).setCompress(true).setAccessPermission(FileAccessPermission.AUTHENTICATED);
        try (var input = file.getInputStream()) {
            return files.store(input, file.getSize(), file.getContentType(), file.getOriginalFilename(), command)
                    .getId().toString();
        } catch (IOException e) {
            throw new BusinessException(ErrorCode.STORAGE_UNAVAILABLE, "读取图片失败");
        }
    }

    /** 校验图片来源和菜品权限，防止引用其他用户的私有资源。 */
    public void publish(CommunityPostDto dto) {
        Long uid = SecurityUtils.currentUserId();
        String content = dto.getContent() == null ? "" : dto.getContent().strip();
        if (content.isEmpty() && dto.getImageIds().isEmpty() && dto.getDishId() == null) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "请添加文字、图片或菜品");
        }
        for (Long id : dto.getImageIds()) {
            var meta = files.requireMeta(id);
            if (!uid.equals(meta.getCreateUser()) || !"community".equals(meta.getSource())
                    || !"kitchen".equals(meta.getAppCode()) || meta.getAccessPermission() != FileAccessPermission.AUTHENTICATED) {
                throw new BusinessException(ErrorCode.INVALID_FILE, "请重新上传圈子图片");
            }
        }
        String dishName = null;
        if (dto.getDishId() != null) {
            var dish = templates.detail(dto.getDishId());
            if (!DishTemplateStatus.PUBLISHED.equals(dish.getStatus())) {
                throw new BusinessException(ErrorCode.BAD_REQUEST, "只能分享已发布的菜品");
            }
            dishName = dish.getName();
        }
        String images = dto.getImageIds().stream().distinct().map(String::valueOf).collect(Collectors.joining(","));
        repository.publish(uid, content, images, dto.getDishId(), dishName);
    }

    /** 删除当前用户的动态。 */
    public void deletePost(Long id) {
        requireChanged(repository.deletePost(id, SecurityUtils.currentUserId()));
    }

    /** 按目标状态点赞或取消，重复请求保持幂等。 */
    public void like(Long id, boolean liked) {
        Long uid = SecurityUtils.currentUserId();
        if (liked) {
            repository.like(id, uid);
        } else {
            repository.unlike(id, uid);
        }
    }

    /** 按游标读取评论。 */
    public List<CommunityCommentVo> comments(Long id, long before) {
        return repository.comments(id, SecurityUtils.currentUserId(), before);
    }

    /** 发布非空短评。 */
    public void comment(Long id, String content) {
        if (content == null || content.isBlank() || content.length() > 300) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "请输入 1 至 300 字评论");
        }
        requireChanged(repository.comment(id, SecurityUtils.currentUserId(), content.strip()));
    }

    /** 删除当前用户的评论。 */
    public void deleteComment(Long id) {
        requireChanged(repository.deleteComment(id, SecurityUtils.currentUserId()));
    }

    /** 对不存在和无操作权的内容统一返回，避免泄露归属。 */
    private void requireChanged(int count) {
        if (count == 0) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "内容已删除或无法操作");
        }
    }
}
