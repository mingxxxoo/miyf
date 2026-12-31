package cn.miyf.kitchen.controller;

import cn.miyf.kitchen.repository.IngredientCatalogRepository;
import cn.miyf.web.RootMapping;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.time.Duration;

/** 公开提供食材目录的静态 SVG，不暴露其他文件资源或食材信息。 */
@RootMapping
@RestController
@RequiredArgsConstructor
public class IngredientIconResourceController {
    private final IngredientCatalogRepository catalog;

    /**
     * 内置图片地址带版本号，上传替换后目录改用新的文件地址，停用项仍供历史记录回显。
     * @param id 迁移或上传时分配的图片编号
     * @return SVG 文件或 404
     */
    @GetMapping(value = "/r/ingredient-icons/v1/{id:[0-9]+}.svg", produces = "image/svg+xml")
    public ResponseEntity<byte[]> image(@PathVariable("id") String id) {
        return catalog.imageSvg("/r/ingredient-icons/v1/" + id + ".svg")
                .map(svg -> ResponseEntity.ok().contentType(MediaType.parseMediaType("image/svg+xml"))
                        .header("Content-Security-Policy", "default-src 'none'; sandbox")
                        .header("X-Content-Type-Options", "nosniff")
                        .cacheControl(CacheControl.maxAge(Duration.ofDays(7)).cachePublic())
                        .body(svg.getBytes(StandardCharsets.UTF_8)))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }
}
