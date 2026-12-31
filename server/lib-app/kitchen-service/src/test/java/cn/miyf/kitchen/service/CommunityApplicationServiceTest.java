package cn.miyf.kitchen.service;

import cn.miyf.auth.security.AuthPrincipal;
import cn.miyf.auth.security.LoginUserContext;
import cn.miyf.auth.security.PrincipalType;
import cn.miyf.common.BusinessException;
import cn.miyf.common.ErrorCode;
import cn.miyf.kitchen.bean.dto.CommunityPostDto;
import cn.miyf.kitchen.bean.dto.RecipeMaterialDto;
import cn.miyf.kitchen.bean.dto.RecipeStepDto;
import cn.miyf.kitchen.bean.vo.CommunityCommentVo;
import cn.miyf.kitchen.bean.vo.CommunityCountsVo;
import cn.miyf.kitchen.bean.vo.DishTemplateVo;
import cn.miyf.kitchen.repository.CommunityRepository;
import cn.miyf.oss.bean.entity.SysResourceIndexEntity;
import cn.miyf.oss.service.FileResourceApplicationService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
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
        service.publish(new CommunityPostDto("  今天下雨  ", List.of(), null, false));
        verify(repository).publish(7L, "今天下雨", "", null, null, null);
        verifyNoInteractions(templates, files);
    }

    @Test
    void rejectBlankContent() {
        assertThrows(BusinessException.class, () -> service.publish(new CommunityPostDto("  ", List.of(), null, false)));
        assertThrows(BusinessException.class, () -> service.comment(1L, "  ", null));
        assertThrows(BusinessException.class, () -> service.comment(1L, "a".repeat(301), null));
        verifyNoInteractions(repository);
    }

    @Test
    void rejectAnotherUsersImage() {
        var meta = new SysResourceIndexEntity();
        meta.setCreateUser(8L);
        when(files.requireMeta(9L)).thenReturn(meta);
        assertThrows(BusinessException.class, () -> service.publish(new CommunityPostDto("", List.of(9L), null, false)));
        verifyNoInteractions(repository);
    }

    @Test
    void onlyPublishedDishCanBeShared() {
        var dish = new DishTemplateVo().setName("番茄炒蛋").setStatus("draft");
        when(templates.detail(2L)).thenReturn(dish);
        var dto = new CommunityPostDto("", List.of(), 2L, false);
        assertThrows(BusinessException.class, () -> service.publish(dto));
        verifyNoInteractions(repository);
        dish.setStatus("published");
        service.publish(dto);
        verify(repository).publish(7L, "", "", 2L, "番茄炒蛋", null);
    }

    @Test
    void recipeRequiresPublishedKitchenDishWithSteps() {
        var dto = new CommunityPostDto("分享", List.of(), null, true);
        assertThrows(BusinessException.class, () -> service.publish(dto));
        dto.setDishId(2L);
        var dish = new DishTemplateVo().setCreatorId(8L).setStatus("archived")
                .setSteps(List.of(new RecipeStepDto(1, null, "打散", null)));
        when(templates.detail(2L)).thenReturn(dish);
        assertThrows(BusinessException.class, () -> service.publish(dto));
        dish.setStatus("draft");
        assertThrows(BusinessException.class, () -> service.publish(dto));
        dish.setStatus("published").setSteps(List.of());
        assertThrows(BusinessException.class, () -> service.publish(dto));
        verifyNoInteractions(repository);
    }

    @Test
    void inaccessibleKitchenDishCannotBeShared() {
        when(templates.detail(3L)).thenThrow(new BusinessException(ErrorCode.FORBIDDEN, "无权访问该菜品模板"));
        assertThrows(BusinessException.class, () -> service.publish(new CommunityPostDto("", List.of(), 3L, true)));
        verifyNoInteractions(repository);
    }

    @Test
    void kitchenMemberCanShareAnotherMembersRecipeAsPublicText() {
        var dish = new DishTemplateVo().setName("炒蛋").setCreatorId(8L).setStatus("published")
                .setIngredients(List.of(new RecipeMaterialDto("鸡蛋", "2").setUnit("个").setNote("内部备注"),
                        new RecipeMaterialDto("盐", "1g").setUnit("g")))
                .setSteps(List.of(new RecipeStepDto(1, "备料", "打散鸡蛋", "private-image").setVideo("private-video"),
                        new RecipeStepDto(2, null, "炒熟", null)));
        when(templates.detail(2L)).thenReturn(dish);
        service.publish(new CommunityPostDto("", List.of(), 2L, true));
        dish.getSteps().getFirst().setDescription("修改后的做法");
        verify(repository).publish(7L, "", "", 2L, "炒蛋",
                "食材与用量\n· 鸡蛋  2个\n· 盐  1g\n\n制作步骤\n1. 备料  打散鸡蛋\n2. 炒熟");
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
        when(repository.comment(1L, 7L, "好棒", null)).thenReturn(1);
        service.comment(1L, " 好棒 ", null);
        verify(repository).like(1L, 7L);
        verify(repository).unlike(1L, 7L);
        verify(repository).comment(1L, 7L, "好棒", null);
    }

    @Test
    void paginationKeepsLookaheadForNextPage() {
        var rows = IntStream.rangeClosed(1, 21)
                .mapToObj(i -> new CommunityCommentVo().setId(String.valueOf(22 - i))).toList();
        when(repository.comments(1L, 7L, 22L, 9L)).thenReturn(rows);
        var page = service.comments(1L, 22L, 9L);
        assertEquals(20, page.size());
        assertEquals("2", page.getLast().getId());
        assertEquals(Boolean.TRUE, page.getLast().getHasMore());
        when(repository.comments(1L, 7L, 21L, null)).thenReturn(rows.subList(1, 21));
        assertEquals(Boolean.FALSE, service.comments(1L, 21L, null).getLast().getHasMore());
    }

    @Test
    void deletionCountsUseActualPostAndParent() {
        when(repository.deleteComment(5L, 7L)).thenReturn(new CommunityRepository.DeletedComment(1L, 4L));
        when(repository.counts(1L, 4L)).thenReturn(new CommunityCountsVo(8, 2));
        assertEquals(new CommunityCountsVo(8, 2), service.deleteComment(5L));
        when(repository.deleteComment(4L, 7L)).thenReturn(new CommunityRepository.DeletedComment(1L, null));
        when(repository.counts(1L, null)).thenReturn(new CommunityCountsVo(5, 0));
        assertEquals(new CommunityCountsVo(5, 0), service.deleteComment(4L));
    }

    @Test
    void replyUsesParentAndRejectsUnavailableTarget() {
        when(repository.comment(1L, 7L, "谢谢", 9L)).thenReturn(1);
        service.comment(1L, " 谢谢 ", 9L);
        verify(repository).comment(1L, 7L, "谢谢", 9L);
        assertThrows(BusinessException.class, () -> service.comment(1L, "谢谢", 10L));
        service.comments(1L, 20L, 9L);
        verify(repository).comments(1L, 7L, 20L, 9L);
    }
}
