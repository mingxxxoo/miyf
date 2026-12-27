package cn.miyf.kitchen.bean.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;
import lombok.experimental.Accessors;

/** 系统图标配置，图片仅引用本站上传资源，标识由服务端生成。 */
@Setter
@Getter
@ToString
@NoArgsConstructor
@EqualsAndHashCode
@AllArgsConstructor
@Accessors(chain = true)
public class IngredientIconDto {
    @Pattern(regexp = "[一-龥]{1,32}|img_[0-9]{1,19}")
    private String iconKey;
    @NotBlank @Size(max = 32)
    private String name;
    @Pattern(regexp = "/r/[0-9]{1,19}([.](png|jpe?g|webp))?")
    private String imagePath;
    @NotNull @Min(0)
    private Integer sortOrder;
    @NotNull
    private Boolean enabled;
}
