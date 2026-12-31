import { useCallback, useLayoutEffect, useRef } from 'react'

/** 让页面生命周期调用最新的回调，避免表单或加载状态变化重复触发请求。 */
export function useStableCallback<Args extends unknown[], Result>(callback: (...args: Args) => Result) {
  const latest = useRef(callback)
  useLayoutEffect(() => {
    latest.current = callback
  }, [callback])
  return useCallback((...args: Args) => latest.current(...args), [])
}
