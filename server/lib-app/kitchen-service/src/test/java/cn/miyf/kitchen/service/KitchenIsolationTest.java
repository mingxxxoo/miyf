package cn.miyf.kitchen.service;

import cn.miyf.common.BusinessException;
import cn.miyf.common.ErrorCode;
import cn.miyf.kitchen.bean.entity.CookingTaskEntity;
import cn.miyf.kitchen.bean.entity.DishEntity;
import cn.miyf.kitchen.bean.entity.KitchenEntity;
import cn.miyf.kitchen.repository.CookingTaskRepository;
import cn.miyf.kitchen.repository.DishRepository;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** 同一历史单位下的两个厨房也不能相互查看菜品与做菜任务。 */
class KitchenIsolationTest {
    @Test
    void sharedLegacyOrganizationDoesNotGrantAccess() {
        KitchenAccessService access = mock(KitchenAccessService.class);
        KitchenEntity kitchen = new KitchenEntity().setOrgUnitId(7L);
        kitchen.setId(1L);
        when(access.requireMemberKitchen()).thenReturn(kitchen);
        DishRepository dishes = mock(DishRepository.class);
        when(dishes.selectById(9L)).thenReturn(new DishEntity().setIsTemplate(true).setKitchenId(2L).setOrgUnitId(7L));
        var templates = new DishTemplateApplicationService(dishes, null, null, null, access, null);
        assertEquals(ErrorCode.FORBIDDEN.getCode(),
                assertThrows(BusinessException.class, () -> templates.detail(9L)).getCode());

        CookingTaskRepository tasks = mock(CookingTaskRepository.class);
        when(tasks.selectById(8L)).thenReturn(new CookingTaskEntity().setKitchenId(2L).setOrgUnitId(7L));
        var cooking = new CookingTaskApplicationService(tasks, null, dishes, null, null, null, access);
        assertEquals(ErrorCode.FORBIDDEN.getCode(),
                assertThrows(BusinessException.class, () -> cooking.detail(8L)).getCode());
    }
}
