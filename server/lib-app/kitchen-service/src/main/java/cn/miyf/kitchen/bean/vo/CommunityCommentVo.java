package cn.miyf.kitchen.bean.vo;

import cn.miyf.oss.security.FileAccess;
import lombok.AllArgsConstructor;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;
import lombok.experimental.Accessors;

/** 动态评论的公开内容和当前用户的删除权限。 */
@Setter
@Getter
@ToString
@NoArgsConstructor
@EqualsAndHashCode
@AllArgsConstructor
@Accessors(chain = true)
public class CommunityCommentVo {
    private String id;
    private String parentId;
    private Integer replyCount;
    /** 仅本页末条标记是否还有更早的同层评论，保持列表响应兼容。 */
    private Boolean hasMore;
    private String nickname;
    @FileAccess
    private String avatarUrl;
    private String content;
    private Boolean mine;
    private Long timestamp;
}
