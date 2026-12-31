package cn.miyf.health.bean.vo;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;
import lombok.experimental.Accessors;

import java.util.List;

/**
 * 健康模块概览。
 *
 * @author XieMingJie
 * @since 2026-09-06
 */
@Getter
@Setter
@ToString
@EqualsAndHashCode
@NoArgsConstructor
@AllArgsConstructor
@Accessors(chain = true)
@Schema(name = "HealthOverviewVo")
public class HealthOverviewVo {

    private String module = "health";
    private boolean enabled;
    private long subjectCount;
    private long sampleCount;
    @Schema(description = "近60天按上海自然日聚合的可见采样数")
    private List<java.util.Map<String, Object>> dailySamples;
    private List<HealthProviderVo> providers;
}
