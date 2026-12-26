package cn.miyf.kitchen.repository;

import cn.miyf.kitchen.bean.dto.KitchenIngredientDto;
import cn.miyf.kitchen.bean.vo.KitchenIngredientVo;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

import java.util.List;

/** 原料读写均限定在当前厨师拥有的厨房内。 */
@Mapper
public interface KitchenIngredientRepository {

    /** 最近维护的原料优先显示。 */
    @Select("""
            SELECT id, kitchen_id AS "kitchenId", name, category, unit, processing
            FROM kitchen_ingredient WHERE kitchen_id = #{kitchenId}
            ORDER BY last_modify_time DESC, id DESC
            """)
    List<KitchenIngredientVo> list(@Param("kitchenId") Long kitchenId);

    /** 添加原料，由厨房内的名称唯一索引防止并发重复创建。 */
    @Insert("""
            INSERT INTO kitchen_ingredient (id, kitchen_id, name, category, unit, processing)
            VALUES (#{id}, #{kitchenId}, #{item.name}, #{item.category}, #{item.unit}, #{item.processing})
            """)
    void insert(@Param("kitchenId") Long kitchenId, @Param("id") Long id,
                @Param("item") KitchenIngredientDto item);

    /** 仅修改原料默认值，返回实际更新行数。 */
    @Update("""
            UPDATE kitchen_ingredient SET name = #{item.name}, category = #{item.category},
                unit = #{item.unit}, processing = #{item.processing}, last_modify_time = NOW()
            WHERE kitchen_id = #{kitchenId} AND id = #{id}
            """)
    int update(@Param("kitchenId") Long kitchenId, @Param("id") Long id,
               @Param("item") KitchenIngredientDto item);

    /** 按厨房和原料编号删除，返回实际删除行数。 */
    @Delete("DELETE FROM kitchen_ingredient WHERE kitchen_id = #{kitchenId} AND id = #{id}")
    int delete(@Param("kitchenId") Long kitchenId, @Param("id") Long id);
}
