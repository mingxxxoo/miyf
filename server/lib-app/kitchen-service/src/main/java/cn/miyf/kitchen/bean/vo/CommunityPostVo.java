package cn.miyf.kitchen.bean.vo;

import cn.miyf.oss.security.FileAccess;
import com.fasterxml.jackson.annotation.JsonIgnore;
import lombok.AllArgsConstructor;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;
import lombok.experimental.Accessors;

import java.util.List;

/** 动态摘要。图片编号仅用于服务端生成限时访问地址。 */
@Setter
@Getter
@ToString
@NoArgsConstructor
@EqualsAndHashCode
@AllArgsConstructor
@Accessors(chain = true)
public class CommunityPostVo {
    private String id;
    private String nickname;
    @FileAccess
    private String avatarUrl;
    private String content;
    private Boolean mine;
    private Long timestamp;
    @JsonIgnore
    private String imageIds;
    @FileAccess
    private List<String> images;
    private String dishName;
    /** 发布时明确公开的食材用量和文字步骤。 */
    private String recipeSnapshot;
    private Boolean liked;
    private Integer likeCount;
    private Integer commentCount;
}
