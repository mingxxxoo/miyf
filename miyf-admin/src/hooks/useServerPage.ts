import { useCallback, useEffect, useRef, useState } from 'react'
import { notifyError } from '@/api/errors'

/** 服务端维护列表。筛选条件和页码一起提交，丢弃较早请求和离开页面后的返回。 */
export function useServerPage<T, Q>(
  load: (
    page: number,
    rows: number,
    query: Q
  ) => Promise<{
    records: T[]
    total: number
  }>,
  initial: NoInfer<Q>
) {
  const [params, setParams] = useState({ current: 1, pageSize: 10, query: initial })
  const [result, setResult] = useState<{ records: T[]; total: number }>({ records: [], total: 0 })
  const [loading, setLoading] = useState(true)
  const sequence = useRef(0)
  const fetchData = useCallback(async () => {
    const id = ++sequence.current
    setLoading(true)
    try {
      const next = await load(params.current, params.pageSize, params.query)
      if (id === sequence.current) setResult(next)
    } catch (error) {
      if (id !== sequence.current) return
      setResult((old) => ({ ...old, records: [] }))
      notifyError(error, '加载失败')
    } finally {
      if (id === sequence.current) setLoading(false)
    }
  }, [load, params])
  useEffect(() => {
    void fetchData()
    return () => {
      sequence.current += 1
    }
  }, [fetchData])
  const search = (query: Q) => setParams((old) => ({ ...old, query, current: 1 }))
  const pagination = {
    current: params.current,
    pageSize: params.pageSize,
    total: result.total,
    onChange: (page: number, pageSize: number) =>
      setParams((old) => ({
        ...old,
        current: pageSize === old.pageSize ? page : 1,
        pageSize
      }))
  }
  return { data: result.records, loading, search, fetchData, pagination }
}
