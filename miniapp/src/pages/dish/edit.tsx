import { Image, Input, Picker, Switch, Text, Textarea, View } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { DishTemplateSavePayload } from '@/api/dishTemplate'
import {
  createDishTemplate,
  fetchDishTemplateDetail,
  publishDishTemplate,
  updateDishTemplate,
  uploadDishTemplateImage
} from '@/api/dishTemplate'
import MiniIcon from '@/components/MiniIcon'
import EmptyState from '@/components/EmptyState'
import IngredientPicker from '@/components/IngredientPicker'
import { useIngredientDraft } from '@/hooks/useIngredientDraft'
import IngredientIcon from '@/components/IngredientIcon'
import type { DishTemplate, DishTemplateIngredient, DishTemplateStep, DishTimerType } from '@/types'
import type { DishAiDraft } from '@/utils/dishAiDraft'
import { clearDishAiDraft, loadDishAiDraft } from '@/utils/dishAiDraft'
import { toAbsoluteResourceUrl } from '@/utils/resourceUrl'
import { formatSeconds } from '@/utils/cookingTask'
import './edit.scss'

const MAX_TAGS = 10
const MAX_STEP_MINUTES = 1440

const DIFFICULTIES = [
  { value: 'EASY', label: '简单' },
  { value: 'MEDIUM', label: '中等' },
  { value: 'HARD', label: '困难' }
]

const TIMER_OPTIONS: { value: DishTimerType; label: string }[] = [
  { value: 'countdown', label: '倒计时' },
  { value: 'countup', label: '正计时' },
  { value: 'none', label: '不计时' }
]

interface IngredientForm {
  iconKey?: string
  showOptions?: boolean
  name: string
  amount: string
  unit: string
  processing: string
  substitute: string
  note: string
  required: boolean
}

interface StepForm {
  collapsed?: boolean
  title: string
  description: string
  durationMinutes: string
  timerType: DishTimerType
  warning: string
  completionHint: string
  required: boolean
  canUndo: boolean
  image: string
  expanded: boolean
}

const EMPTY_STEP: StepForm = {
  title: '',
  description: '',
  durationMinutes: '',
  timerType: 'none',
  warning: '',
  completionHint: '',
  required: true,
  canUndo: true,
  image: '',
  expanded: false
}

function toIngredientForm(item: DishTemplateIngredient): IngredientForm {
  return {
    showOptions: Boolean(item.substitute || item.required === false),
    name: item.name || '',
    iconKey: item.iconKey,
    amount: item.amount || '',
    unit: item.unit || '',
    processing: item.processing || '',
    substitute: item.substitute || '',
    note: item.note || '',
    required: item.required !== false
  }
}

function toStepForm(step: DishTemplateStep): StepForm {
  // 保留秒级计时，三位小数分钟转回整秒时不会丢失精度。
  const minutes = step.durationSeconds ? Number((step.durationSeconds / 60).toFixed(3)) : 0
  return {
    title: step.title || '',
    description: step.description || '',
    durationMinutes: minutes > 0 ? String(minutes) : '',
    timerType: step.timerType || 'none',
    warning: step.warning || '',
    completionHint: step.completionHint || '',
    required: step.required !== false,
    canUndo: step.canUndo !== false,
    image: step.image || '',
    expanded: Boolean(step.warning || step.completionHint)
  }
}

function difficultyLabel(value: string): string {
  return DIFFICULTIES.find((item) => item.value === value)?.label || '简单'
}

function confidenceLabel(value?: string): string {
  if (value === 'HIGH') return '高'
  if (value === 'MEDIUM') return '中'
  return '低'
}

