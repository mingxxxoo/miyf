import Taro from '@tarojs/taro'
import { useCallback, useEffect } from 'react'
import { useStableCallback } from './useStableCallback'
import { useUserStore } from '@/stores/userStore'

const MAX_AGE = 24 * 60 * 60 * 1000

/** 离开编辑页去建食材前暂存未校验的表单，避免创建不完整的线上菜品。 */
export function useIngredientDraft<T>(scope: string, values: T, restore: (draft: T) => void, ready = true) {
  const userId = useUserStore((s) => s.user?.id)
  const key = userId && scope ? `miyf_ingredient_draft:${userId}:${scope}` : ''

  const restoreDraft = useStableCallback(restore)
  const clear = useCallback(() => {
    if (!key) return
    try {
      Taro.removeStorageSync(key)
    } catch {
      // 清理缓存失败不影响已完成的业务保存。
    }
  }, [key])

  const save = () => {
    if (!key || !ready) {
      Taro.showToast({ title: '请等待编辑信息加载完成', icon: 'none' })
      return false
    }
    try {
      Taro.setStorageSync(key, { savedAt: Date.now(), values })
      return true
    } catch {
      Taro.showToast({ title: '草稿暂存失败，请检查本机存储空间', icon: 'none' })
      return false
    }
  }

  useEffect(() => {
    if (!key || !ready) return
    let active = true
    try {
      const draft = Taro.getStorageSync(key)
      if (!draft) return
      if (!draft.savedAt || !draft.values || Date.now() - draft.savedAt > MAX_AGE) {
        clear()
        return
      }
      // 正常返回时编辑页仍在栈中，只有重新打开编辑页才需要恢复。
      void Taro.showModal({
        title: '继续上次编辑？',
        content: '新建食材前的草稿已保存在本机。',
        confirmText: '恢复草稿',
        cancelText: '放弃草稿'
      }).then((result) => {
        if (!active) return
        if (result.confirm) restoreDraft(draft.values)
        else if (result.cancel) clear()
      })
    } catch {
      // 本地缓存不可读时保留当前页面内容。
    }
    return () => {
      active = false
    }
  }, [key, ready, clear, restoreDraft])

  return { save, clear }
}
