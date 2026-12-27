package cn.miyf.kitchen.service;

import cn.miyf.kitchen.bean.entity.DishEntity;
import cn.miyf.kitchen.bean.entity.RecipeEntity;
import cn.miyf.kitchen.bean.vo.RecipeVo;
import cn.miyf.kitchen.repository.DishRepository;
import cn.miyf.kitchen.repository.RecipeRepository;
import com.baomidou.mybatisplus.extension.handlers.JacksonTypeHandler;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.io.Resources;
import org.apache.ibatis.mapping.ResultMapping;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

/** 验证管理端列表和小程序菜谱查询的结构化字段映射及菜品名称装配。 */
class RecipeReadTest {
    private final RecipeRepository recipes = mock(RecipeRepository.class);
    private final DishRepository dishes = mock(DishRepository.class);
    private final RecipeApplicationService service =
            new RecipeApplicationService(recipes, dishes, mock(KitchenAccessService.class));

    @Test
    void customQueriesReadAllJsonColumns() throws IOException {
        Configuration configuration = new Configuration();
        String resource = "mapper/RecipeRepository.xml";
        try (var input = Resources.getResourceAsStream(resource)) {
            new XMLMapperBuilder(input, configuration, resource, configuration.getSqlFragments()).parse();
        }
        for (String query : List.of("selectByDishId", "selectAll")) {
            String statement = RecipeRepository.class.getName() + "." + query;
            var mappings = configuration.getMappedStatement(statement).getResultMaps().get(0).getResultMappings();
            Set<String> jsonFields = mappings.stream()
                    .filter(mapping -> mapping.getTypeHandler() instanceof JacksonTypeHandler)
                    .map(ResultMapping::getProperty).collect(Collectors.toSet());
            assertEquals(Set.of("ingredients", "seasonings", "steps", "nutrition"), jsonFields, query);
        }
    }

    @Test
    void emptyListSkipsDishQuery() {
        assertEquals(List.of(), service.listAll());
        verifyNoInteractions(dishes);
    }

    @Test
    void listKeepsRecipeOrderAndMissingDishesWithOneLookup() {
        when(recipes.selectAll()).thenReturn(List.of(
                new RecipeEntity().setDishId(9L), new RecipeEntity().setDishId(3L)));
        DishEntity dish = new DishEntity().setName("番茄炒蛋");
        dish.setId(3L);
        when(dishes.selectBatchIds(List.of(9L, 3L))).thenReturn(List.of(dish));

        List<RecipeVo> rows = service.listAll();
        assertEquals(List.of(9L, 3L), rows.stream().map(RecipeVo::getDishId).toList());
        assertNull(rows.get(0).getDishName());
        assertEquals("番茄炒蛋", rows.get(1).getDishName());
        verify(dishes).selectBatchIds(List.of(9L, 3L));
        verifyNoMoreInteractions(dishes);
    }
}
