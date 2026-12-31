package cn.miyf.kitchen.repository;

import cn.miyf.kitchen.bean.dto.IngredientIconDto;
import cn.miyf.kitchen.bean.dto.KitchenIngredientDto;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

import java.util.List;
import java.util.Map;
import java.util.Optional;

/** 系统食材目录。图标标识永久不变，停用后仍供历史记录解析。 */
@Mapper
public interface IngredientCatalogRepository {
    @Select("""
        SELECT icon_key AS "iconKey", name, category, image_path AS "imagePath",
               sort_order AS "sortOrder", enabled FROM ingredient_icon ORDER BY sort_order, icon_key
        """)
    List<Map<String,Object>> icons();

    /** 仅读取食材目录中的静态矢量图，其他资源沿用文件服务的访问校验。 */
    @Select("SELECT image_svg FROM ingredient_icon WHERE image_path=#{path} AND image_svg IS NOT NULL")
    Optional<String> imageSvg(@Param("path") String path);

    @Select("""
        SELECT id, name, category, unit, processing, icon_key AS "iconKey", enabled
        FROM ingredient_default ORDER BY id DESC
        """)
    List<Map<String,Object>> defaults();

    @Insert("""
        INSERT INTO ingredient_icon(icon_key,name,category,image_path,sort_order,enabled,image_svg)
        VALUES(#{iconKey},#{name},'自定义',#{imagePath},#{sortOrder},#{enabled},#{svg})
        """)
    void addIcon(IngredientIconDto icon);

    @Update("""
        UPDATE ingredient_icon SET name=#{name},sort_order=#{sortOrder},enabled=#{enabled},
            image_path=COALESCE(#{imagePath},image_path),
            image_svg=CASE WHEN CAST(#{imagePath} AS varchar) IS NULL THEN image_svg ELSE #{svg} END,
            last_modify_time=now() WHERE icon_key=#{iconKey}
        """)
    int updateIcon(IngredientIconDto icon);

    /** 仅允许选用已启用的图标，旧记录编辑时允许保留原值。 */
    @Select("""
        SELECT EXISTS (SELECT 1 FROM ingredient_icon WHERE icon_key=#{key}
            AND (enabled OR EXISTS (SELECT 1 FROM ingredient_default WHERE id=#{id} AND icon_key=#{key})))
        """)
    boolean selectable(@Param("key") String key, @Param("id") Long id);

    @Insert("""
        INSERT INTO ingredient_default(name,category,unit,processing,icon_key,enabled)
        VALUES(#{item.name},#{item.category},#{item.unit},#{item.processing},#{item.iconKey},#{enabled})
        """)
    void addDefault(@Param("item") KitchenIngredientDto item, @Param("enabled") boolean enabled);

    @Update("""
        UPDATE ingredient_default SET name=#{item.name}, category=#{item.category}, unit=#{item.unit},
            processing=#{item.processing}, icon_key=#{item.iconKey}, enabled=#{enabled}, last_modify_time=now()
        WHERE id=#{id}
        """)
    int updateDefault(@Param("id") Long id, @Param("item") KitchenIngredientDto item,
                      @Param("enabled") boolean enabled);
}
