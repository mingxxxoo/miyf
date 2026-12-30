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

/** 发布动态。作者由登录态确定，客户端只提交已上传的图片编号和可选菜品。 */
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
}
