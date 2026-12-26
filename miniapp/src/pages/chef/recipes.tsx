import {Button, Input, Picker, Text, Textarea, View} from '@tarojs/components'
import Taro, {useDidShow, useRouter} from '@tarojs/taro'
import {useMemo, useRef, useState} from 'react'
import {
    type ChefDish,
    type ChefRecipe,
    deleteChefRecipe,
    fetchChefDishes,
    fetchChefRecipe,
    saveChefRecipe
} from '@/api/kitchen'
import EmptyState from '@/components/EmptyState'
import IngredientPicker from '@/components/IngredientPicker'
import IngredientIcon from '@/components/IngredientIcon'
import {useIngredientDraft} from '@/hooks/useIngredientDraft'
import IngredientChecklist from '@/components/IngredientChecklist'
import ServiceSwitcher from '@/components/ServiceSwitcher'
import {useChefWorkbench} from '@/hooks/useChefWorkbench'
import './chef.scss'

const DIFFS = [
  { value: 'EASY', label: '简单' },
  { value: 'MEDIUM', label: '中等' },
  { value: 'HARD', label: '较难' }
]

interface Material {
  name: string
  amount: string
  processing?: string
  seasoning: boolean
}

function linesToSteps(text: string) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((description, idx) => ({ step: idx + 1, description }))
}

function stepsToLines(list?: { description?: string }[]) {
  return (list || []).map((s) => s.description || '').filter(Boolean).join('\n')
}

