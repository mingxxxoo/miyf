package cn.miyf.kitchen.service;

import cn.miyf.auth.security.SecurityUtils;
import cn.miyf.common.BusinessException;
import cn.miyf.common.ErrorCode;
import cn.miyf.common.PageResult;
import cn.miyf.common.query.QueryConditionHolder;
import cn.miyf.kitchen.bean.dto.OrderCreateDto;
import cn.miyf.kitchen.bean.dto.OrderItemCreateDto;
import cn.miyf.kitchen.bean.dto.OrderStatusUpdateDto;
import cn.miyf.kitchen.bean.entity.CommentEntity;
import cn.miyf.kitchen.bean.entity.DishEntity;
import cn.miyf.kitchen.bean.entity.OrderEntity;
import cn.miyf.kitchen.bean.entity.OrderItemEntity;
import cn.miyf.kitchen.bean.entity.UserEntity;
import cn.miyf.kitchen.bean.model.Dish;
import cn.miyf.kitchen.bean.model.Order;
import cn.miyf.kitchen.bean.model.OrderItem;
import cn.miyf.kitchen.bean.model.OrderStatus;
import cn.miyf.kitchen.bean.model.order.OrderStatusMachine;
import cn.miyf.kitchen.bean.qo.OrderPageQo;
import cn.miyf.kitchen.bean.vo.OrderItemVo;
import cn.miyf.kitchen.bean.vo.OrderVo;
import cn.miyf.kitchen.helper.EntityConverters;
import cn.miyf.kitchen.repository.CommentRepository;
import cn.miyf.kitchen.repository.DishRepository;
import cn.miyf.kitchen.repository.OrderItemRepository;
import cn.miyf.kitchen.repository.OrderRepository;
import cn.miyf.kitchen.repository.UserRepository;
import cn.miyf.service.BaseApplicationService;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeMap;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ThreadLocalRandom;
import java.util.stream.Collectors;

/**
 * 预约应用服务：创建扣库存、状态机流转、取消回补。
 * 胡闹厨房：食客须 BOUND 且厨房 OPEN 方可下单；厨师端可处理本厨预约。
 * 食客下单成功后尽力向厨师推送微信订阅消息。
 *
 * @author XieMingJie
 * @since 2026-09-04 17:40
 */
@Service
@RequiredArgsConstructor
public class OrderApplicationService extends BaseApplicationService {

    private static final DateTimeFormatter ORDER_NO_TIME = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");

    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final DishRepository dishRepository;
    private final CommentRepository commentRepository;
    private final UserRepository userRepository;
    private final KitchenAccessService kitchenAccessService;
    private final OrderChefWxNotifyService orderChefWxNotifyService;
    private final OrderDinerWxNotifyService orderDinerWxNotifyService;

