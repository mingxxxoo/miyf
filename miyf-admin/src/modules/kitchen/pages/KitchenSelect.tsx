import { useEffect, useState } from 'react'
import { Select } from '@/ui/controls'
import { kitchenApi } from '../api'
import { notifyError } from '@/api/errors'

/** 使用厨房分页接口检索，避免大列表中只能选择第一页。 */
export default function KitchenSelect(props: { value?: string; onChange?: (id?: string) => void }) {
  const [keyword, setKeyword] = useState('')
  const [loading, setLoading] = useState(false)
  const [options, setOptions] = useState<{ value: string; label: string }[]>([])
  useEffect(() => {
    let active = true
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const result = await kitchenApi.page({ page: 1, pageSize: 50, keyword: keyword.trim() || undefined })
        if (active) setOptions(result.records.map((k) => ({ value: k.id, label: k.name })))
      } catch (error) {
        if (active) notifyError(error, '加载厨房失败')
      } finally {
        if (active) setLoading(false)
      }
    }, 250)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [keyword])
  return (
    <Select
      {...props}
      allowClear
      showSearch
      filterOption={false}
      placeholder="全部厨房"
      onSearch={setKeyword}
      options={options}
      loading={loading}
    />
  )
}
