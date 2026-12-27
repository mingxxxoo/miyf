package cn.miyf.kitchen.bean.dto;

import cn.miyf.bean.dto.BaseDto;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;
import lombok.experimental.Accessors;

import java.io.Serial;

/**
 * 创建/编辑厨房请求。
 *
 * @author XieMingJie
 * @since 2026-09-15
 */
@Getter
@Setter
@ToString
@NoArgsConstructor
@EqualsAndHashCode(callSuper = true)
@AllArgsConstructor
@Accessors(chain = true)
@Schema(name = "KitchenSaveDto")
public class KitchenSaveDto extends BaseDto {

    @Serial
    private static final long serialVersionUID = 1L;

    /** 厨房名称 */
    @NotBlank
    @Size(max = 128)
    private String name;
    /** 简介 */
    @Size(max = 1000)
    private String intro;
    /** 封面图 */
    @Size(max = 512)
    private String coverImage;
    /** 厨师可改：OPEN/CLOSED */
    @Schema(description = "OPEN/CLOSED")
    private String status;
}
