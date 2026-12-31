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

/** 食材图标配置。新设计图提交 SVG 源码，旧客户端仍可引用已校验的本站文件。 */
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
    @ToString.Exclude
    @Size(max = 262144)
    private String svg;

    /** 兼容原有文件引用方式。 */
    public IngredientIconDto(String iconKey, String name, String imagePath, Integer sortOrder, Boolean enabled) {
        this(iconKey, name, imagePath, sortOrder, enabled, null);
    }
}
