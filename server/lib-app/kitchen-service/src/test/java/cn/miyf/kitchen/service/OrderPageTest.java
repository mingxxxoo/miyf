package cn.miyf.kitchen.service;

import cn.miyf.kitchen.bean.entity.CommentEntity;
import cn.miyf.kitchen.bean.entity.DishEntity;
import cn.miyf.kitchen.bean.entity.OrderEntity;
import cn.miyf.kitchen.bean.entity.OrderItemEntity;
import cn.miyf.kitchen.bean.qo.OrderPageQo;
import cn.miyf.kitchen.bean.vo.OrderVo;
import cn.miyf.kitchen.repository.CommentRepository;
import cn.miyf.kitchen.repository.DishRepository;
import cn.miyf.kitchen.repository.OrderItemRepository;
import cn.miyf.kitchen.repository.OrderRepository;
import cn.miyf.kitchen.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

/** 验证预约分页批量装配的查询次数、顺序和评价归属。 */
@ExtendWith(MockitoExtension.class)
class OrderPageTest {
    @Mock private OrderRepository orders;
    @Mock private OrderItemRepository items;
    @Mock private DishRepository dishes;
    @Mock private UserRepository users;
    @Mock private CommentRepository comments;
    @InjectMocks private OrderApplicationService service;

    @Test
    void emptyPageSkipsRelatedQueries() {
        assertTrue(service.pageAdmin(new OrderPageQo()).records().isEmpty());
        verifyNoInteractions(items, dishes, users, comments);
    }

    @Test
    void loadsSharedDishOnceAndKeepsCommentsSeparate() {
        OrderEntity first = new OrderEntity();
        first.setId(2L);
        first.setUserId(7L);
        OrderEntity second = new OrderEntity();
        second.setId(1L);
        second.setUserId(7L);
        DishEntity dish = new DishEntity();
        dish.setId(3L);
        dish.setCoverImage("cover");
        when(orders.selectAdminPage(any(), any(), any(), any(), any(), anyLong(), anyLong())).thenReturn(List.of(first, second));
        when(items.selectList(any())).thenReturn(List.of(
                new OrderItemEntity().setOrderId(1L).setDishId(3L).setQuantity(1),
                new OrderItemEntity().setOrderId(2L).setDishId(3L).setQuantity(2)));
        when(dishes.selectBatchIds(Set.of(3L))).thenReturn(List.of(dish));
        when(comments.selectList(any())).thenReturn(List.of(
                new CommentEntity().setOrderId(2L).setDishId(3L).setUserId(7L).setStatus("HIDDEN"),
                new CommentEntity().setOrderId(1L).setDishId(3L).setUserId(8L)));

        List<OrderVo> page = service.pageAdmin(new OrderPageQo()).records();
        assertEquals(List.of(2L, 1L), page.stream().map(OrderVo::getId).toList());
        assertEquals(2, page.get(0).getItems().getFirst().getQuantity());
        assertEquals(1, page.get(1).getItems().getFirst().getQuantity());
        assertTrue(page.get(0).getItems().getFirst().getCommented());
        assertFalse(page.get(1).getItems().getFirst().getCommented());
        assertEquals("cover", page.get(1).getItems().getFirst().getCoverImage());
        verify(items).selectList(any());
        verify(comments).selectList(any());
        verify(dishes).selectBatchIds(Set.of(3L));
        verifyNoMoreInteractions(items, comments, dishes);
    }
}
