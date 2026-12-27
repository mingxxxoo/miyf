package cn.miyf.kitchen.service;

import cn.miyf.common.BusinessException;
import cn.miyf.kitchen.bean.dto.KitchenIngredientDto;
import cn.miyf.kitchen.bean.entity.KitchenEntity;
import cn.miyf.kitchen.repository.KitchenIngredientRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DuplicateKeyException;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.anyLong;
import static org.mockito.Mockito.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 验证原料维护的厨房范围、输入归一化及写入失败处理。 */
class KitchenIngredientServiceTest {
    private final KitchenAccessService access = mock(KitchenAccessService.class);
    private final KitchenIngredientRepository repository = mock(KitchenIngredientRepository.class);
    private final KitchenIngredientService service = new KitchenIngredientService(access, repository);
    private final KitchenIngredientDto item = new KitchenIngredientDto(" 番茄 ", " 蔬菜 ", " 个 ", null);

    @BeforeEach
    void prepareKitchen() {
        KitchenEntity kitchen = new KitchenEntity();
        kitchen.setId(12L);
        when(access.requireOwnedKitchen()).thenReturn(kitchen);
    }

    @Test
    void usesOwnedKitchenAndTrimsInput() {
        service.list();
        verify(repository).list(12L);
        service.save(null, item);
        verify(repository).insert(eq(12L), anyLong(), eq(new KitchenIngredientDto("番茄", "蔬菜", "个", "")));
    }

    @Test
    void rejectsMissingOrForeignRows() {
        assertThrows(BusinessException.class, () -> service.save(9L, item));
        assertThrows(BusinessException.class, () -> service.delete(9L));
        verify(repository).update(12L, 9L, item);
        verify(repository).delete(12L, 9L);
    }

    @Test
    void disabledIconOnlyAllowedForOriginalRow() {
        item.setIconKey("img_123");
        assertThrows(BusinessException.class, () -> service.save(null, item));
        when(repository.canUseIcon(12L, 9L, "img_123")).thenReturn(true);
        when(repository.update(12L, 9L, item)).thenReturn(1);
        service.save(9L, item);
        verify(repository).update(12L, 9L, item);
    }

    @Test
    void translatesDuplicateName() {
        when(repository.update(12L, 9L, item)).thenThrow(new DuplicateKeyException("duplicate"));
        assertThrows(BusinessException.class, () -> service.save(9L, item));
    }
}
