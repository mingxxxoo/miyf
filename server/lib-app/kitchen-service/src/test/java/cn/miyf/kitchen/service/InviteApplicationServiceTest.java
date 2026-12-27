package cn.miyf.kitchen.service;

import cn.miyf.common.BusinessException;
import cn.miyf.kitchen.bean.entity.KitchenEntity;
import cn.miyf.kitchen.bean.entity.KitchenInviteEntity;
import cn.miyf.kitchen.repository.KitchenInviteRepository;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** 验证首次取码时并发创建、主动换码及失效后提交申请的处理。 */
class InviteApplicationServiceTest {
    private final KitchenInviteRepository invites = mock(KitchenInviteRepository.class);
    private final KitchenAccessService access = mock(KitchenAccessService.class);
    private final InviteApplicationService service = new InviteApplicationService(invites, access);

    InviteApplicationServiceTest() {
        KitchenEntity kitchen = new KitchenEntity();
        kitchen.setId(6L);
        when(access.requireOwnedKitchen()).thenReturn(kitchen);
    }

    @Test
    void firstReadRechecksAfterAcquiringKitchenLock() {
        KitchenInviteEntity existing = new KitchenInviteEntity().setKitchenId(6L).setCode("TESTCODE");
        when(invites.selectActiveByKitchenId(6L)).thenReturn(null, existing);
        assertEquals("TESTCODE", service.getMine().getCode());
        var calls = inOrder(invites);
        calls.verify(invites).selectActiveByKitchenId(6L);
        calls.verify(invites).lockKitchen(6L);
        calls.verify(invites).selectActiveByKitchenId(6L);
        calls.verifyNoMoreInteractions();
    }

    @Test
    void rotationRevokesAllActiveCodesBeforeInsert() {
        assertEquals(8, service.rotateMine().getCode().length());
        var calls = inOrder(invites);
        calls.verify(invites).lockKitchen(6L);
        calls.verify(invites).revokeActive(6L);
        calls.verify(invites).insert(any(KitchenInviteEntity.class));
    }

    @Test
    void invalidatedBetweenValidationAndSubmission() {
        when(invites.incrementUsedCount(8L)).thenReturn(1, 0);
        service.markUsed(8L);
        assertThrows(BusinessException.class, () -> service.markUsed(8L));
    }
}
