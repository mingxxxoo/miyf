package cn.miyf.kitchen.bean.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;
import lombok.experimental.Accessors;

import java.util.List;

/** 发布动态。客户端仅声明是否公开做法，菜谱内容由服务端读取。 */
@Setter
@Getter
@ToString
@NoArgsConstructor
@EqualsAndHashCode
@AllArgsConstructor
@Accessors(chain = true)
public class CommunityPostDto {
    @Size(max = 1000)
    private String content;
    @NotNull
    @Size(max = 9)
    private List<@NotNull @Positive Long> imageIds;
    @Positive
    private Long dishId;
    /** 未选择分享时仍只展示菜名，兼容旧客户端。 */
    private boolean shareRecipe;
}
