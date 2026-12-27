package cn.miyf.kitchen.bean.vo;

import lombok.AllArgsConstructor;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;
import lombok.experimental.Accessors;

/** 当前厨房可供选用的原料及备菜提示。 */
@Setter
@Getter
@ToString
@NoArgsConstructor
@EqualsAndHashCode
@AllArgsConstructor
@Accessors(chain = true)
public class KitchenIngredientVo {
    private Long id;
    private Long kitchenId;
    private String name;
    private String category;
    private String unit;
    private String processing;
    private String iconKey;
}
