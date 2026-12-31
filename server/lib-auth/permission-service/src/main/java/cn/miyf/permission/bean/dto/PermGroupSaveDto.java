package cn.miyf.permission.bean.dto;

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

import java.util.List;

/**
 * 权限组保存 DTO。
 *
 * @author XieMingJie
 * @since 2026-09-05
 */
@Getter
@Setter
@ToString
@EqualsAndHashCode
@NoArgsConstructor
@AllArgsConstructor
@Accessors(chain = true)
@Schema(name = "PermGroupSaveDto", description = "权限组保存")
public class PermGroupSaveDto {

    @NotBlank
    @Size(max = 64)
    @Schema(description = "编码")
    private String code;

    @NotBlank
    @Size(max = 128)
    @Schema(description = "名称")
    private String name;

    @Size(max = 255)
    @Schema(description = "描述")
    private String description;

    @Schema(description = "排序")
    private Integer sortOrder;

    @Schema(description = "产品域")
    private String product;

    @Schema(description = "权限 ID 列表")
    private List<String> permissionIds;

    @Schema(description = "与权限 ID 顺序对应的标识，用于校验旧页面中的编号")
    private List<String> permissionCodes;
}