export default function DishTemplateEditPage() {
  const router = useRouter()
  const templateId = router.params.id || ''
  const fromAi = router.params.from === 'ai'

  const [loading, setLoading] = useState(Boolean(templateId))
  const [saving, setSaving] = useState(false)
  const saveLock = useRef(false)
  const savedId = useRef(templateId)
  const [reload, setReload] = useState(0)
  const [detail, setDetail] = useState<DishTemplate | null>(null)
  const [aiDraft, setAiDraft] = useState<DishAiDraft | null>(null)

  const [coverImage, setCoverImage] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [servings, setServings] = useState('2')
  const [difficulty, setDifficulty] = useState('EASY')
  const [tags, setTags] = useState<string[]>([])
  const [tagInput, setTagInput] = useState('')
  const [sourceType, setSourceType] = useState('MANUAL')
  const [sourceUrl, setSourceUrl] = useState('')
  const [showMore, setShowMore] = useState(false)
  const [ingredients, setIngredients] = useState<IngredientForm[]>([])
  const [steps, setSteps] = useState<StepForm[]>([{ ...EMPTY_STEP }])

  useEffect(() => {
    if (!templateId) return
    void Taro.setNavigationBarTitle({ title: '编辑菜品' })
    let alive = true
    const load = async () => {
      try {
        const tpl = await fetchDishTemplateDetail(templateId)
        if (!alive) return
        setDetail(tpl)
        setCoverImage(tpl.coverUrl || '')
        setName(tpl.name)
        setDescription(tpl.description || '')
        setServings(String(tpl.servings || 1))
        setDifficulty(tpl.difficulty || 'EASY')
        setTags(tpl.tags || [])
        setSourceType(tpl.sourceType || 'MANUAL')
        setSourceUrl(tpl.sourceUrl || '')
        setIngredients(tpl.ingredients.map(toIngredientForm))
        setSteps(tpl.steps.length > 0 ? tpl.steps.map(toStepForm) : [{ ...EMPTY_STEP }])
        if (tpl.status === 'archived') {
          Taro.showToast({ title: '已归档，仅可查看', icon: 'none' })
        }
      } catch {
        // request 层已提示
      } finally {
        if (alive) setLoading(false)
      }
    }
    void load()
    return () => {
      alive = false
    }
  }, [templateId, reload])

  useEffect(() => {
    if (templateId || !fromAi) return
    const draft = loadDishAiDraft()
    if (!draft) {
      Taro.showToast({ title: '草稿已失效，请重新识别', icon: 'none' })
      return
    }
    setAiDraft(draft)
    setCoverImage(draft.coverImage || '')
    setName(draft.name || '')
    setDescription(draft.description || '')
    setServings(draft.servings ? String(draft.servings) : '2')
    setDifficulty(draft.difficulty === 'MEDIUM' || draft.difficulty === 'HARD' ? draft.difficulty : 'EASY')
    setTags(draft.tags || [])
    setSourceType(draft.sourceType || 'AI_TEXT')
    setSourceUrl(draft.sourceUrl || '')
    setIngredients((draft.ingredients || []).filter((item) => item.name?.trim()).map(toIngredientForm))
    setSteps(draft.steps && draft.steps.length > 0 ? draft.steps.map(toStepForm) : [{ ...EMPTY_STEP }])
  }, [templateId, fromAi])

  const totalSeconds = useMemo(() => {
    return steps.reduce((sum, step) => {
      const minutes = Number(step.durationMinutes)
      return sum + (Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes * 60) : 0)
    }, 0)
  }, [steps])

  const readOnly = detail?.status === 'archived'
  const draft = useIngredientDraft(
    `template:${templateId || (fromAi ? 'ai' : 'new')}`,
    {
      name,
      description,
      servings,
      difficulty,
      coverImage,
      tags,
      tagInput,
      sourceType,
      sourceUrl,
      showMore,
      ingredients,
      steps,
      aiDraft
    },
    (saved) => {
      setName(saved.name)
      setDescription(saved.description)
      setServings(saved.servings)
      setDifficulty(saved.difficulty)
      setCoverImage(saved.coverImage)
      setTags(saved.tags)
      setTagInput(saved.tagInput)
      setSourceType(saved.sourceType)
      setSourceUrl(saved.sourceUrl)
      setShowMore(saved.showMore)
      setIngredients(saved.ingredients)
      setSteps(saved.steps)
      setAiDraft(saved.aiDraft)
    },
    !loading && !readOnly && (!templateId || !!detail)
  )

  const chooseCover = async () => {
    if (readOnly) return
    try {
      const res = await Taro.chooseImage({
        count: 1,
        sizeType: ['compressed'],
        sourceType: ['album', 'camera']
      })
      const path = res.tempFilePaths?.[0]
      if (!path) return
      Taro.showLoading({ title: '上传中…', mask: true })
      const url = await uploadDishTemplateImage(path)
      setCoverImage(url)
    } catch (err) {
      if (err instanceof Error) {
        Taro.showToast({ title: err.message || '上传失败', icon: 'none' })
      }
    } finally {
      Taro.hideLoading()
    }
  }

  const chooseStepImage = async (index: number) => {
    if (readOnly) return
    try {
      const res = await Taro.chooseImage({
        count: 1,
        sizeType: ['compressed'],
        sourceType: ['album', 'camera']
      })
      const path = res.tempFilePaths?.[0]
      if (!path) return
      Taro.showLoading({ title: '上传中…', mask: true })
      const url = await uploadDishTemplateImage(path)
      updateStep(index, { image: url })
    } catch (err) {
      if (err instanceof Error) {
        Taro.showToast({ title: err.message || '上传失败', icon: 'none' })
      }
    } finally {
      Taro.hideLoading()
    }
  }

  const updateIngredient = (index: number, patch: Partial<IngredientForm>) => {
    setIngredients((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }

  const updateStep = (index: number, patch: Partial<StepForm>) => {
    setSteps((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }

  const moveStep = (index: number, delta: number) => {
    const target = index + delta
    if (target < 0 || target >= steps.length) return
    setSteps((prev) => {
      const copy = [...prev]
      const [item] = copy.splice(index, 1)
      copy.splice(target, 0, item)
      return copy
    })
  }

  const scrollToItem = (selector: string) => {
    // 等新增或折叠的内容渲染完成，避开顶部固定导航。
    Taro.nextTick(() => Taro.pageScrollTo({ selector, offsetTop: -60, duration: 200 }))
  }

  const addStep = () => {
    setSteps((prev) => [
      ...prev.map((step) => (step.description.trim() ? { ...step, collapsed: true } : step)),
      { ...EMPTY_STEP }
    ])
    scrollToItem(`#step-${steps.length}`)
  }

  const stepMenu = async (index: number) => {
    const actions: { label: string; delta: number }[] = []
    if (index > 0) actions.push({ label: '上移一步', delta: -1 })
    if (index < steps.length - 1) actions.push({ label: '下移一步', delta: 1 })
    actions.push({ label: '删除这一步', delta: 0 })
    const result = await Taro.showActionSheet({ itemList: actions.map((action) => action.label) }).catch(() => null)
    if (!result) return
    const { delta } = actions[result.tapIndex]
    if (delta) {
      moveStep(index, delta)
      scrollToItem(`#step-${index + delta}`)
      return
    }
    const { confirm } = await Taro.showModal({
      title: `删除第 ${index + 1} 步？`,
      content: '其余步骤会自动重新编号。',
      confirmText: '删除',
      confirmColor: '#b83e27'
    })
    if (confirm) setSteps((prev) => prev.filter((_, i) => i !== index))
  }

  const addTag = () => {
    if (readOnly) return
    const value = tagInput.trim()
    if (!value) return
    if (tags.length >= MAX_TAGS) {
      Taro.showToast({ title: `最多 ${MAX_TAGS} 个标签`, icon: 'none' })
      return
    }
    if (tags.includes(value)) {
      setTagInput('')
      return
    }
    setTags((prev) => [...prev, value])
    setTagInput('')
  }

  const buildPayload = (targetStatus?: 'draft' | 'pre_created'): DishTemplateSavePayload | null => {
    if (!name.trim()) {
      Taro.showToast({ title: '请填写菜品名称', icon: 'none' })
      return null
    }
    const pendingTag = tagInput.trim()
    const payloadTags = pendingTag && !tags.includes(pendingTag) ? [...tags, pendingTag] : tags
    if (payloadTags.length > MAX_TAGS || payloadTags.some((tag) => tag.length > 16)) {
      Taro.showToast({ title: '最多 10 个标签，每个不超过 16 字', icon: 'none' })
      return null
    }
    if (sourceUrl.trim() && !/^https?:\/\//i.test(sourceUrl.trim())) {
      setShowMore(true)
      Taro.showToast({ title: '来源链接请以 http:// 或 https:// 开头', icon: 'none' })
      return null
    }
    const payloadIngredients: DishTemplateIngredient[] = []
    for (const item of ingredients) {
      if (!item.name.trim()) continue
      payloadIngredients.push({
        name: item.name.trim(),
        iconKey: item.iconKey,
        amount: item.amount.trim() || undefined,
        unit: item.unit.trim() || undefined,
        processing: item.processing.trim() || undefined,
        required: item.required,
        substitute: item.substitute.trim() || undefined,
        note: item.note.trim() || undefined
      })
    }
    const payloadSteps: DishTemplateStep[] = []
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i]
      const hasContent =
        step.title.trim() ||
        step.description.trim() ||
        step.image ||
        step.durationMinutes ||
        step.warning.trim() ||
        step.completionHint.trim()
      if (!hasContent) continue
      if (!step.description.trim()) {
        updateStep(i, { collapsed: false })
        scrollToItem(`#step-${i}`)
        Taro.showToast({ title: `第 ${i + 1} 步请填写操作说明`, icon: 'none' })
        return null
      }
      const minutes = Number(step.durationMinutes)
      if (
        (step.durationMinutes || step.timerType === 'countdown') &&
        (!Number.isFinite(minutes) || minutes > MAX_STEP_MINUTES || Math.round(minutes * 60) < 1)
      ) {
        updateStep(i, { collapsed: false })
        scrollToItem(`#step-${i}`)
        Taro.showToast({ title: `第 ${i + 1} 步时长应在 1 秒至 1440 分钟之间`, icon: 'none' })
        return null
      }
      payloadSteps.push({
        step: payloadSteps.length + 1,
        order: payloadSteps.length + 1,
        title: step.title.trim() || undefined,
        description: step.description.trim(),
        image: step.image || undefined,
        durationSeconds: minutes > 0 ? Math.round(minutes * 60) : undefined,
        timerType: step.timerType,
        warning: step.warning.trim() || undefined,
        completionHint: step.completionHint.trim() || undefined,
        required: step.required,
        canUndo: step.canUndo
      })
    }
    return {
      name: name.trim(),
      coverImage: coverImage || undefined,
      description: description.trim() || undefined,
      servings: Math.max(1, Number(servings) || 1),
      difficulty,
      tags: payloadTags,
      ingredients: payloadIngredients,
      steps: payloadSteps,
      sourceType,
      sourceUrl: sourceUrl.trim() || undefined,
      targetStatus
    }
  }

  const save = async (publishAfter: boolean, preCreated = false) => {
    if (saveLock.current || readOnly) return
    if (publishAfter && aiDraft && !templateId) {
      const modal = await Taro.showModal({
        title: '确认发布？',
        content:
          aiDraft.uncertainFields && aiDraft.uncertainFields.length > 0
            ? `AI 标出了 ${aiDraft.uncertainFields.length} 处待核对内容，确认已逐项核对后再发布。`
            : '请确认已核对 AI 生成的内容，发布后将进入厨房菜品库。',
        confirmText: '确认发布'
      })
      if (!modal.confirm) return
    }
    const targetStatus = templateId || publishAfter ? undefined : preCreated ? 'pre_created' : 'draft'
    const payload = buildPayload(targetStatus)
    if (!payload) return
    if (publishAfter && (!payload.steps || payload.steps.length === 0)) {
      Taro.showToast({ title: '发布前请至少配置一个步骤', icon: 'none' })
      return
    }
    if (saveLock.current) return
    saveLock.current = true
    setSaving(true)
    Taro.showLoading({ title: publishAfter ? '发布中…' : '保存中…', mask: true })
    let publishing = false
    try {
      if (savedId.current) {
        await updateDishTemplate(savedId.current, payload)
      } else {
        // 创建和发布是两次请求，发布失败后重试必须沿用已创建的菜品。
        savedId.current = await createDishTemplate(payload)
        if (fromAi) clearDishAiDraft()
      }
      draft.clear()
      if (publishAfter) {
        publishing = true
        await publishDishTemplate(savedId.current)
      }
    } catch (err) {
      Taro.hideLoading()
      saveLock.current = false
      setSaving(false)
      const message = publishing ? '已保存，发布失败，请重试' : err instanceof Error ? err.message : '保存失败'
      Taro.showToast({ title: message, icon: 'none' })
      return
    }
    Taro.hideLoading()
    Taro.showToast({ title: publishAfter ? '已发布' : preCreated ? '已存为预创建' : '已保存', icon: 'success' })
    setTimeout(() => {
      const fail = () => {
        saveLock.current = false
        setSaving(false)
        Taro.showToast({ title: '已保存，请返回菜品库查看', icon: 'none' })
      }
      if (templateId) Taro.navigateBack({ fail })
      else Taro.redirectTo({ url: `/pages/dish/template-detail?id=${savedId.current}`, fail })
    }, 400)
  }

  if (loading) {
    return (
      <View className="tpl-edit tpl-edit--loading">
        <Text className="tpl-edit__loading-text">正在读取菜品…</Text>
      </View>
    )
  }

  if (templateId && !detail) {
    return (
      <EmptyState
        title="菜品读取失败"
        actionText="重试"
        onAction={() => {
          setLoading(true)
          setReload((value) => value + 1)
        }}
      />
    )
  }

  return (
    <View className="tpl-edit">
      <View className="tpl-edit__nav">
        <Text onClick={() => Taro.pageScrollTo({ scrollTop: 0, duration: 200 })}>基本信息</Text>
        <Text onClick={() => Taro.pageScrollTo({ selector: '#ingredients', offsetTop: -54, duration: 200 })}>
          食材 {ingredients.length}
        </Text>
        <Text onClick={() => Taro.pageScrollTo({ selector: '#steps', offsetTop: -54, duration: 200 })}>
          步骤 {steps.length}
        </Text>
      </View>
      <View className="tpl-edit__cover-card" onClick={() => void chooseCover()}>
        {coverImage ? (
          <Image
            className="tpl-edit__cover-img"
            src={toAbsoluteResourceUrl(coverImage) || coverImage}
            mode="aspectFill"
          />
        ) : (
          <View className="tpl-edit__cover-empty">
            <MiniIcon name="plus" size="lg" tone="primary" />
            <Text className="tpl-edit__cover-tip">添加封面图</Text>
          </View>
        )}
        {coverImage ? <Text className="tpl-edit__cover-change">更换封面</Text> : null}
      </View>

      {aiDraft ? (
        <View className={`tpl-edit__ai ${aiDraft.degraded ? 'tpl-edit__ai--warn' : ''}`}>
          <View className="tpl-edit__ai-head">
            <Text className="tpl-edit__ai-title">
              {aiDraft.degraded ? 'AI 未识别成功，请手动补全' : 'AI 草稿，请核对后保存'}
            </Text>
            <Text className="tpl-edit__ai-badge">置信度{confidenceLabel(aiDraft.overallConfidence)}</Text>
          </View>
          <Text className="tpl-edit__ai-desc">{aiDraft.rejectReason || '保存后仍是草稿，不会自动发布'}</Text>
          {aiDraft.uncertainFields && aiDraft.uncertainFields.length > 0 ? (
            <View className="tpl-edit__ai-chips">
              {aiDraft.uncertainFields.map((field) => (
                <Text key={field.path} className="tpl-edit__ai-chip">
                  {field.label}
                </Text>
              ))}
            </View>
          ) : null}
          {aiDraft.reviewHints && aiDraft.reviewHints.length > 0 ? (
            <View className="tpl-edit__ai-hints">
              {aiDraft.reviewHints.slice(0, 4).map((hint, index) => (
                <Text key={`ai-hint-${index}`} className="tpl-edit__ai-hint">
                  · {hint}
                </Text>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      <View className="tpl-edit__card">
        <Text className="tpl-edit__label">菜品名称</Text>
        <Input
          className="tpl-edit__input tpl-edit__input--title"
          value={name}
          disabled={readOnly}
          placeholder="例如：番茄炒蛋"
          onInput={(e) => setName(e.detail.value)}
        />

        <Text className="tpl-edit__label">菜品介绍</Text>
        <Textarea
          className="tpl-edit__textarea"
          value={description}
          disabled={readOnly}
          maxlength={500}
          placeholder="一句话说明这道菜的口味、适合场景"
          onInput={(e) => setDescription(e.detail.value)}
        />

        <View className="tpl-edit__row">
          <View className="tpl-edit__half">
            <Text className="tpl-edit__label">难度</Text>
            <Picker
              mode="selector"
              range={DIFFICULTIES.map((item) => item.label)}
              disabled={readOnly}
              value={Math.max(
                0,
                DIFFICULTIES.findIndex((item) => item.value === difficulty)
              )}
              onChange={(e) => setDifficulty(DIFFICULTIES[Number(e.detail.value)]?.value || 'EASY')}
            >
              <View className="tpl-edit__picker">
                <Text>{difficultyLabel(difficulty)}</Text>
                <Text className="tpl-edit__picker-arrow">▾</Text>
              </View>
            </Picker>
          </View>
        </View>

        <Text className="tpl-edit__label">标签</Text>
        <View className="tpl-edit__tags">
          {tags.map((tag) => (
            <Text
              key={tag}
              className="tpl-edit__tag"
              onClick={() => !readOnly && setTags((prev) => prev.filter((item) => item !== tag))}
            >
              {tag} ×
            </Text>
          ))}
          <Input
            className="tpl-edit__tag-input"
            value={tagInput}
            maxlength={16}
            disabled={readOnly}
            placeholder={tags.length >= MAX_TAGS ? '已达上限' : '输入后点添加'}
            confirmType="done"
            onInput={(e) => setTagInput(e.detail.value)}
            onConfirm={addTag}
          />
          <Text className="tpl-edit__tag-add" onClick={addTag}>
            添加
          </Text>
        </View>

        <Text className="tpl-edit__more-toggle" onClick={() => setShowMore((prev) => !prev)}>
          {showMore ? '收起来源信息 ▴' : '补充来源信息 ▾'}
        </Text>
        {showMore ? (
          <View>
            <Text className="tpl-edit__label">来源链接（选填）</Text>
            <Input
              className="tpl-edit__input"
              value={sourceUrl}
              disabled={readOnly}
              placeholder="https://…"
              onInput={(e) => setSourceUrl(e.detail.value)}
            />
          </View>
        ) : null}
      </View>

      <View id="ingredients" className="tpl-edit__section">
        <View className="tpl-edit__section-head">
          <View>
            <Text className="tpl-edit__section-title">原材料</Text>
            <Text className="tpl-edit__section-sub">从原料库选择食材，再调整用量和处理方式</Text>
          </View>
        </View>

        {!readOnly && (
          <IngredientPicker
            allowManual={!fromAi && sourceType === 'MANUAL'}
            saveDraft={draft.save}
            names={ingredients.map((item) => item.name)}
            onPick={(item, amount) => {
              const next = toIngredientForm({
                name: item.name,
                amount,
                unit: item.unit,
                processing: item.processing,
                iconKey: item.iconKey
              })
              setIngredients((prev) =>
                prev.some((row) => row.name.trim().toLowerCase() === next.name.trim().toLowerCase())
                  ? prev
                  : [...prev, next]
              )
            }}
          />
        )}
        {ingredients.map((item, index) => (
          <View id={`ingredient-${index}`} key={`ing-${index}`} className="tpl-edit__item">
            <View className="tpl-edit__item-head">
              <View className="tpl-edit__item-index">
                <IngredientIcon name={item.name} iconKey={item.iconKey} />
                <Text>{item.name}</Text>
              </View>
              {!readOnly && (
                <Text
                  className="tpl-edit__item-del"
                  onClick={() => setIngredients((prev) => prev.filter((_, i) => i !== index))}
                >
                  删除
                </Text>
              )}
            </View>
            <View className="tpl-edit__row">
              <Input
                className="tpl-edit__input tpl-edit__half"
                value={item.amount}
                disabled={readOnly}
                placeholder="用量，如：2"
                onInput={(e) => updateIngredient(index, { amount: e.detail.value })}
              />
              <Input
                className="tpl-edit__input tpl-edit__half"
                value={item.unit}
                disabled={readOnly}
                placeholder="单位，如：个"
                onInput={(e) => updateIngredient(index, { unit: e.detail.value })}
              />
            </View>
            <Input
              className="tpl-edit__input"
              value={item.processing}
              disabled={readOnly}
              placeholder="处理方式，如：打散、切丁"
              onInput={(e) => updateIngredient(index, { processing: e.detail.value })}
            />
            <Text
              className="tpl-edit__options"
              onClick={() => updateIngredient(index, { showOptions: !item.showOptions })}
            >
              {item.showOptions ? '收起设置 ▴' : '替代食材与是否必需 ▾'}
            </Text>
            {item.showOptions && (
              <View>
                {item.substitute ? (
                  <View className="tpl-edit__item-head">
                    <Text>可用 {item.substitute} 代替</Text>
                    {!readOnly && (
                      <Text className="tpl-edit__item-del" onClick={() => updateIngredient(index, { substitute: '' })}>
                        移除
                      </Text>
                    )}
                  </View>
                ) : (
                  !readOnly && (
                    <IngredientPicker
                      substitute
                      names={[item.name]}
                      saveDraft={draft.save}
                      onPick={(row) => updateIngredient(index, { substitute: row.name })}
                    />
                  )
                )}
                <View className="tpl-edit__switch-half">
                  <Text className="tpl-edit__switch-label">必需</Text>
                  <Switch
                    checked={item.required}
                    disabled={readOnly}
                    color="#F07B1F"
                    onChange={(e) => updateIngredient(index, { required: e.detail.value })}
                  />
                </View>
              </View>
            )}
          </View>
        ))}
      </View>

      <View id="steps" className="tpl-edit__section">
        <View className="tpl-edit__section-head">
          <View>
            <Text className="tpl-edit__section-title">做菜步骤</Text>
            <Text className="tpl-edit__section-sub">
              {steps.length} 步 · 合计 {totalSeconds > 0 ? formatSeconds(totalSeconds) : '未估时'}
            </Text>
          </View>
        </View>

        {steps.map((step, index) => (
          <View id={`step-${index}`} key={`step-${index}`} className="tpl-edit__step">
            <View className="tpl-edit__step-head">
              <View className="tpl-edit__step-badge" onClick={() => updateStep(index, { collapsed: !step.collapsed })}>
                <Text className="tpl-edit__step-num">{index + 1}</Text>
                <Text className="tpl-edit__step-label">
                  {step.collapsed ? step.title.trim() || step.description.trim() || '待填写' : '操作说明'}
                </Text>
                <Text className="tpl-edit__fold">{step.collapsed ? '展开 ▾' : '收起 ▴'}</Text>
              </View>
              {!readOnly && (
                <Text className="tpl-edit__tool" onClick={() => void stepMenu(index)}>
                  更多
                </Text>
              )}
            </View>

            {!step.collapsed && (
              <View className="tpl-edit__step-body">
                <Textarea
                  className="tpl-edit__textarea"
                  value={step.description}
                  disabled={readOnly}
                  maxlength={500}
                  autoHeight
                  placeholder="例如，番茄切块，小火炒至出汁"
                  onInput={(e) => updateStep(index, { description: e.detail.value })}
                />

                <View>
                  <Text className="tpl-edit__label">计时方式</Text>
                  <View className="tpl-edit__timers">
                    {TIMER_OPTIONS.map((option) => (
                      <Text
                        key={option.value}
                        className={`tpl-edit__timer ${step.timerType === option.value ? 'tpl-edit__timer--on' : ''}`}
                        onClick={() =>
                          !readOnly &&
                          updateStep(index, {
                            timerType: option.value,
                            durationMinutes: option.value === 'none' ? '' : step.durationMinutes || '5'
                          })
                        }
                      >
                        {option.label}
                      </Text>
                    ))}
                  </View>
                  {(step.timerType !== 'none' || !!step.durationMinutes) && (
                    <View className="tpl-edit__duration">
                      <Text>预计用时</Text>
                      <Input
                        className="tpl-edit__input tpl-edit__half"
                        type="digit"
                        value={step.durationMinutes}
                        disabled={readOnly}
                        placeholder="输入分钟数"
                        onInput={(e) => updateStep(index, { durationMinutes: e.detail.value })}
                      />
                      <Text>分钟</Text>
                    </View>
                  )}
                </View>

                <View className="tpl-edit__step-extra">
                  <Text className="tpl-edit__options" onClick={() => updateStep(index, { expanded: !step.expanded })}>
                    {step.expanded ? '收起补充信息 ▴' : `${step.title || '小标题与提示'} ▾`}
                  </Text>
                  {step.expanded ? (
                    <View>
                      <Input
                        className="tpl-edit__input"
                        value={step.title}
                        disabled={readOnly}
                        placeholder="小标题（选填），如热锅下油"
                        onInput={(e) => updateStep(index, { title: e.detail.value })}
                      />
                      <Input
                        className="tpl-edit__input"
                        value={step.warning}
                        disabled={readOnly}
                        placeholder="风险提示，如：小心溅油"
                        onInput={(e) => updateStep(index, { warning: e.detail.value })}
                      />
                      <Input
                        className="tpl-edit__input"
                        value={step.completionHint}
                        disabled={readOnly}
                        placeholder="完成提示，如：表面金黄即可"
                        onInput={(e) => updateStep(index, { completionHint: e.detail.value })}
                      />
                    </View>
                  ) : null}
                </View>

                <View className="tpl-edit__step-foot">
                  {step.image ? (
                    <View className="tpl-edit__step-thumb-wrap">
                      <Image className="tpl-edit__step-thumb" src={step.image} mode="aspectFill" />
                      {!readOnly && (
                        <Text className="tpl-edit__step-thumb-del" onClick={() => updateStep(index, { image: '' })}>
                          ×
                        </Text>
                      )}
                    </View>
                  ) : (
                    !readOnly && (
                      <Text className="tpl-edit__step-img" onClick={() => void chooseStepImage(index)}>
                        ＋ 步骤图
                      </Text>
                    )
                  )}
                </View>
              </View>
            )}
          </View>
        ))}
        {!readOnly && (
          <View className="tpl-edit__next ck-pressable" onClick={addStep}>
            {steps.length ? '＋ 添加下一步' : '＋ 添加第一步'}
          </View>
        )}
      </View>

      {readOnly ? (
        <View className="tpl-edit__readonly">
          <Text>已归档的菜品仅可查看，恢复为草稿后才能编辑</Text>
        </View>
      ) : (
        <View className="tpl-edit__actions">
          {templateId ? (
            <>
              <Text
                className={`tpl-edit__btn tpl-edit__btn--${detail?.publishable ? 'ghost' : 'main'}`}
                onClick={() => void save(false)}
              >
                {saving ? '保存中…' : '保存修改'}
              </Text>
              {detail?.publishable ? (
                <Text className="tpl-edit__btn tpl-edit__btn--main" onClick={() => void save(true)}>
                  发布菜品
                </Text>
              ) : null}
            </>
          ) : (
            <>
              <Text className="tpl-edit__btn tpl-edit__btn--ghost" onClick={() => void save(false, true)}>
                存为预创建
              </Text>
              <Text className="tpl-edit__btn tpl-edit__btn--main" onClick={() => void save(false)}>
                存为草稿
              </Text>
            </>
          )}
        </View>
      )}
      {!templateId ? (
        <Text className="tpl-edit__publish-link" onClick={() => void save(true)}>
          内容已完整？保存并直接发布 →
        </Text>
      ) : null}
    </View>
  )
}
