import { type ReactNode, useEffect, useState } from 'react'
import { ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import { Button, Input, Select } from '@/ui/controls'

type Props = {
  keyword?: string
  placeholder?: string
  status?: string
  statuses: Record<string, { text: string }>
  loading: boolean
  onKeyword?: (value: string) => void
  onStatus: (value?: string) => void
  onReset: () => void
  refresh: () => void
  refreshDisabled?: boolean
  children?: ReactNode
}

/** 关键词防抖后交给列表筛选，状态和其他下拉选项即时生效。 */
export default function ListFilters({
  keyword = '',
  placeholder,
  status,
  statuses,
  loading,
  onKeyword,
  onStatus,
  onReset,
  refresh,
  refreshDisabled,
  children
}: Props) {
  const [draft, setDraft] = useState(keyword)
  useEffect(() => {
    if (!onKeyword || draft.trim() === keyword) return
    const timer = setTimeout(() => onKeyword(draft.trim()), 300)
    return () => clearTimeout(timer)
  }, [draft, keyword, onKeyword])
  return (
    <>
      <div className="catalog-filters">
        {onKeyword && (
          <Input
            allowClear
            prefix={<SearchOutlined />}
            aria-label="关键词"
            placeholder={placeholder}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onPressEnter={() => onKeyword(draft.trim())}
          />
        )}
        {children}
        {Object.keys(statuses).length > 0 && (
          <Select
            allowClear
            aria-label="状态"
            placeholder="全部状态"
            value={status}
            onChange={onStatus}
            options={Object.entries(statuses).map(([value, meta]) => ({ value, label: meta.text }))}
          />
        )}
        <Button
          onClick={() => {
            setDraft('')
            onReset()
          }}
        >
          重置
        </Button>
      </div>
      <Button
        type="text"
        title="刷新列表"
        aria-label="刷新列表"
        disabled={refreshDisabled}
        loading={loading}
        icon={<ReloadOutlined />}
        onClick={refresh}
      />
    </>
  )
}
