package cn.miyf.kitchen.controller.admin;

import cn.miyf.auth.security.AuthPrincipal;
import cn.miyf.auth.security.LoginUserContext;
import cn.miyf.auth.security.PrincipalType;
import cn.miyf.common.BusinessException;
import cn.miyf.kitchen.bean.dto.IngredientIconDto;
import cn.miyf.kitchen.repository.IngredientCatalogRepository;
import cn.miyf.oss.bean.entity.SysResourceIndexEntity;
import cn.miyf.oss.enums.FileAccessPermission;
import cn.miyf.oss.service.FileResourceApplicationService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** 校验系统目录的账号边界和自定义图片来源。 */
class IngredientCatalogControllerTest {
    private final IngredientCatalogRepository repository = mock(IngredientCatalogRepository.class);
    private final FileResourceApplicationService files = mock(FileResourceApplicationService.class);
    private final IngredientCatalogController controller = new IngredientCatalogController(repository, files);

    @AfterEach
    void clearPrincipal() {
        LoginUserContext.clear();
    }

    @Test
    void ordinaryUserCannotMaintainCatalog() {
        LoginUserContext.set(new AuthPrincipal(1L, "user", PrincipalType.USER, List.of(), true));
        assertThrows(BusinessException.class, controller::list);
        assertThrows(BusinessException.class, () -> controller.icon(new IngredientIconDto()));
        assertThrows(BusinessException.class, () -> controller.save(null, true, null));
        verifyNoInteractions(repository, files);
    }

    @Test
    void onlyPublicPermanentKitchenImagesCanBeRegistered() {
        LoginUserContext.set(new AuthPrincipal(2L, "admin", PrincipalType.ADMIN,
                List.of("kitchen:admin:ingredient:manage"), true));
        var icon = new IngredientIconDto(null, "香菜", "/r/42", 10, true);
        var file = new SysResourceIndexEntity().setAppCode("kitchen").setSource("ingredient-icon")
                .setFileSize(1024L).setMimeType("image/png").setTemp(false).setAccessPermission(FileAccessPermission.OWNER);
        when(files.requireMeta(42L)).thenReturn(file);
        assertThrows(BusinessException.class, () -> controller.icon(icon));
        file.setAccessPermission(FileAccessPermission.PUBLIC).setTemp(true);
        assertThrows(BusinessException.class, () -> controller.icon(icon));
        file.setTemp(false).setMimeType("text/html");
        assertThrows(BusinessException.class, () -> controller.icon(icon));
        file.setMimeType("image/png").setFileSize(2097153L);
        assertThrows(BusinessException.class, () -> controller.icon(icon));
        verifyNoInteractions(repository);
        file.setFileSize(1024L);
        controller.icon(icon);
        assertTrue(icon.getIconKey().matches("img_[0-9]{1,19}"));
        verify(repository).addIcon(icon);
    }
}
