package cn.miyf.kitchen.bean.vo;

import lombok.AllArgsConstructor;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;
import lombok.experimental.Accessors;

/** 评论变更后的动态评论总数和目标主评论下的回复数。 */
@Setter
@Getter
@ToString
@NoArgsConstructor
@EqualsAndHashCode
@AllArgsConstructor
@Accessors(chain = true)
public class CommunityCountsVo {
    private Integer commentCount;
    private Integer replyCount;
}
