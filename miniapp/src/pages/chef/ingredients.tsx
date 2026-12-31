import { Button, Input, ScrollView, Text, View } from '@tarojs/components'
import Taro, { useDidShow, usePullDownRefresh, useRouter } from '@tarojs/taro'
import { useRef, useState } from 'react'
import {
  deleteIngredient,
  fetchIngredients,
  type Ingredient,
  type IngredientInput,
  ingredientLoadHint,
  saveIngredient
} from '@/api/ingredient'
import EmptyState from '@/components/EmptyState'
import IngredientIcon, { refreshIcons, useIconOptions } from '@/components/IngredientIcon'
import Loading from '@/components/Loading'
import MiniIcon from '@/components/MiniIcon'
import { useChefWorkbench } from '@/hooks/useChefWorkbench'
import './ingredients.scss'

const groups = ['蔬菜', '肉禽', '蛋奶', '水产', '主食', '调料', '其他']
const units = ['克', '个', '毫升', '勺', '根', '片']
const blank = { name: '', category: '', unit: '', processing: '' }

export default function IngredientsPage() {
  useChefWorkbench()
  const { params } = useRouter()
  const fromPicker = params.create === '1'
  const [items, setItems] = useState<Ingredient[]>([])
  const [keyword, setKeyword] = useState('')
  const [group, setGroup] = useState('')
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState('')
  const [saving, setSaving] = useState(false)
  const submitting = useRef(false)
  const [savedForPicker, setSavedForPicker] = useState(false)
  const [choosingIcon, setChoosingIcon] = useState(false)
  const [iconGroup, setIconGroup] = useState(0)
  const { iconGroups, labelFor } = useIconOptions()
  const activeGroup = iconGroups[iconGroup] ? iconGroup : 0
  const [form, setForm] = useState<IngredientInput | null>(() => {
    if (!fromPicker) return null
    try {
      return { ...blank, name: decodeURIComponent(params.name || '').slice(0, 64) }
    } catch {
      return { ...blank }
    }
  })
  const [editing, setEditing] = useState('')
  const request = useRef(0)
  const categories = Array.from(new Set(items.map((item) => item.category)))
  const visible = items.filter(
    (item) => (!group || item.category === group) && item.name.toLowerCase().includes(keyword.trim().toLowerCase())
  )

  const load = async () => {
    const id = ++request.current
    setLoading(true)
    setFailed('')
    try {
      const rows = await fetchIngredients()
      if (id !== request.current) return
      setItems(rows)
      setGroup((prev) => (rows.some((item) => item.category === prev) ? prev : ''))
    } catch (error) {
      if (id === request.current) setFailed(ingredientLoadHint(error))
    } finally {
      if (id === request.current) setLoading(false)
    }
  }
  useDidShow(() => {
    void load()
    void refreshIcons()
  })
  usePullDownRefresh(async () => {
    try {
      await load()
    } finally {
      Taro.stopPullDownRefresh()
    }
  })

  const open = (item?: Ingredient) => {
    if (saving) return
    setEditing(item?.id || '')
    setChoosingIcon(false)
    setIconGroup(
      Math.max(
        0,
        iconGroups.findIndex((group) => group.keys.includes(item?.iconKey || ''))
      )
    )
    setForm(item ? { ...item } : { ...blank, category: group })
    Taro.pageScrollTo({ scrollTop: 0, duration: 180 })
  }

  const returnToPicker = async () => {
    try {
      await Taro.navigateBack()
    } catch {
      Taro.showToast({ title: '原料已保存，请返回选料页', icon: 'none' })
    }
  }

  const submit = async (remove = false) => {
    if (!form || submitting.current || savedForPicker) return
    const item = {
      name: form.name.trim(),
      category: form.category.trim(),
      unit: form.unit.trim(),
      processing: form.processing.trim(),
      iconKey: form.iconKey || '自动'
    }
    if (!remove) {
      if (!item.name || !item.category || !item.unit) {
        return Taro.showToast({ title: '请填写名称、分类和单位', icon: 'none' })
      }
      if (/[|｜]/.test(item.name + item.unit)) {
        return Taro.showToast({ title: '名称和单位不能含竖线', icon: 'none' })
      }
      if (items.some((row) => row.id !== editing && row.name.toLowerCase() === item.name.toLowerCase())) {
        return Taro.showToast({ title: '厨房里已有同名原料', icon: 'none' })
      }
    }
    submitting.current = true
    setSaving(true)
    try {
      if (remove) {
        const result = await Taro.showModal({
          title: '移除原料',
          content: '移除后，已保存的菜谱和做菜任务仍会保留这项原料。',
          confirmText: '移除',
          confirmColor: '#b83e27'
        })
        if (!result.confirm) return
        await deleteIngredient(editing)
      } else {
        await saveIngredient(item, editing)
        if (fromPicker) {
          // 原料已写入，返回页面失败时只能重试导航，不能再次提交。
          setSavedForPicker(true)
          Taro.getCurrentInstance().page?.getOpenerEventChannel?.()?.emit('ingredientCreated', item)
          await returnToPicker()
          return
        }
      }
      setForm(null)
      setGroup('')
      setKeyword('')
      Taro.showToast({ title: remove ? '已移除' : '已保存', icon: 'success' })
      await load()
    } catch {
      // 请求失败时保留表单，以便修正或重试。
    } finally {
      submitting.current = false
      setSaving(false)
    }
  }

  return (
    <View className="pantry">
      <View className="pantry__hero">
        <View>
          <Text className="pantry__title">{form ? (editing ? '编辑原料' : '新添原料') : '厨房里的常备菜'}</Text>
          <Text>
            {fromPicker
              ? '草稿已暂存，保存后返回选料'
              : form
                ? '建菜时可以直接选用'
                : loading || failed
                  ? '常用食材和调料'
                  : `${items.length} 种原料 · ${categories.length} 个分类`}
          </Text>
        </View>
        {!form && !loading && !failed && (
          <View className="pantry__add ck-pressable" onClick={() => open()}>
            ＋ 新增
          </View>
        )}
      </View>
      {savedForPicker ? (
        <EmptyState title="原料已保存" actionText="返回选料页" onAction={() => void returnToPicker()} />
      ) : form ? (
        <View className="pantry__editor">
          <View className="pantry__preview ck-pressable" onClick={() => !saving && setChoosingIcon(!choosingIcon)}>
            <View className="pantry__stamp">
              <IngredientIcon name={form.name} category={form.category} iconKey={form.iconKey} size={32} />
            </View>
            <View className="pantry__copy">
              <Text className="pantry__name">食材图标</Text>
              <Text>{form.iconKey && form.iconKey !== '自动' ? labelFor(form.iconKey) : '自动匹配'}</Text>
            </View>
            <Text className="pantry__change">{choosingIcon ? '收起' : '选择图标 ›'}</Text>
          </View>
          {choosingIcon && (
            <View className="pantry__icons">
              <ScrollView scrollX className="pantry__filters" enhanced showScrollbar={false}>
                {iconGroups.map((group, index) => (
                  <Text
                    key={group.label}
                    className={activeGroup === index ? 'is-active' : ''}
                    onClick={() => setIconGroup(index)}
                  >
                    {group.label}
                  </Text>
                ))}
              </ScrollView>
              <View className="pantry__grid">
                {['自动', ...iconGroups[activeGroup].keys].map((key) => (
                  <View
                    key={key}
                    className={key === (form.iconKey || '自动') ? 'pantry__icon is-selected' : 'pantry__icon'}
                    onClick={() => {
                      if (saving) return
                      setForm({ ...form, iconKey: key })
                      setChoosingIcon(false)
                    }}
                  >
                    <IngredientIcon name={form.name} category={form.category} iconKey={key} size={28} />
                    <Text>{labelFor(key)}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}
          <Text>原料名称</Text>
          <Input
            value={form.name}
            maxlength={64}
            placeholder="例如 番茄"
            disabled={saving}
            onInput={(e) => setForm({ ...form, name: e.detail.value })}
          />
          {(['category', 'unit'] as const).map((key) => (
            <View key={key}>
              <Text>{key === 'category' ? '分类' : '常用单位'}</Text>
              <Input
                value={form[key]}
                maxlength={key === 'category' ? 24 : 16}
                disabled={saving}
                placeholder="点选下方标签，或自己填写"
                onInput={(e) => setForm({ ...form, [key]: e.detail.value })}
              />
              <View className="pantry__choices">
                {(key === 'category' ? Array.from(new Set([...groups, ...categories])) : units).map((value) => (
                  <Text
                    key={value}
                    className={form[key] === value ? 'is-active' : ''}
                    onClick={() => !saving && setForm({ ...form, [key]: value })}
                  >
                    {value}
                  </Text>
                ))}
              </View>
            </View>
          ))}
          <Text>备菜提示（选填）</Text>
          <Input
            value={form.processing}
            maxlength={200}
            placeholder="例如 去蒂，切成小块"
            disabled={saving}
            onInput={(e) => setForm({ ...form, processing: e.detail.value })}
          />
          <View className="pantry__actions">
            {editing && (
              <Text className="pantry__remove" onClick={() => void submit(true)}>
                移除
              </Text>
            )}
            <Text
              onClick={() => {
                if (saving) return
                if (fromPicker) void Taro.navigateBack()
                else setForm(null)
              }}
            >
              取消
            </Text>
            <Button className="ck-btn-primary" disabled={saving} loading={saving} onClick={() => void submit()}>
              {fromPicker ? '保存并返回' : '保存原料'}
            </Button>
          </View>
        </View>
      ) : loading ? (
        <Loading text="整理原料…" />
      ) : failed ? (
        <EmptyState title={failed} actionText="重新加载" onAction={() => void load()} />
      ) : !items.length ? (
        <EmptyState
          icon="basket"
          title="从一颗鸡蛋开始"
          description="添上常用食材和调料，下次建菜就能直接选。"
          actionText="添加第一种原料"
          onAction={() => open()}
        />
      ) : (
        <>
          <Input
            className="pantry__search"
            value={keyword}
            placeholder="搜索原料名称"
            onInput={(e) => setKeyword(e.detail.value)}
          />
          <ScrollView scrollX className="pantry__filters" enhanced showScrollbar={false}>
            {['', ...categories].map((value) => (
              <Text
                key={value || 'all-groups'}
                className={value === group ? 'is-active' : ''}
                onClick={() => setGroup(value)}
              >
                {value || '全部'}
              </Text>
            ))}
          </ScrollView>
          {!visible.length && (
            <EmptyState
              title="没有匹配的原料"
              actionText="清除筛选"
              onAction={() => {
                setKeyword('')
                setGroup('')
              }}
            />
          )}
          {visible.map((item) => (
            <View key={item.id} className="pantry__row ck-pressable" onClick={() => open(item)}>
              <View className="pantry__stamp">
                <IngredientIcon name={item.name} category={item.category} iconKey={item.iconKey} size={30} />
              </View>
              <View className="pantry__copy">
                <Text className="pantry__name">{item.name}</Text>
                <Text>
                  {item.category} · {item.unit}
                </Text>
                {!!item.processing && <Text className="pantry__note">{item.processing}</Text>}
              </View>
              <MiniIcon name="pencil" tone="pine" size="sm" />
            </View>
          ))}
        </>
      )}
    </View>
  )
}
