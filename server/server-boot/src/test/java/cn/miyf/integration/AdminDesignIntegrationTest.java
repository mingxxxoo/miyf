package cn.miyf.integration;

import cn.miyf.MiyfApplication;
import cn.miyf.auth.security.LoginUserContext;
import cn.miyf.bean.dto.SysDictTypeSaveDto;
import cn.miyf.common.BusinessException;
import cn.miyf.health.service.HealthCrudApplicationService;
import cn.miyf.kitchen.bean.dto.CommentCreateDto;
import cn.miyf.kitchen.bean.dto.IngredientIconDto;
import cn.miyf.kitchen.bean.qo.BindingPageQo;
import cn.miyf.kitchen.bean.qo.CommentPageQo;
import cn.miyf.kitchen.bean.qo.DishPageQo;
import cn.miyf.kitchen.bean.qo.KitchenPageQo;
import cn.miyf.kitchen.bean.qo.OrderPageQo;
import cn.miyf.kitchen.bean.qo.UserPageQo;
import cn.miyf.kitchen.controller.IngredientIconResourceController;
import cn.miyf.kitchen.controller.admin.AdminExcelController;
import cn.miyf.kitchen.repository.IngredientCatalogRepository;
import cn.miyf.kitchen.service.CommentApplicationService;
import cn.miyf.kitchen.service.DashboardApplicationService;
import cn.miyf.kitchen.service.OperationLogApplicationService;
import cn.miyf.kitchen.service.OrderApplicationService;
import cn.miyf.kitchen.service.UserApplicationService;
import cn.miyf.permission.controller.TableExcelController;
import cn.miyf.permission.service.PermissionApplicationService;
import cn.miyf.service.SystemDictApplicationService;
import cn.miyf.support.AbstractIntegrationTest;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayInputStream;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 在临时数据库中验证评价审核、跨应用字典和管理端统计。 */
@SpringBootTest(classes = MiyfApplication.class)
@ActiveProfiles("test")
@Transactional
class AdminDesignIntegrationTest extends AbstractIntegrationTest {
    @Autowired private JdbcTemplate db;
    @Autowired private AdminExcelController excel;
    @Autowired private UserApplicationService users;
    @Autowired private TableExcelController tables;
    @Autowired private PermissionApplicationService permissions;
    @Autowired private IngredientCatalogRepository ingredientCatalog;
    @Autowired private IngredientIconResourceController iconResources;

    /** 迁移后的图标可独立读取，停用和改名保留图片，替换图片不改变食材引用。 */
    @Test
    void ingredientIconImages() throws Exception {
        var icons = ingredientCatalog.icons();
        assertEquals(46, icons.size());
        for (var icon : icons) {
            var path = (String) icon.get("imagePath");
            assertTrue(path.startsWith("/r/ingredient-icons/v1/"));
            assertTrue(path.endsWith(".svg"));
            String svg = ingredientCatalog.imageSvg(path).orElseThrow();
            assertTrue(svg.startsWith("<svg "));
            assertFalse(svg.contains("data:image"));
            assertFalse(svg.contains("<image"));
        }
        var tomato = new IngredientIconDto("番茄", "西红柿", null, 10, false);
        assertEquals(1, ingredientCatalog.updateIcon(tomato));
        var resource = iconResources.image("1");
        assertEquals("image/svg+xml", resource.getHeaders().getContentType().toString());
        assertTrue(resource.getStatusCode().is2xxSuccessful());
        var replacement = "<svg xmlns=\"http://www.w3.org/2000/svg\"><circle r=\"4\"/></svg>";
        assertEquals(1, ingredientCatalog.updateIcon(tomato.setImagePath("/r/ingredient-icons/v1/77.svg").setSvg(replacement)));
        assertEquals(replacement, ingredientCatalog.imageSvg(tomato.getImagePath()).orElseThrow());
        tomato.setSvg(null);
        assertEquals(1, ingredientCatalog.updateIcon(tomato.setImagePath("/r/42")));
        assertEquals(404, iconResources.image("1").getStatusCode().value());
        assertTrue(ingredientCatalog.icons().stream().anyMatch(icon ->
                "番茄".equals(icon.get("iconKey")) && "/r/42".equals(icon.get("imagePath"))));
    }

