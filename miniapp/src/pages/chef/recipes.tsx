import { Button, Image, Input, Picker, Text, Textarea, View } from '@tarojs/components'
import Taro, { useDidShow, useRouter } from '@tarojs/taro'
import { useMemo, useRef, useState } from 'react'
import {
  type ChefDish,
  type ChefRecipe,
  deleteChefRecipe,
  fetchAllChefDishes,
  fetchChefRecipe,
  saveChefRecipe
} from '@/api/kitchen'
import EmptyState from '@/components/EmptyState'
import Loading from '@/components/Loading'
import type { DishTemplateIngredient, DishTemplateStep } from '@/types'
import { formatSeconds } from '@/utils/cookingTask'
import { timerTypeLabel } from '@/utils/format'
import { toAbsoluteResourceUrl } from '@/utils/resourceUrl'
import IngredientPicker from '@/components/IngredientPicker'
import IngredientIcon from '@/components/IngredientIcon'
import { useIngredientDraft } from '@/hooks/useIngredientDraft'
import IngredientChecklist from '@/components/IngredientChecklist'
import ServiceSwitcher from '@/components/ServiceSwitcher'
import { useChefWorkbench } from '@/hooks/useChefWorkbench'
import './chef.scss'

const DIFFS = [
  { value: 'EASY', label: '简单' },
  { value: 'MEDIUM', label: '中等' },
  { value: 'HARD', label: '较难' }
]

interface Material extends DishTemplateIngredient {
  amount: string
  seasoning: boolean
}

function linesToSteps(text: string) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((description, idx) => ({ step: idx + 1, description }))
}

