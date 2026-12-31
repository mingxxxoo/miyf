package cn.miyf.kitchen.controller.admin;

import cn.miyf.auth.security.MiyfPermission;
import cn.miyf.common.query.CursorExport;
import cn.miyf.kitchen.bean.qo.BindingPageQo;
import cn.miyf.kitchen.bean.qo.CommentPageQo;
import cn.miyf.kitchen.bean.qo.DishPageQo;
import cn.miyf.kitchen.bean.qo.KitchenPageQo;
import cn.miyf.kitchen.bean.qo.OrderPageQo;
import cn.miyf.kitchen.bean.qo.UserPageQo;
import cn.miyf.kitchen.repository.CommentRepository;
import cn.miyf.kitchen.repository.DishRepository;
import cn.miyf.kitchen.repository.KitchenBindingRepository;
import cn.miyf.kitchen.repository.KitchenRepository;
import cn.miyf.kitchen.repository.OrderRepository;
import cn.miyf.kitchen.repository.UserRepository;
import cn.miyf.kitchen.security.KitchenAdminPopedom;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.util.List;

/** 厨房管理列表导出。逐项沿用列表读取权限，排除手机号、微信号等未开放下载的字段。 */
@RestController
@KitchenAdminPopedom
@RequiredArgsConstructor
@RequestMapping("/admin")
public class AdminExcelController {
    private final CursorExport export;

    /** 按预约筛选条件导出，每份预约占一行。 */
    @PostMapping("/orders/export")
    @MiyfPermission(code = "kitchen:order:list")
    public void orders(@RequestBody OrderPageQo query, @RequestParam(required = false) List<String> columns,
                       HttpServletResponse response) throws IOException {
        export.write(response, OrderRepository.class, query, "预约列表",
                List.of("预约单号", "所属厨房", "用餐时间", "菜品", "状态", "创建时间"), columns, AdminExcelController::format);
    }

    /** 导出审核信息，不包含评分、订单及库存。 */
    @PostMapping("/dishes/export")
    @MiyfPermission(code = "kitchen:dish:list")
    public void dishes(@RequestBody DishPageQo query, @RequestParam(required = false) List<String> columns,
                       HttpServletResponse response) throws IOException {
        export.write(response, DishRepository.class, query, "菜品审核",
                List.of("菜品名称", "厨房编号", "分类", "审核状态", "菜品描述", "驳回原因", "上架状态"), columns, AdminExcelController::format);
    }

    /** 导出评价审核结果。 */
    @PostMapping("/comments/export")
    @MiyfPermission(code = "kitchen:comment:list")
    public void comments(@RequestBody CommentPageQo query, @RequestParam(required = false) List<String> columns,
                         HttpServletResponse response) throws IOException {
        export.write(response, CommentRepository.class, query, "评价列表",
                List.of("菜品", "评分", "状态", "时间"), columns,
                (key, value) -> "状态".equals(key) && "PENDING".equals(value) ? "待处理" : format(key, value));
    }

    /** 导出厨房基础信息。 */
    @PostMapping("/kitchens/export")
    @MiyfPermission(code = "kitchen:kitchen:list")
    public void kitchens(@RequestBody KitchenPageQo query, @RequestParam(required = false) List<String> columns,
                         HttpServletResponse response) throws IOException {
        export.write(response, KitchenRepository.class, query, "厨房列表",
                List.of("厨房名称", "负责人编号", "简介", "状态", "创建时间"), columns, AdminExcelController::format);
    }

    /** 导出绑定关系。 */
    @PostMapping("/bindings/export")
    @MiyfPermission(code = "kitchen:binding:list")
    public void bindings(@RequestBody BindingPageQo query, @RequestParam(required = false) List<String> columns,
                         HttpServletResponse response) throws IOException {
        export.write(response, KitchenBindingRepository.class, query, "绑定关系",
                List.of("用户", "厨房", "申请时间", "状态"), columns, AdminExcelController::format);
    }

    /** 导出用户公开基础字段。 */
    @PostMapping("/users/export")
    @MiyfPermission(code = "user:list")
    public void users(@RequestBody UserPageQo query, @RequestParam(required = false) List<String> columns,
                      HttpServletResponse response) throws IOException {
        export.write(response, UserRepository.class, query, "用户列表",
                List.of("昵称", "用户编号", "加入日期", "状态"), columns, AdminExcelController::format);
    }

    private static String format(String key, String value) {
        if (!key.endsWith("状态")) return value;
        return switch (value) {
            case "PENDING" -> "待确认";
            case "CONFIRMED" -> "已确认";
            case "PREPARING" -> "准备中";
            case "READY" -> "待取餐";
            case "COMPLETED" -> "已完成";
            case "CANCELLED" -> "已取消";
            case "DRAFT" -> "审核状态".equals(key) ? "待提交" : "草稿";
            case "PENDING_REVIEW" -> "待审核";
            case "APPROVED" -> "已通过";
            case "REJECTED" -> "审核状态".equals(key) ? "已驳回" : "已拒绝";
            case "ON_SALE" -> "已上架";
            case "OFF_SALE" -> "已下架";
            case "NORMAL" -> "显示中";
            case "HIDDEN" -> "已隐藏";
            case "OPEN" -> "营业";
            case "CLOSED" -> "停业";
            case "BANNED" -> "封禁";
            case "BOUND" -> "已绑定";
            case "UNBOUND" -> "已解除";
            case "ENABLED", "ACTIVE" -> "正常";
            case "DISABLED" -> "停用";
            default -> value;
        };
    }
}