    /** 字典项必须按文本输出，角色成员导出应保留原始用户编号。 */
    @Test
    void exportTextAndRoleMembers() throws Exception {
        asAdmin(30001L, "sys:dict:list");
        var principal = LoginUserContext.get();
        SecurityContextHolder.getContext().setAuthentication(
                UsernamePasswordAuthenticationToken.authenticated(principal, null, principal.getAuthorities()));
        try {
            var request = new MockHttpServletRequest();
            request.setContent("""
                    [["字典值"],["=1+2"]]
                    """.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            var response = new MockHttpServletResponse();
            tables.convert(request, response);
            try (var book = new XSSFWorkbook(new ByteArrayInputStream(response.getContentAsByteArray()))) {
                assertEquals("=1+2", book.getSheetAt(0).getRow(1).getCell(0).getStringCellValue());
            }
            var members = new MockHttpServletResponse();
            permissions.exportRoleUsers(20001L, members);
            try (var book = new XSSFWorkbook(new ByteArrayInputStream(members.getContentAsByteArray()))) {
                assertEquals("30001", book.getSheetAt(0).getRow(1).getCell(3).getStringCellValue());
            }
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    @Test
    void deepPageAndStreamingExportKeepFiltersAndExactIds() throws Exception {
        asAdmin(30001L, "user:list", "kitchen:order:list", "kitchen:binding:list",
                "kitchen:dish:list", "kitchen:kitchen:list", "kitchen:comment:list");
        SecurityContextHolder.getContext().setAuthentication(
                UsernamePasswordAuthenticationToken.authenticated(LoginUserContext.get(), null, List.of()));
        try {
            verifyDeepExport();
            excel.orders(new OrderPageQo(), null, new MockHttpServletResponse());
            excel.dishes(new DishPageQo(), null, new MockHttpServletResponse());
            excel.comments(new CommentPageQo(), null, new MockHttpServletResponse());
            excel.bindings(new BindingPageQo(), null, new MockHttpServletResponse());
            excel.kitchens(new KitchenPageQo(), null, new MockHttpServletResponse());
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    private void verifyDeepExport() throws Exception {
        db.update("""
                INSERT INTO kitchen_user(id,openid,nickname,create_time)
                SELECT 9007199254740993+n,'test-user-'||n,'batch-'||n,now()
                FROM generate_series(1,10002) AS n
                """);
        UserPageQo query = new UserPageQo();
        query.setKeyword("batch-");
        query.setRows(10);
        query.setPage(1001);
        var page = users.pageAdmin(query);
        assertEquals(2, page.records().size());
        assertEquals("batch-2", page.records().getFirst().getNickname());
        query.setSelectedIds(List.of(9007199254740994L, 9007199254740995L));
        assertThrows(BusinessException.class, () ->
                excel.users(query, List.of("手机"), new MockHttpServletResponse()));
        var response = new MockHttpServletResponse();
        excel.users(query, List.of("昵称", "用户编号"), response);
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(response.getContentAsByteArray()))) {
            var sheet = book.getSheetAt(0);
            assertEquals(3, sheet.getPhysicalNumberOfRows());
            assertEquals("9007199254740995", sheet.getRow(1).getCell(1).getStringCellValue());
        }
        query.setSelectedIds(null);
        query.setKeyword("batch-1");
        var all = new MockHttpServletResponse();
        excel.users(query, null, all);
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(all.getContentAsByteArray()))) {
            assertEquals(1115, book.getSheetAt(0).getPhysicalNumberOfRows());
        }
    }
    @Autowired private CommentApplicationService comments;
    @Autowired private SystemDictApplicationService dictionaries;
    @Autowired private DashboardApplicationService dashboard;
    @Autowired private OrderApplicationService orders;
    @Autowired private HealthCrudApplicationService health;
    @Autowired private OperationLogApplicationService logs;

    /** 在工作流引擎建表前初始化空业务库。 */
    @DynamicPropertySource
    static void migrateTestDatabase(DynamicPropertyRegistry registry) {
        Flyway.configure().dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
                .locations("classpath:db/migration/postgresql").placeholderReplacement(false).load().migrate();
    }

    @Test
    void restoredMenusAreVisible() {
        assertEquals(2, db.queryForObject("SELECT count(*) FROM sys_menu WHERE visible AND path IN "
                + "('/kitchen/dishes', '/kitchen/ingredients')", Integer.class));
    }

    @Test
    void dictionaryScopesAreIndependent() {
        var dto = new SysDictTypeSaveDto().setCode("test_scope").setName("测试").setApplication("health");
        var type = dictionaries.createType(dto);
        assertTrue(dictionaries.listItemsByTypeCode("test_scope", false, "health").isEmpty());
        assertThrows(BusinessException.class, () -> dictionaries.listItemsByTypeCode("test_scope", false));
        assertThrows(BusinessException.class, () -> dictionaries.createType(dto));
        assertThrows(BusinessException.class, () -> dictionaries.updateType(type.getId(), dto.setApplication("globe")));
        dictionaries.createType(dto);
        assertTrue(dictionaries.listItemsByTypeCode("test_scope", false).isEmpty());
    }

    @Test
    void approvalControlsRatingAndDashboard() {
        db.update("INSERT INTO kitchen_user(id,openid,nickname,is_diner) VALUES (9971,'review-it','测试食客',true)");
        db.update("INSERT INTO kitchen_user(id,openid,nickname) VALUES (9975,'review-chef','测试厨师')");
        db.update("INSERT INTO kitchen(id,owner_user_id,name) VALUES (9976,9975,'测试厨房')");
        db.update("INSERT INTO kitchen_binding(id,kitchen_id,diner_user_id,status) VALUES (9977,9976,9971,'BOUND')");
        db.update("INSERT INTO dish(id,kitchen_id,name,status,audit_status) VALUES (9972,9976,'测试菜品','ON_SALE','APPROVED')");
        db.update("INSERT INTO kitchen_order(id,user_id,kitchen_id,order_no,status) VALUES (9973,9971,9976,'TEST9973','COMPLETED')");
        db.update("INSERT INTO kitchen_order_item(id,order_id,dish_id,dish_name,quantity) VALUES (9974,9973,9972,'测试菜品',2)");
        asUser(9971L, "test");
        var review = comments.create(new CommentCreateDto().setDishId(9972L).setOrderId(9973L).setRating(5));
        assertEquals("PENDING", review.getStatus());
        assertEquals(0, comments.pageByDish(9972L, new CommentPageQo()).total());
        asAdmin(30001L);
        var query = new OrderPageQo();
        query.setKeyword("测试食客");
        assertEquals(1, orders.pageAdmin(query).total());
        assertEquals("测试厨房", orders.pageAdmin(query).records().getFirst().getKitchenName());
        assertEquals("测试菜品", comments.pageAdmin(new CommentPageQo().setStatus("PENDING"))
                .records().getFirst().getDishName());
        query.setKitchenId(9975L);
        assertEquals(0, orders.pageAdmin(query).total());
        for (int days : new int[]{7, 14, 30}) {
            var stats = dashboard.stats(days);
            assertEquals(days, stats.getReservationTrend().size());
            assertEquals(days, stats.getPreviousTrend().size());
            assertEquals(1, stats.getPendingReviews());
            assertEquals("9972", stats.getHotDishes().getFirst().getDishId());
        }
        assertThrows(BusinessException.class, () -> comments.restore(review.getId()));
        comments.approve(review.getId());
        assertEquals(1, comments.pageAdmin(new CommentPageQo().setStatus("PROCESSED")).total());
        assertEquals(1, db.queryForObject("SELECT rating_count FROM dish WHERE id=9972", Integer.class));
        assertThrows(BusinessException.class, () -> comments.approve(review.getId()));
        comments.hide(review.getId());
        assertEquals(0, db.queryForObject("SELECT rating_count FROM dish WHERE id=9972", Integer.class));
        assertEquals("NORMAL", comments.restore(review.getId()).getStatus());
    }

    @Test
    void overviewQueriesRunWithinScope() {
        asAdmin(30001L);
        assertNotNull(health.overview().getDailySamples());
        assertNotNull(logs.dailyCounts());
        assertThrows(BusinessException.class, () -> dashboard.stats(0));
    }
}
