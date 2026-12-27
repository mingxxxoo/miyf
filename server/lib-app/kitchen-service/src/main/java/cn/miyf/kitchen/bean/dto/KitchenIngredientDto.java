package cn.miyf.kitchen.bean.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;
import lombok.experimental.Accessors;

/** 厨师维护的原料默认值。名称和单位不能包含菜谱编辑器使用的分隔符。 */
@Setter
@Getter
@ToString
@NoArgsConstructor
@EqualsAndHashCode
@AllArgsConstructor
@Accessors(chain = true)
@Schema(description = "基础原料")
public class KitchenIngredientDto {

    @NotBlank
    @Size(max = 64)
    @Pattern(regexp = "[^|｜\\p{Cntrl}]+")
    private String name;

    @NotBlank
    @Size(max = 24)
    private String category;

    @NotBlank
    @Size(max = 16)
    @Pattern(regexp = "[^|｜\\p{Cntrl}]+")
    private String unit;

    @Size(max = 200)
    private String processing;

    @Schema(description = "食材图标标识，旧客户端未传时保留原图标")
    @Size(max = 32)
    @Pattern(regexp = "[一-龥]+|img_[0-9]{1,19}")
    private String iconKey;

    /** 兼容未指定图标的原料录入。 */
    public KitchenIngredientDto(String name, String category, String unit, String processing) {
        this(name, category, unit, processing, null);
    }
}
