import { Input, ScrollView, Text, View } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { useState } from 'react'
import { fetchIngredients, type IngredientInput, ingredientLoadHint } from '@/api/ingredient'
import MiniIcon from '@/components/MiniIcon'
import IngredientIcon from '@/components/IngredientIcon'
import './index.scss'

interface Props {
  names: string[]
  saveDraft: () => boolean
  onPick: (item: IngredientInput, amount: string) => void
  substitute?: boolean
  allowManual?: boolean
}

/** 展开时读取本厨房的最新原料，选用时让厨师确认用量。 */
export default function IngredientPicker({ names, onPick, saveDraft, substitute, allowManual }: Props) {
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<IngredientInput[]>([])
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState('')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<IngredientInput | null>(null)
  const [amount, setAmount] = useState('')
  const load = async () => {
    if (loading) return
    setOpen(true)
    setLoading(true)
    setFailed('')
    setQuery('')
    setSelected(null)
    try {
      setRows(await fetchIngredients())
    } catch (error) {
      setFailed(ingredientLoadHint(error))
    } finally {
      setLoading(false)
    }
  }
  const visible = rows.filter((row) => (row.name + row.category).toLowerCase().includes(query.trim().toLowerCase()))
  const used = new Set(names.map((name) => name.trim().toLowerCase()))
  const addManual = () => {
    const name = query.trim()
    if (!name || /[|｜]/.test(name) || used.has(name.toLowerCase())) {
      Taro.showToast({
        title: used.has(name.toLowerCase()) ? '这项食材已添加' : '请填写不含竖线的食材名称',
        icon: 'none'
      })
      return
    }
    onPick({ name, category: '', unit: '', processing: '' }, '')
    setQuery('')
  }
  const choose = (item: IngredientInput) => {
    if (used.has(item.name.toLowerCase())) return
    if (substitute) {
      onPick(item, '')
      setOpen(false)
      return
    }
    setSelected(item)
    setAmount('')
  }

  const create = () => {
    if (!saveDraft()) return
    const name = query.trim().slice(0, 64)
    void Taro.navigateTo({
      url: '/pages/chef/ingredients?create=1&name=' + encodeURIComponent(name),
      events: {
        ingredientCreated: (item: IngredientInput) => {
          setRows((prev) => [item, ...prev.filter((row) => row.name !== item.name)])
          setQuery('')
          setFailed('')
          choose(item)
        }
      }
    }).catch(() => Taro.showToast({ title: '草稿已保存，暂时无法打开新建页', icon: 'none' }))
  }
  return (
    <View className="ingredient-pick">
      <View className="ingredient-pick__head" onClick={() => (open ? setOpen(false) : void load())}>
        <MiniIcon name="basket" tone="pine" size="sm" />
        <Text>{substitute ? '选择替代食材' : '从原料库选'}</Text>
        <Text>{open ? '收起' : '展开 ›'}</Text>
      </View>
      {open && (
        <>
          {loading ? (
            <Text>正在找原料…</Text>
          ) : failed ? (
            <>
              <Text onClick={() => void load()}>{failed}，点此重试</Text>
              {allowManual && (
                <View className="ingredient-pick__amount">
                  <Input
                    maxlength={64}
                    value={query}
                    placeholder="食材名称（仅用于本菜）"
                    onInput={(e) => setQuery(e.detail.value)}
                  />
                  <Text className="active" onClick={addManual}>
                    加入
                  </Text>
                </View>
              )}
            </>
          ) : (
            <>
              <Input
                placeholder="搜索名称或分类"
                value={query}
                onInput={(e) => {
                  setQuery(e.detail.value)
                  setSelected(null)
                }}
              />
              <ScrollView scrollY className="ingredient-pick__list">
                {!visible.length && <Text>{rows.length ? '没有匹配的食材' : '原料库还是空的'}</Text>}
                {visible.map((row) => {
                  const added = used.has(row.name.toLowerCase())
                  return (
                    <View
                      key={row.name}
                      className={`ingredient-pick__chip ${added ? 'used' : selected?.name === row.name ? 'active' : ''}`}
                      onClick={() => choose(row)}
                    >
                      <IngredientIcon name={row.name} category={row.category} iconKey={row.iconKey} />
                      <Text>
                        {row.name}
                        {added ? ' ✓' : ''}
                      </Text>
                    </View>
                  )
                })}
              </ScrollView>
              {selected && (
                <>
                  <Text>
                    {selected.name}
                    {selected.processing ? ' · ' + selected.processing : ''}
                  </Text>
                  <View className="ingredient-pick__amount">
                    <Input
                      type="digit"
                      maxlength={12}
                      value={amount}
                      placeholder="用量（选填）"
                      onInput={(e) => setAmount(e.detail.value)}
                    />
                    <Text>{selected.unit}</Text>
                    <Text
                      className="active"
                      onClick={() => {
                        if (amount && !(Number(amount) > 0)) {
                          Taro.showToast({ title: '请填写大于零的用量', icon: 'none' })
                          return
                        }
                        if (!used.has(selected.name.toLowerCase())) onPick(selected, amount)
                        setSelected(null)
                        setQuery('')
                      }}
                    >
                      加入
                    </Text>
                  </View>
                </>
              )}
            </>
          )}
          {!loading && !failed && !selected && (
            <View className="ingredient-pick__manage ck-pressable" onClick={create}>
              <Text>＋ 新建食材</Text>
              <Text>先保存草稿 ›</Text>
            </View>
          )}
        </>
      )}
    </View>
  )
}
