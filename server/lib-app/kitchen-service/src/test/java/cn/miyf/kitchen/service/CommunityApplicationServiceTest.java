package cn.miyf.kitchen.service;

import cn.miyf.auth.security.AuthPrincipal;
import cn.miyf.auth.security.LoginUserContext;
import cn.miyf.auth.security.PrincipalType;
import cn.miyf.common.BusinessException;
import cn.miyf.kitchen.bean.dto.CommunityPostDto;
import cn.miyf.kitchen.bean.vo.DishTemplateVo;
import cn.miyf.kitchen.repository.CommunityRepository;
import cn.miyf.oss.bean.entity.SysResourceIndexEntity;
import cn.miyf.oss.service.FileResourceApplicationService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** 圈子发布、跨用户资源访问及本人操作边界。 */
class CommunityApplicationServiceTest {
    private final CommunityRepository repository = mock(CommunityRepository.class);
    private final DishTemplateApplicationService templates = mock(DishTemplateApplicationService.class);
    private final FileResourceApplicationService files = mock(FileResourceApplicationService.class);
    private final CommunityApplicationService service = new CommunityApplicationService(repository, templates, files);

    @BeforeEach
    void login() {
        LoginUserContext.set(new AuthPrincipal(7L, "test", PrincipalType.USER, List.of(), true));
    }

    @AfterEach
    void clear() {
        LoginUserContext.remove();
    }

    @Test
    void feedUsesCurrentUserAndRequestedCursor() {
        service.list(Long.MAX_VALUE, false);
        service.list(42L, true);
        verify(repository).posts(7L, Long.MAX_VALUE, false);
        verify(repository).posts(7L, 42L, true);
    }

    @Test
    void dailyPostDoesNotRequireKitchen() {
        service.publish(new CommunityPostDto("  今天下雨  ", List.of(), null));
        verify(repository).publish(7L, "今天下雨", "", null, null);
        verifyNoInteractions(templates, files);
    }

    @Test
    void rejectBlankContent() {
        assertThrows(BusinessException.class, () -> service.publish(new CommunityPostDto("  ", List.of(), null)));
        assertThrows(BusinessException.class, () -> service.comment(1L, "  "));
        assertThrows(BusinessException.class, () -> service.comment(1L, "a".repeat(301)));
        verifyNoInteractions(repository);
    }

    @Test
    void rejectAnotherUsersImage() {
        var meta = new SysResourceIndexEntity();
        meta.setCreateUser(8L);
        when(files.requireMeta(9L)).thenReturn(meta);
        assertThrows(BusinessException.class, () -> service.publish(new CommunityPostDto("", List.of(9L), null)));
        verifyNoInteractions(repository);
    }

    @Test
    void onlyPublishedDishCanBeShared() {
        var dish = new DishTemplateVo().setName("番茄炒蛋").setStatus("draft");
        when(templates.detail(2L)).thenReturn(dish);
        var dto = new CommunityPostDto("", List.of(), 2L);
        assertThrows(BusinessException.class, () -> service.publish(dto));
        verifyNoInteractions(repository);
        dish.setStatus("published");
        service.publish(dto);
        verify(repository).publish(7L, "", "", 2L, "番茄炒蛋");
    }

    @Test
    void rejectDeletionWhenOwnerDoesNotMatch() {
        assertThrows(BusinessException.class, () -> service.deletePost(4L));
        assertThrows(BusinessException.class, () -> service.deleteComment(5L));
        verify(repository).deletePost(4L, 7L);
        verify(repository).deleteComment(5L, 7L);
    }

    @Test
    void interactionsUseLoginIdentity() {
        service.like(1L, true);
        service.like(1L, false);
        when(repository.comment(1L, 7L, "好棒")).thenReturn(1);
        service.comment(1L, " 好棒 ");
        verify(repository).like(1L, 7L);
        verify(repository).unlike(1L, 7L);
        verify(repository).comment(1L, 7L, "好棒");
    }
}
