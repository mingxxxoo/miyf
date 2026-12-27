package cn.miyf.kitchen.service;

import cn.miyf.common.BusinessException;
import cn.miyf.common.ErrorCode;
import cn.miyf.kitchen.bean.dto.KitchenIngredientDto;
import cn.miyf.kitchen.bean.vo.KitchenIngredientVo;
import cn.miyf.kitchen.repository.KitchenIngredientRepository;
import com.baomidou.mybatisplus.core.toolkit.IdWorker;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

import java.util.List;

/** 厨房原料库。厨房身份由服务端确定，菜谱和备菜任务独立保存选用时的内容。 */
@Service
@RequiredArgsConstructor
public class KitchenIngredientService {
    private final KitchenAccessService access;
    private final KitchenIngredientRepository repository;

    /** @return 当前厨师自己厨房的基础原料 */
    public List<KitchenIngredientVo> list() {
        return repository.list(access.requireOwnedKitchen().getId());
    }

    /**
     * 保存原料，厨房内不允许重名。
     * @param id 原料编号，新增时为空
     * @param item 原料默认值
     */
    public void save(Long id, KitchenIngredientDto item) {
        Long kitchenId = access.requireOwnedKitchen().getId();
        item.setName(item.getName().strip()).setCategory(item.getCategory().strip())
                .setUnit(item.getUnit().strip())
                .setProcessing(item.getProcessing() == null ? "" : item.getProcessing().strip());
        if (item.getName().isBlank() || item.getCategory().isBlank() || item.getUnit().isBlank()) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "请填写原料名称、分类和单位");
        }
        String key = item.getIconKey();
        if (key != null && !"自动".equals(key) && !repository.canUseIcon(kitchenId, id, key)) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "图标已停用或不存在，请重新选择");
        }
        try {
            if (id == null) {
                repository.insert(kitchenId, IdWorker.getId(), item);
            } else if (repository.update(kitchenId, id, item) == 0) {
                throw new BusinessException(ErrorCode.NOT_FOUND, "原料不存在");
            }
        } catch (DuplicateKeyException ex) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "厨房里已有同名原料");
        }
    }

    /** 移除当前厨房的原料，已保存的菜谱不受影响。
     * @param id 原料编号
     */
    public void delete(Long id) {
        if (repository.delete(access.requireOwnedKitchen().getId(), id) == 0) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "原料不存在");
        }
    }
}