    /**
     * 用户创建预约：校验上架 → 原子扣库存 → 写单头与明细。
     * 库存按菜品 ID 升序更新，预约明细按食客选菜顺序保存。
     *
     * @param dto 请求
     * @return 预约 VO（含「厨房收到啦」提示）
     * @history 1.00 2026-09-04 XieMingJie Created.
     */
    @Transactional
    public OrderVo create(OrderCreateDto dto) {
        Long userId = SecurityUtils.currentUserId();
        Long kitchenId = kitchenAccessService.requireBoundKitchen().getId();
        Map<Long, Integer> quantityByDish = mergeQuantities(dto.getItems());
        // 先校验用餐安排，避免无效请求占用库存行锁后再回滚。
        String mealType = normalizeMealType(dto.getMealType());
        String mealTime = normalizeMealTime(dto.getMealTime());
        Integer guestCount = normalizeGuestCount(dto.getGuestCount());
        Map<Long, String> remarkByDish = firstRemarkByDish(dto.getItems());

        List<OrderItem> items = new ArrayList<>();
        Map<Long, OrderItem> limitedItems = new TreeMap<>();
        for (Map.Entry<Long, Integer> entry : quantityByDish.entrySet()) {
            Long dishId = entry.getKey();
            int quantity = entry.getValue();
            Dish dish = EntityConverters.toDish(requireById(dishRepository, dishId, "菜品不存在"));
            requireTrue(kitchenId.equals(dish.getKitchenId()), ErrorCode.FORBIDDEN, "只能预约已绑定厨房的菜品");
            kitchenAccessService.requireBoundToDish(dish);
            requireTrue("ON_SALE".equals(dish.getStatus()) && "APPROVED".equals(dish.getAuditStatus()),
                    ErrorCode.INVALID_STATUS, "菜品未上架，暂时不能预约");
            OrderItem item = new OrderItem();
            item.setDishId(dishId);
            item.setDishName(dish.getName());
            item.setQuantity(quantity);
            item.setUnit(dish.getUnit() == null ? "份" : dish.getUnit());
            item.setRemark(remarkByDish.get(dishId));
            items.add(item);
            if ("LIMITED".equals(dish.getStockType())) {
                limitedItems.put(dishId, item);
            }
        }
        // 与取消回补使用相同的加锁顺序，减少多道菜并发更新时的死锁。
        for (OrderItem item : limitedItems.values()) {
            requireTrue(dishRepository.deductStock(item.getDishId(), item.getQuantity()) > 0,
                    ErrorCode.STOCK_INSUFFICIENT, "「" + item.getDishName() + "」库存不足或暂不可预约");
        }

        Order order = new Order();
        order.setOrderNo(nextOrderNo());
        order.setUserId(userId);
        order.setKitchenId(kitchenId);
        order.setStatus(OrderStatus.PENDING.name());
        order.setRemark(dto.getRemark());
        order.setMealDate(dto.getMealDate());
        order.setMealType(mealType);
        order.setMealTime(mealTime);
        order.setGuestCount(guestCount);
        order.setItems(items);
        Order saved = insertWithItems(order);
        OrderVo vo = toVo(saved);
        vo.setDisplayTip("厨房收到啦");
        // 事务提交后再异步推送，避免占用 DB 连接且防止回滚后误推
        scheduleChefWxNotifyAfterCommit(saved);
        return vo;
    }