function recipeFields(recipe: ChefRecipe | null) {
  const steps = recipe?.steps || []
  // 带附件、计时或多行说明的步骤必须逐条编辑，按换行拆分会丢失原有信息。
  const structured = steps.some(
    (step) =>
      step.title ||
      step.image ||
      step.video ||
      step.durationSeconds ||
      (step.timerType && step.timerType !== 'none') ||
      step.parallelGroup ||
      step.completionHint ||
      step.warning ||
      step.required === false ||
      step.canUndo === false ||
      step.description?.includes('\n')
  )
  return {
    description: recipe?.description || '',
    difficulty: recipe?.difficulty || 'EASY',
    prepareMinutes: recipe?.prepareMinutes?.toString() || '',
    cookMinutes: recipe?.cookMinutes?.toString() || '',
    servings: recipe?.servings?.toString() || '2',
    materials: [
      ...(recipe?.ingredients || []).map((row) => ({ ...row, amount: row.amount || '适量', seasoning: false })),
      ...(recipe?.seasonings || []).map((row) => ({ ...row, amount: row.amount || '适量', seasoning: true }))
    ],
    stepsText: structured ? '' : steps.map((step) => step.description).join('\n'),
    detailedSteps: structured ? steps : null,
    tips: recipe?.tips || ''
  }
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
  const [detailedSteps, setDetailedSteps] = useState<DishTemplateStep[] | null>(null)
  const original = useRef<ChefRecipe | null>(null)
  const writing = useRef(false)
  const [listLoading, setListLoading] = useState(true)
  const [listFailed, setListFailed] = useState(false)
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

  const requestId = useRef(0)
  const [reading, setReading] = useState(false)
  const [failed, setFailed] = useState(false)
  const fields = {
    description,
    difficulty,
    prepareMinutes,
    cookMinutes,
    servings,
    materials,
    stepsText,
    detailedSteps,
    tips
  }
  const restoreFields = (saved: typeof fields) => {
    setDescription(saved.description)
    setDifficulty(saved.difficulty)
    setPrepareMinutes(saved.prepareMinutes)
    setCookMinutes(saved.cookMinutes)
    setServings(saved.servings)
    setMaterials(saved.materials)
    setStepsText(saved.stepsText)
    setDetailedSteps(saved.detailedSteps ?? null)
    setTips(saved.tips)
  }
  const draft = useIngredientDraft(
    `recipe:${dishId}`,
    fields,
    restoreFields,
    !!dishId && !!dishes.length && !reading && !failed
  )
  const fillRecipe = (recipe: ChefRecipe | null) => {
    original.current = recipe
    setPreparing(false)
    setRecipeId(recipe?.id)
    restoreFields(recipeFields(recipe))
  }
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
    setListLoading(true)
    setListFailed(false)
    try {
      const records = await fetchAllChefDishes()
      setDishes(records)
      const nextId = dishId && records.some((d) => d.id === dishId) ? dishId : records[0]?.id || ''
      setDishId(nextId)
      await loadDishRecipe(nextId)
    } catch {
      setListFailed(true)
    } finally {
      setListLoading(false)
    }
  }

  useDidShow(() => {
    // 从原料库返回时保留菜谱草稿。
    if (dishes.length) return
    void load()
  })

  const selectDish = async (dish?: ChefDish) => {
    if (!dish || dish.id === dishId || writing.current) return
    if (!reading && !failed && JSON.stringify(fields) !== JSON.stringify(recipeFields(original.current))) {
      const result = await Taro.showModal({
        title: '切换菜品？',
        content: '当前菜谱有未保存的修改，切换后将丢失。',
        confirmText: '放弃修改',
        cancelText: '继续编辑'
      })
      if (!result.confirm) return
      draft.clear()
    }
    setDishId(dish.id)
    void loadDishRecipe(dish.id)
  }

  const save = async () => {
    if (writing.current || reading || failed) return
    if (!dishId) {
      Taro.showToast({ title: '请先创建菜品', icon: 'none' })
      return
    }
    const steps = detailedSteps
      ? detailedSteps.map((item, index) => ({
          ...item,
          step: index + 1,
          order: index + 1,
          description: item.description.trim()
        }))
      : linesToSteps(stepsText)
    const toPayload = ({ seasoning: _seasoning, ...item }: Material) => ({
      ...item,
      amount: item.amount.trim() || '适量'
    })
    const ingredients = materials.filter((row) => !row.seasoning).map(toPayload)
    const seasonings = materials.filter((row) => row.seasoning).map(toPayload)
    if (!ingredients.length) {
      Taro.showToast({ title: '请至少选择一种食材', icon: 'none' })
      return
    }
    if (!steps.length) {
      Taro.showToast({ title: '请填写至少一步做法', icon: 'none' })
      return
    }
    const blank = steps.findIndex((step) => !step.description)
    if (blank >= 0) {
      Taro.showToast({ title: `请填写第 ${blank + 1} 步做法`, icon: 'none' })
      return
    }
    writing.current = true
    setSaving(true)
    try {
      await saveChefRecipe(dishId, {
        description: description.trim() || undefined,
        difficulty,
        prepareMinutes: prepareMinutes ? Number(prepareMinutes) : undefined,
        cookMinutes: cookMinutes ? Number(cookMinutes) : undefined,
        servings: servings ? Number(servings) : undefined,
        nutrition: original.current?.nutrition,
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
      writing.current = false
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!dishId || !recipeId || writing.current) return
    writing.current = true
    setSaving(true)
    try {
      const res = await Taro.showModal({ title: '删除菜谱', content: '确定删除该菜品的菜谱？' })
      if (!res.confirm) return
      await deleteChefRecipe(dishId)
      draft.clear()
      Taro.showToast({ title: '已删除', icon: 'success' })
      fillRecipe(null)
    } catch (err) {
      Taro.showToast({
        title: err instanceof Error ? err.message : '删除失败',
        icon: 'none'
      })
    } finally {
      writing.current = false
      setSaving(false)
    }
  }

  return (
    <View className="chef-page">
      <View className="chef-page__svc-switch">
        <ServiceSwitcher compact activeKey="chef" />
      </View>
      <View className="chef-page__hero">
        <Text className="chef-page__title">菜谱管理</Text>
        <Text className="chef-page__sub">从原料库选取食材和调料，再安排做法</Text>
      </View>

      {listLoading ? (
        <Loading text="正在读取菜品…" />
      ) : listFailed ? (
        <EmptyState title="菜品列表加载失败" actionText="重试" onAction={() => void load()} />
      ) : dishes.length === 0 ? (
        <View className="chef-page__empty">
          <EmptyState
            title="还没有菜品"
            actionText="去建菜品"
            onAction={() => Taro.navigateTo({ url: '/pages/chef/dishes' })}
          />
        </View>
      ) : (
        <>
          <View className="chef-page__card">
            <View className="chef-page__field">
              <Text className="chef-page__label">选择菜品</Text>
              <Picker
                mode="selector"
                range={dishNames}
                value={dishIndex}
                disabled={saving}
                onChange={(e) => void selectDish(dishes[Number(e.detail.value)])}
              >
                <View className="chef-page__input" style={{ display: 'flex', alignItems: 'center' }}>
                  <Text>{dishes[dishIndex]?.name || '请选择'}</Text>
                </View>
              </Picker>
            </View>

            {reading ? (
              <Text className="chef-page__tip">正在读取菜谱…</Text>
            ) : failed ? (
              <EmptyState title="菜谱读取失败" actionText="重试" onAction={() => void loadDishRecipe(dishId)} />
            ) : (
              <>
                <View className="chef-page__field">
                  <Text className="chef-page__label">简介</Text>
                  <Textarea
                    className="chef-page__textarea"
                    value={description}
                    placeholder="这道菜的一句话介绍"
                    onInput={(e) => setDescription(e.detail.value)}
                  />
                </View>

                <View className="chef-page__field">
                  <Text className="chef-page__label">难度</Text>
                  <Picker
                    mode="selector"
                    range={DIFFS.map((d) => d.label)}
                    value={diffIndex}
                    onChange={(e) => {
                      const d = DIFFS[Number(e.detail.value)]
                      if (d) setDifficulty(d.value)
                    }}
                  >
                    <View className="chef-page__input" style={{ display: 'flex', alignItems: 'center' }}>
                      <Text>{DIFFS[diffIndex]?.label || '简单'}</Text>
                    </View>
                  </Picker>
                </View>

                <View className="chef-page__field">
                  <Text className="chef-page__label">准备分钟</Text>
                  <Input
                    className="chef-page__input"
                    type="number"
                    value={prepareMinutes}
                    placeholder="可选"
                    onInput={(e) => setPrepareMinutes(e.detail.value)}
                  />
                </View>
                <View className="chef-page__field">
                  <Text className="chef-page__label">烹饪分钟</Text>
                  <Input
                    className="chef-page__input"
                    type="number"
                    value={cookMinutes}
                    placeholder="可选"
                    onInput={(e) => setCookMinutes(e.detail.value)}
                  />
                </View>

                <IngredientPicker
                  allowManual
                  saveDraft={draft.save}
                  names={materials.map((row) => row.name)}
                  onPick={(item, amount) => {
                    setMaterials((prev) => [
                      ...prev,
                      {
                        name: item.name,
                        amount: amount ? amount + item.unit : '适量',
                        processing: item.processing,
                        seasoning: item.category === '调料',
                        iconKey: item.iconKey
                      }
                    ])
                  }}
                />
                {materials.map((row, index) => (
                  <View key={index} className="chef-page__material">
                    <IngredientIcon name={row.name} iconKey={row.iconKey} />
                    <Text className="chef-page__material-name">
                      {row.name}
                      {row.unit ? `（${row.unit}）` : ''}
                    </Text>
                    <Text
                      className="chef-page__material-kind"
                      onClick={() =>
                        setMaterials((prev) =>
                          prev.map((item, i) => (i === index ? { ...item, seasoning: !item.seasoning } : item))
                        )
                      }
                    >
                      {row.seasoning ? '调料' : '食材'} ⇄
                    </Text>
                    <Text
                      className="ck-muted"
                      onClick={() => setMaterials((prev) => prev.filter((_, i) => i !== index))}
                    >
                      移除
                    </Text>
                    <Input
                      className="chef-page__input"
                      value={row.amount}
                      placeholder="用量，如 2 个"
                      onInput={(e) => {
                        const amount = e.detail.value
                        setMaterials((prev) => prev.map((item, i) => (i === index ? { ...item, amount } : item)))
                      }}
                    />
                  </View>
                ))}
                {materials.length > 0 && (
                  <View className="chef-page__field">
                    <Text className="chef-page__label" onClick={() => setPreparing(!preparing)}>
                      {preparing ? '收起备菜清单' : `查看备菜清单 · ${materials.length} 样 ›`}
                    </Text>
                    {preparing && <IngredientChecklist key={JSON.stringify(materials)} items={materials} ownRecipe />}
                  </View>
                )}
                <View className="chef-page__field">
                  {detailedSteps ? (
                    <>
                      {detailedSteps.map((step, index) => (
                        <View key={index} className="chef-page__field">
                          <Text className="chef-page__label">
                            第 {index + 1} 步 {step.title || ''}
                            {step.timerType && step.timerType !== 'none' ? ` · ${timerTypeLabel(step.timerType)}` : ''}
                            {step.durationSeconds ? ` · ${formatSeconds(step.durationSeconds)}` : ''}
                          </Text>
                          {step.image && (
                            <Image
                              className="chef-page__step-image"
                              mode="aspectFill"
                              lazyLoad
                              src={toAbsoluteResourceUrl(step.image) || step.image}
                              onClick={() => {
                                const url = toAbsoluteResourceUrl(step.image)
                                if (url)
                                  void Taro.previewImage({ urls: [url] }).catch(() =>
                                    Taro.showToast({ title: '图片预览失败，请重试', icon: 'none' })
                                  )
                              }}
                            />
                          )}
                          {step.warning && <Text className="chef-page__tip">注意事项　{step.warning}</Text>}
                          {step.completionHint && (
                            <Text className="chef-page__tip">完成标准　{step.completionHint}</Text>
                          )}
                          <Textarea
                            className="chef-page__textarea"
                            value={step.description}
                            maxlength={-1}
                            disabled={saving}
                            placeholder="填写操作说明"
                            onInput={(e) => {
                              const value = e.detail.value
                              setDetailedSteps(
                                (prev) =>
                                  prev?.map((row, i) => (i === index ? { ...row, description: value } : row)) ?? null
                              )
                            }}
                          />
                          <Text
                            className="ck-muted"
                            onClick={async () => {
                              if (writing.current) return
                              const res = await Taro.showModal({
                                title: `移除第 ${index + 1} 步？`,
                                content: '该步骤的图片和计时设置也会移除。'
                              })
                              if (res.confirm) setDetailedSteps((prev) => prev?.filter((_, i) => i !== index) ?? null)
                            }}
                          >
                            移除此步
                          </Text>
                        </View>
                      ))}
                      <Button
                        className="chef-page__btn-ghost"
                        disabled={saving}
                        onClick={() => setDetailedSteps((prev) => [...(prev || []), { description: '' }])}
                      >
                        添加步骤
                      </Button>
                    </>
                  ) : (
                    <>
                      <Text className="chef-page__label">步骤（每行一步）</Text>
                      <Textarea
                        className="chef-page__textarea"
                        value={stepsText}
                        maxlength={-1}
                        placeholder={'番茄切块\n鸡蛋打散炒熟\n合炒调味'}
                        onInput={(e) => setStepsText(e.detail.value)}
                      />
                    </>
                  )}
                </View>
                <View className="chef-page__field">
                  <Text className="chef-page__label">小贴士</Text>
                  <Textarea
                    className="chef-page__textarea"
                    value={tips}
                    placeholder="可选"
                    onInput={(e) => setTips(e.detail.value)}
                  />
                </View>

                <Button className="chef-page__btn" disabled={saving} loading={saving} onClick={() => void save()}>
                  保存菜谱
                </Button>
                {recipeId ? (
                  <Button className="chef-page__btn-ghost" disabled={saving} onClick={() => void remove()}>
                    删除菜谱
                  </Button>
                ) : null}
              </>
            )}
          </View>
        </>
      )}
    </View>
  )
}