export default function ChefRecipesPage() {
  useChefWorkbench()
  const [dishes, setDishes] = useState<ChefDish[]>([])
  const [dishId, setDishId] = useState(useRouter().params.dishId || '')
  const [recipeId, setRecipeId] = useState<string | undefined>()
  const [description, setDescription] = useState('')
  const [difficulty, setDifficulty] = useState('EASY')
  const [prepareMinutes, setPrepareMinutes] = useState('')
  const [cookMinutes, setCookMinutes] = useState('')
  const [servings, setServings] = useState('2')
  const [materials, setMaterials] = useState<Material[]>([])
  const [stepsText, setStepsText] = useState('')
  const [tips, setTips] = useState('')
  const [saving, setSaving] = useState(false)
  const [preparing, setPreparing] = useState(false)

  const dishNames = useMemo(() => dishes.map((d) => d.name), [dishes])
  const dishIndex = Math.max(
    0,
    dishes.findIndex((d) => d.id === dishId)
  )
  const diffIndex = Math.max(
    0,
    DIFFS.findIndex((d) => d.value === difficulty)
  )

  const fillRecipe = (r: ChefRecipe | null) => {
    setPreparing(false)
    setRecipeId(r?.id)
    setDescription(r?.description || '')
    setDifficulty(r?.difficulty || 'EASY')
    setPrepareMinutes(r?.prepareMinutes != null ? String(r.prepareMinutes) : '')
    setCookMinutes(r?.cookMinutes != null ? String(r.cookMinutes) : '')
    setServings(r?.servings != null ? String(r.servings) : '2')
    setMaterials([
      ...(r?.ingredients || []).map(row => ({...row, amount: row.amount || '适量', seasoning: false})),
      ...(r?.seasonings || []).map(row => ({...row, amount: row.amount || '适量', seasoning: true}))
    ])
    setStepsText(stepsToLines(r?.steps))
    setTips(r?.tips || '')
  }

  const requestId = useRef(0)
  const [reading, setReading] = useState(false)
  const [failed, setFailed] = useState(false)
  const draft = useIngredientDraft(`recipe:${dishId}`, {
    description, difficulty, prepareMinutes, cookMinutes, servings, materials, stepsText, tips
  }, saved => {
    setDescription(saved.description)
    setDifficulty(saved.difficulty)
    setPrepareMinutes(saved.prepareMinutes)
    setCookMinutes(saved.cookMinutes)
    setServings(saved.servings)
    setMaterials(saved.materials)
    setStepsText(saved.stepsText)
    setTips(saved.tips)
  }, !!dishId && !!dishes.length && !reading && !failed)
  const loadDishRecipe = async (id: string) => {
    const current = ++requestId.current
    setFailed(false)
    setReading(Boolean(id))
    fillRecipe(null)
    if (!id) {
      return
    }
    try {
      const recipe = await fetchChefRecipe(id)
      if (current === requestId.current) fillRecipe(recipe)
    } catch {
      if (current === requestId.current) setFailed(true)
    } finally {
      if (current === requestId.current) setReading(false)
    }
  }

  const load = async () => {
    const page = await fetchChefDishes()
    const records = page.records || []
    setDishes(records)
    const nextId = dishId && records.some((d) => d.id === dishId) ? dishId : records[0]?.id || ''
    setDishId(nextId)
    await loadDishRecipe(nextId)
  }

  useDidShow(() => {
    // 从原料库返回时保留菜谱草稿。
    if (dishes.length) return
    void load().catch(() => {
      Taro.showToast({ title: '请先创建厨房', icon: 'none' })
    })
  })

  const save = async () => {
    if (!dishId) {
      Taro.showToast({ title: '请先创建菜品', icon: 'none' })
      return
    }
    const steps = linesToSteps(stepsText)
    const toPayload = ({name, amount, processing}: Material) => ({name, amount: amount.trim() || '适量', processing})
    const ingredients = materials.filter(row => !row.seasoning).map(toPayload)
    const seasonings = materials.filter(row => row.seasoning).map(toPayload)
    if (!ingredients.length) {
      Taro.showToast({ title: '请至少选择一种食材', icon: 'none' })
      return
    }
    if (!steps.length) {
      Taro.showToast({ title: '请填写至少一步做法', icon: 'none' })
      return
    }
    setSaving(true)
    try {
      await saveChefRecipe(dishId, {
        description: description.trim() || undefined,
        difficulty,
        prepareMinutes: prepareMinutes ? Number(prepareMinutes) : undefined,
        cookMinutes: cookMinutes ? Number(cookMinutes) : undefined,
        servings: servings ? Number(servings) : undefined,
        tips: tips.trim() || undefined,
        ingredients,
        seasonings,
        steps
      })
      draft.clear()
      Taro.showToast({ title: '菜谱已保存', icon: 'success' })
      await loadDishRecipe(dishId)
    } catch (err) {
      Taro.showToast({
        title: err instanceof Error ? err.message : '保存失败',
        icon: 'none'
      })
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!dishId || !recipeId) return
    const res = await Taro.showModal({ title: '删除菜谱', content: '确定删除该菜品的菜谱？' })
    if (!res.confirm) return
    try {
      await deleteChefRecipe(dishId)
      draft.clear()
      Taro.showToast({ title: '已删除', icon: 'success' })
      fillRecipe(null)
    } catch (err) {
      Taro.showToast({
        title: err instanceof Error ? err.message : '删除失败',
        icon: 'none'
      })
    }
  }

  return (
    <View className='chef-page'>
      <View className='chef-page__svc-switch'>
        <ServiceSwitcher compact activeKey='chef' />
      </View>
      <View className='chef-page__hero'>
        <Text className='chef-page__title'>菜谱管理</Text>
        <Text className='chef-page__sub'>从原料库选取食材和调料，再安排做法</Text>
      </View>

      {dishes.length === 0 ? (
        <View className='chef-page__empty'>
          <EmptyState title='还没有菜品' actionText='去建菜品' onAction={() => Taro.navigateTo({ url: '/pages/chef/dishes' })} />
        </View>
      ) : (
        <>
          <View className='chef-page__card'>
            <View className='chef-page__field'>
              <Text className='chef-page__label'>选择菜品</Text>
              <Picker
                mode='selector'
                range={dishNames}
                value={dishIndex}
                disabled={saving}
                onChange={(e) => {
                  const idx = Number(e.detail.value)
                  const d = dishes[idx]
                  if (!d) return
                  setDishId(d.id)
                  void loadDishRecipe(d.id)
                }}
              >
                <View className='chef-page__input' style={{ display: 'flex', alignItems: 'center' }}>
                  <Text>{dishes[dishIndex]?.name || '请选择'}</Text>
                </View>
              </Picker>
            </View>

            {reading ? <Text className='chef-page__tip'>正在读取菜谱…</Text> : failed ? (
              <EmptyState title='菜谱读取失败' actionText='重试' onAction={() => void loadDishRecipe(dishId)} />
            ) : <>
            <View className='chef-page__field'>
              <Text className='chef-page__label'>简介</Text>
              <Textarea
                className='chef-page__textarea'
                value={description}
                placeholder='这道菜的一句话介绍'
                onInput={(e) => setDescription(e.detail.value)}
              />
            </View>

            <View className='chef-page__field'>
              <Text className='chef-page__label'>难度</Text>
              <Picker
                mode='selector'
                range={DIFFS.map((d) => d.label)}
                value={diffIndex}
                onChange={(e) => {
                  const d = DIFFS[Number(e.detail.value)]
                  if (d) setDifficulty(d.value)
                }}
              >
                <View className='chef-page__input' style={{ display: 'flex', alignItems: 'center' }}>
                  <Text>{DIFFS[diffIndex]?.label || '简单'}</Text>
                </View>
              </Picker>
            </View>

            <View className='chef-page__field'>
              <Text className='chef-page__label'>准备分钟</Text>
              <Input
                className='chef-page__input'
                type='number'
                value={prepareMinutes}
                placeholder='可选'
                onInput={(e) => setPrepareMinutes(e.detail.value)}
              />
            </View>
            <View className='chef-page__field'>
              <Text className='chef-page__label'>烹饪分钟</Text>
              <Input
                className='chef-page__input'
                type='number'
                value={cookMinutes}
                placeholder='可选'
                onInput={(e) => setCookMinutes(e.detail.value)}
              />
            </View>

            <IngredientPicker saveDraft={draft.save} names={materials.map(row => row.name)} onPick={(item, amount) => {
              setMaterials(prev => [...prev, {
                name: item.name, amount: amount ? amount + item.unit : '适量',
                processing: item.processing, seasoning: item.category === '调料'
              }])
            }} />
            {materials.map((row, index) => (
              <View key={index} className='chef-page__material'>
                <IngredientIcon name={row.name} />
                <Text className='chef-page__material-name'>{row.name}</Text>
                <Text className='chef-page__material-kind' onClick={() => setMaterials(prev =>
                  prev.map((item, i) => i === index ? {...item, seasoning: !item.seasoning} : item)
                )}>{row.seasoning ? '调料' : '食材'} ⇄</Text>
                <Text className='ck-muted' onClick={() => setMaterials(prev => prev.filter((_, i) => i !== index))}>移除</Text>
                <Input className='chef-page__input' value={row.amount} placeholder='用量，如 2 个'
                  onInput={e => {
                    const amount = e.detail.value
                    setMaterials(prev => prev.map((item, i) => i === index ? {...item, amount} : item))
                  }} />
              </View>
            ))}
            {materials.length > 0 && (
              <View className='chef-page__field'>
                <Text className='chef-page__label' onClick={() => setPreparing(!preparing)}>
                  {preparing ? '收起备菜清单' : `查看备菜清单 · ${materials.length} 样 ›`}
                </Text>
                {preparing && <IngredientChecklist key={JSON.stringify(materials)} items={materials} ownRecipe />}
              </View>
            )}
            <View className='chef-page__field'>
              <Text className='chef-page__label'>步骤（每行一步）</Text>
              <Textarea
                className='chef-page__textarea'
                value={stepsText}
                placeholder={'番茄切块\n鸡蛋打散炒熟\n合炒调味'}
                onInput={(e) => setStepsText(e.detail.value)}
              />
            </View>
            <View className='chef-page__field'>
              <Text className='chef-page__label'>小贴士</Text>
              <Textarea
                className='chef-page__textarea'
                value={tips}
                placeholder='可选'
                onInput={(e) => setTips(e.detail.value)}
              />
            </View>

            <Button className='chef-page__btn' disabled={saving} loading={saving} onClick={() => void save()}>
              保存菜谱
            </Button>
            {recipeId ? (
              <Button className='chef-page__btn-ghost' onClick={() => void remove()}>
                删除菜谱
              </Button>
            ) : null}
            </>}
          </View>
        </>
      )}
    </View>
  )
}