    /**
     * 事务提交后异步通知厨师；无事务时直接异步发送。
     *
     * @param order 已落库预约（含明细）
     */
    private void scheduleChefWxNotifyAfterCommit(Order order) {
        Runnable send = () -> {
            try {
                orderChefWxNotifyService.notifyNewOrder(order);
            } catch (Exception ignored) {
                // notifyNewOrder 内部已吞异常；此处兜底避免异步线程中断
            }
        };
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            CompletableFuture.runAsync(send);
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                CompletableFuture.runAsync(send);
            }
        });
    }

    /**
     * 用户端本人预约分页。
     *
     * @param qo 查询条件
     * @return 分页
     * @history 1.00 2026-09-04 XieMingJie Created.
     */
    public PageResult<OrderVo> pageMine(OrderPageQo qo) {
        return QueryConditionHolder.run(qo, "create_time DESC", () -> {
            Long userId = SecurityUtils.currentUserId();
            String status = normalizeStatusFilter(qo.getStatus());
            long page = pageOf(qo);
            long pageSize = pageSizeOf(qo);
            long off = offset(page, pageSize);
            List<OrderVo> records = toVoList(orderRepository.selectUserPage(userId, status, off, pageSize));
            long total = orderRepository.countUserPage(userId, status);
            return PageResult.of(records, total, page, pageSize);
        });
    }

    /**
     * 用户端预约详情（仅本人）。
     *
     * @param id 预约 ID
     * @return 详情
     * @history 1.00 2026-09-04 XieMingJie Created.
     */
    public OrderVo getMine(Long id) {
        Order order = requireOrder(id);
        requireTrue(order.getUserId().equals(SecurityUtils.currentUserId()),
                ErrorCode.FORBIDDEN, "只能查看自己的预约");
        return toVo(order);
    }

    /**
     * 用户取消：仅 PENDING，并回补 LIMITED 库存。
     *
     * @param id 预约 ID
     * @return 取消后预约
     * @history 1.00 2026-09-04 XieMingJie Created.
     */
    @Transactional
    public OrderVo cancelMine(Long id) {
        Order order = requireOrder(id);
        requireTrue(order.getUserId().equals(SecurityUtils.currentUserId()),
                ErrorCode.FORBIDDEN, "只能取消自己的预约");
        OrderStatus current = OrderStatus.from(order.getStatus());
        requireTrue(OrderStatusMachine.canUserCancel(current),
                ErrorCode.INVALID_STATUS, "当前状态不可取消");
        transitAndRestore(order, OrderStatus.CANCELLED);
        OrderVo vo = toVo(requireOrder(id));
        vo.setDisplayTip("这次预约取消啦");
        return vo;
    }

    /**
     * 厨师端本厨房预约分页。
     *
     * @param qo 状态与分页
     * @return 分页
     * @history 1.00 2026-09-15 XieMingJie Created.
     */
    public PageResult<OrderVo> pageChef(OrderPageQo qo) {
        Long kitchenId = kitchenAccessService.requireOwnedKitchen().getId();
        return QueryConditionHolder.run(qo, "create_time DESC", () -> {
            String status = normalizeStatusFilter(qo.getStatus());
            long page = pageOf(qo);
            long pageSize = pageSizeOf(qo);
            List<OrderVo> records = toVoList(orderRepository.selectChefPage(
                    kitchenId, status, offset(page, pageSize), pageSize));
            long total = orderRepository.countChefPage(kitchenId, status);
            return PageResult.of(records, total, page, pageSize);
        });
    }

    /**
     * 厨师端预约详情（须归属本厨）。
     *
     * @param id 预约 ID
     * @return 预约 VO
     * @history 1.00 2026-09-15 XieMingJie Created.
     */
    public OrderVo getChef(Long id) {
        return toVo(requireChefOrder(id));
    }

    /**
     * 厨师处理预约状态流转。
     *
     * @param id  预约 ID
     * @param dto 目标状态
     * @return 更新后预约
     * @history 1.00 2026-09-15 XieMingJie Created.
     */
    @Transactional
    public OrderVo updateStatusChef(Long id, OrderStatusUpdateDto dto) {
        Order order = requireChefOrder(id);
        OrderStatus target = parseStatus(dto.getStatus());
        transitAndRestore(order, target);
        Order updated = requireOrder(id);
        scheduleDinerWxNotifyAfterCommit(updated);
        return toVo(updated);
    }

    /**
     * 事务提交后异步通知食客状态变更。
     *
     * @param order 已更新预约（含明细）
     */
    private void scheduleDinerWxNotifyAfterCommit(Order order) {
        Runnable send = () -> {
            try {
                orderDinerWxNotifyService.notifyStatusChanged(order);
            } catch (Exception ignored) {
                // notify 内部已吞异常
            }
        };
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            CompletableFuture.runAsync(send);
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                CompletableFuture.runAsync(send);
            }
        });
    }

    /** 校验预约归属当前厨师厨房。 */
    private Order requireChefOrder(Long id) {
        Order order = requireOrder(id);
        Long kitchenId = kitchenAccessService.requireOwnedKitchen().getId();
        requireTrue(kitchenId.equals(order.getKitchenId()), ErrorCode.FORBIDDEN, "无权处理该预约");
        return order;
    }

    /**
     * 管理端分页。
     *
     * @param qo 查询条件
     * @return 分页
     * @history 1.00 2026-09-04 XieMingJie Created.
     */
    public PageResult<OrderVo> pageAdmin(OrderPageQo qo) {
        return QueryConditionHolder.run(qo, "create_time DESC", () -> {
            String status = normalizeStatusFilter(qo.getStatus());
            long page = pageOf(qo);
            long pageSize = pageSizeOf(qo);
            long off = offset(page, pageSize);
            List<OrderVo> records = toVoList(orderRepository.selectAdminPage(
                    status, qo.getKeyword(), qo.getKitchenId(), qo.getOrderNo(), qo.getUserId(), off, pageSize));
            List<Long> ids = records.stream().map(OrderVo::getKitchenId).filter(Objects::nonNull).distinct().toList();
            if (!ids.isEmpty()) {
                Map<Long, String> names = kitchenAccessService.kitchenNames(ids);
                records.forEach(row -> row.setKitchenName(names.get(row.getKitchenId())));
            }
            long total = orderRepository.countAdminPage(status, qo.getKeyword(), qo.getKitchenId(), qo.getOrderNo(), qo.getUserId());
            return PageResult.of(records, total, page, pageSize);
        });
    }

    /**
     * 管理端详情。
     *
     * @param id 预约 ID
     * @return 详情
     * @history 1.00 2026-09-04 XieMingJie Created.
     */
    public OrderVo getAdmin(Long id) {
        return toVo(requireOrder(id));
    }

    /**
     * 管理端状态流转；取消时回补库存。
     *
     * @param id  预约 ID
     * @param dto 目标状态
     * @return 更新后预约
     * @history 1.00 2026-09-04 XieMingJie Created.
     */
    @Transactional
    public OrderVo updateStatusAdmin(Long id, OrderStatusUpdateDto dto) {
        Order order = requireOrder(id);
        OrderStatus target = parseStatus(dto.getStatus());
        assertAdminPermissionForTarget(target);
        transitAndRestore(order, target);
        return toVo(requireOrder(id));
    }

    /**
     * 插入预约头并写入明细；明细 orderId 绑定头表主键。
     *
     * @param order 预约（含明细）
     * @return 含明细的预约
     * @history 1.00 2026-09-09 XieMingJie Created.
     */
    private Order insertWithItems(Order order) {
        OrderEntity entity = EntityConverters.toOrderEntity(order);
        insert(orderRepository, entity);
        Instant now = Instant.now();
        List<OrderItem> items = order.getItems() == null ? List.of() : order.getItems();
        for (OrderItem item : items) {
            OrderItemEntity itemEntity = new OrderItemEntity();
            itemEntity.setOrderId(entity.getId());
            itemEntity.setDishId(item.getDishId());
            itemEntity.setDishName(item.getDishName());
            itemEntity.setQuantity(item.getQuantity());
            // 未传单位时默认「份」，与前端展示约定一致
            itemEntity.setUnit(item.getUnit() == null ? "份" : item.getUnit());
            itemEntity.setRemark(item.getRemark());
            itemEntity.setCreateTime(now);
            orderItemRepository.insert(itemEntity);
            item.setId(itemEntity.getId());
            item.setOrderId(entity.getId());
            item.setCreateTime(now);
        }
        Order saved = EntityConverters.toOrder(entity, null);
        saved.setItems(new ArrayList<>(items));
        return saved;
    }

    /**
     * 按 ID 加载预约并装载明细，不存在则抛出。
     *
     * @param id 预约 ID
     * @return 含明细的预约
     * @history 1.00 2026-09-09 XieMingJie Created.
     */
    private Order requireOrder(Long id) {
        return enrichItems(EntityConverters.toOrder(requireById(orderRepository, id, "预约不存在"), null));
    }

    /**
     * 装载预约明细列表。
     *
     * @param order 预约头
     * @return 含明细的预约
     * @history 1.00 2026-09-09 XieMingJie Created.
     */
    private Order enrichItems(Order order) {
        if (order == null) {
            return null;
        }
        List<OrderItemEntity> items = orderItemRepository.selectByOrderId(order.getId());
        order.setItems(items.stream().map(EntityConverters::toOrderItem).toList());
        return order;
    }

    /**
     * 状态流转；目标为 CANCELLED 时回补 LIMITED 份数。
     * 乐观锁更新失败表示并发冲突，需刷新后重试。
     *
     * @param order  当前预约（含明细）
     * @param target 目标状态
     * @history 1.00 2026-09-04 XieMingJie Created.
     */
    private void transitAndRestore(Order order, OrderStatus target) {
        OrderStatus from = OrderStatus.from(order.getStatus());
        OrderStatusMachine.assertTransit(from, target);
        // updateStatus 仅当当前状态仍为 from 时成功
        boolean updated = orderRepository.updateStatus(order.getId(), from.name(), target.name()) > 0;
        requireTrue(updated, ErrorCode.CONFLICT, "预约状态已变更，请刷新后重试");
        if (target == OrderStatus.CANCELLED) {
            restoreStock(order);
        }
    }

    /**
     * 取消时回补 LIMITED 菜品份数；UNLIMITED 不处理。
     *
     * @param order 预约（含明细）
     * @history 1.00 2026-09-04 XieMingJie Created.
     */
    private void restoreStock(Order order) {
        if (order.getItems() == null) {
            return;
        }
        // 与下单扣减保持相同顺序，SQL 仅回补限量菜品。
        order.getItems().stream()
                .sorted(Comparator.comparing(OrderItem::getDishId))
                .forEach(item -> dishRepository.restoreStock(item.getDishId(), item.getQuantity()));
    }

    /**
     * 管理端按目标状态校验权限码。
     *
     * @param target 目标状态
     * @history 1.00 2026-09-04 XieMingJie Created.
     */
    private void assertAdminPermissionForTarget(OrderStatus target) {
        var principal = SecurityUtils.requireAdmin();
        String required = switch (target) {
            case CANCELLED -> "kitchen:order:cancel";
            case COMPLETED -> "kitchen:order:complete";
            default -> "kitchen:order:update";
        };
        requireTrue(principal.hasPermission(required), ErrorCode.FORBIDDEN, "没有权限执行该状态变更");
    }

    /** 按首次选菜顺序合并份数，在扣库存前拦截无效明细和超出整数范围的总份数。 */
    private Map<Long, Integer> mergeQuantities(List<OrderItemCreateDto> items) {
        requireTrue(items != null && !items.isEmpty(), ErrorCode.BAD_REQUEST, "请至少选择一道菜");
        Map<Long, Integer> merged = new LinkedHashMap<>();
        for (OrderItemCreateDto item : items) {
            requireTrue(item != null && item.getDishId() != null, ErrorCode.BAD_REQUEST, "预约菜品不能为空");
            requireTrue(item.getQuantity() != null && item.getQuantity() > 0,
                    ErrorCode.BAD_REQUEST, "预约份数必须大于 0");
            long total = (long) merged.getOrDefault(item.getDishId(), 0) + item.getQuantity();
            requireTrue(total <= Integer.MAX_VALUE, ErrorCode.BAD_REQUEST, "同一菜品的预约份数过多");
            merged.put(item.getDishId(), (int) total);
        }
        return merged;
    }

    private Map<Long, String> firstRemarkByDish(List<OrderItemCreateDto> items) {
        Map<Long, String> remarks = new LinkedHashMap<>();
        for (OrderItemCreateDto item : items) {
            remarks.putIfAbsent(item.getDishId(), item.getRemark());
        }
        return remarks;
    }

    private String nextOrderNo() {
        int suffix = ThreadLocalRandom.current().nextInt(10000);
        return "R" + LocalDateTime.now().format(ORDER_NO_TIME) + String.format("%04d", suffix);
    }

    private String normalizeStatusFilter(String status) {
        if (status == null || status.isBlank()) {
            return null;
        }
        return parseStatus(status).name();
    }

    private OrderStatus parseStatus(String status) {
        try {
            return OrderStatus.from(status.trim().toUpperCase());
        } catch (Exception ex) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "预约状态无效");
        }
    }

    private OrderVo toVo(Order order) {
        return toVo(order, resolveNicknameMap(List.of(order)), resolveCoverImages(order.getItems()),
                resolveComments(List.of(order.getId())));
    }

    /**
     * 按页批量加载明细、昵称、菜品封面和评价状态，沿用预约头的分页顺序。
     *
     * @param rows 已按当前角色权限过滤的预约头
     * @return 含明细的预约列表
     */
    private List<OrderVo> toVoList(List<OrderEntity> rows) {
        if (rows.isEmpty()) {
            return List.of();
        }
        List<Long> orderIds = rows.stream().map(OrderEntity::getId).toList();
        Map<Long, List<OrderItemEntity>> byOrder = orderItemRepository.selectList(
                Wrappers.<OrderItemEntity>query().in("order_id", orderIds).orderByAsc("create_time"))
                .stream().collect(Collectors.groupingBy(OrderItemEntity::getOrderId));
        List<Order> orders = rows.stream()
                .map(row -> EntityConverters.toOrder(row, byOrder.getOrDefault(row.getId(), List.of())))
                .toList();
        Map<Long, String> nicknames = resolveNicknameMap(orders);
        Map<Long, String> covers = resolveCoverImages(orders.stream().flatMap(o -> o.getItems().stream()).toList());
        Set<CommentKey> comments = resolveComments(orderIds);
        return orders.stream().map(o -> toVo(o, nicknames, covers, comments)).toList();
    }

    private OrderVo toVo(Order order, Map<Long, String> nicknames, Map<Long, String> coverByDishId,
                         Set<CommentKey> comments) {
        List<OrderItemVo> items = order.getItems() == null ? List.of() : order.getItems().stream()
                .map(item -> new OrderItemVo()
                        .setId(item.getId())
                        .setDishId(item.getDishId())
                        .setDishName(item.getDishName())
                        .setCoverImage(coverByDishId.get(item.getDishId()))
                        .setQuantity(item.getQuantity())
                        .setUnit(item.getUnit())
                        .setRemark(item.getRemark())
                        .setCommented(comments.contains(new CommentKey(order.getId(), item.getDishId(), order.getUserId()))))
                .toList();
        return new OrderVo()
                .setId(order.getId())
                .setOrderNo(order.getOrderNo())
                .setUserId(order.getUserId())
                .setUserNickname(order.getUserId() == null ? null : nicknames.get(order.getUserId()))
                .setKitchenId(order.getKitchenId())
                .setStatus(order.getStatus())
                .setRemark(order.getRemark())
                .setMealDate(order.getMealDate())
                .setMealType(order.getMealType())
                .setMealTime(order.getMealTime())
                .setGuestCount(order.getGuestCount())
                .setCreateTime(order.getCreateTime())
                .setLastModifyTime(order.getLastModifyTime())
                .setItems(items);
    }

    private static final Set<String> MEAL_TYPES = Set.of("BREAKFAST", "LUNCH", "DINNER", "SNACK", "OTHER");

    private String normalizeMealType(String mealType) {
        if (mealType == null || mealType.isBlank()) {
            return null;
        }
        String normalized = mealType.trim().toUpperCase();
        requireTrue(MEAL_TYPES.contains(normalized), ErrorCode.BAD_REQUEST, "餐次无效");
        return normalized;
    }

    private String normalizeMealTime(String mealTime) {
        if (mealTime == null || mealTime.isBlank()) {
            return null;
        }
        String t = mealTime.trim();
        requireTrue(t.matches("^([01]\\d|2[0-3]):[0-5]\\d$"), ErrorCode.BAD_REQUEST, "用餐时间格式应为 HH:mm");
        return t;
    }

    private Integer normalizeGuestCount(Integer guestCount) {
        if (guestCount == null) {
            return null;
        }
        requireTrue(guestCount >= 1 && guestCount <= 50, ErrorCode.BAD_REQUEST, "用餐人数须在 1～50");
        return guestCount;
    }

    private Map<Long, String> resolveNicknameMap(Collection<Order> orders) {
        if (orders == null || orders.isEmpty()) {
            return Map.of();
        }
        Set<Long> userIds = orders.stream()
                .map(Order::getUserId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (userIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, String> nicknames = new LinkedHashMap<>();
        for (UserEntity user : userRepository.selectBatchIds(userIds)) {
            if (user != null && user.getId() != null) {
                nicknames.put(user.getId(), user.getNickname());
            }
        }
        return nicknames;
    }

    private record CommentKey(Long orderId, Long dishId, Long userId) {}

    /**
     * 按预约、菜品和下单用户批量判断是否已评价。隐藏的评价仍占用评价资格。
     *
     * @param orderIds 已授权的预约 ID
     * @return 已评价的明细标识
     * @history 1.00 2026-09-11 XieMingJie Created.
     */
    private Set<CommentKey> resolveComments(List<Long> orderIds) {
        if (orderIds.isEmpty()) {
            return Set.of();
        }
        return commentRepository.selectList(Wrappers.<CommentEntity>query()
                        .select("order_id", "dish_id", "user_id").in("order_id", orderIds))
                .stream()
                .filter(c -> c.getDishId() != null && c.getUserId() != null)
                .map(c -> new CommentKey(c.getOrderId(), c.getDishId(), c.getUserId()))
                .collect(Collectors.toSet());
    }

    /**
     * 按菜品 ID 去重后批量解析预约明细的封面。
     *
     * @param items 明细
     * @return dishId → coverImage
     * @history 1.00 2026-09-06 XieMingJie Created.
     */
    private Map<Long, String> resolveCoverImages(List<OrderItem> items) {
        if (items == null || items.isEmpty()) {
            return Map.of();
        }
        Set<Long> dishIds = items.stream()
                .map(OrderItem::getDishId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Map<Long, String> covers = new LinkedHashMap<>();
        if (dishIds.isEmpty()) {
            return covers;
        }
        for (DishEntity dish : dishRepository.selectBatchIds(dishIds)) {
            if (dish.getCoverImage() != null && !dish.getCoverImage().isBlank()) {
                covers.put(dish.getId(), dish.getCoverImage());
            }
        }
        return covers;
    }
}
