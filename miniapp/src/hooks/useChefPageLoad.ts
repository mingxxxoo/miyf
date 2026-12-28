import Taro, {useDidHide, useDidShow, usePullDownRefresh} from '@tarojs/taro'
import {useEffect, useRef} from 'react'

/** 身份刷新后厨师视图可能晚于页面 onShow 挂载，首次加载和重新显示分别处理。 */
export function useChefPageLoad(load: () => Promise<void>) {
  const hidden = useRef(false)
  useEffect(() => { void load() }, [])
  useDidHide(() => { hidden.current = true })
  useDidShow(() => {
    if (!hidden.current) return
    hidden.current = false
    void load()
  })
  usePullDownRefresh(async () => {
    try {
      await load()
    } finally {
      Taro.stopPullDownRefresh()
    }
  })
}
