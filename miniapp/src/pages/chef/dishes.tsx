import { Button, Image, Input, Picker, ScrollView, Switch, Text, Textarea, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useMemo, useRef, useState } from 'react'
import { type ChefDishAiDraft, type ChefDishAiRecipeDraft, extractChefDishes } from '@/api/ai'
import { fetchCategories } from '@/api/category'
import MiniIcon from '@/components/MiniIcon'
import {
  type ChefDish,
  type ChefDishSavePayload,
  createChefCategory,
  createChefDish,
  deleteChefDish,
  fetchAllChefDishes,
  publishChefDish,
  saveChefRecipe,
  submitChefDish,
  unpublishChefDish,
  updateChefDish,
  uploadChefDishImage,
  withdrawChefDish
} from '@/api/kitchen'
import AiPromptSheet from '@/components/AiPromptSheet'
import IngredientPicker from '@/components/IngredientPicker'
import { useIngredientDraft } from '@/hooks/useIngredientDraft'
import IngredientIcon from '@/components/IngredientIcon'
import EmptyState from '@/components/EmptyState'
import ServiceSwitcher from '@/components/ServiceSwitcher'
import { useChefWorkbench } from '@/hooks/useChefWorkbench'
import type { Category, DishTemplateIngredient } from '@/types'
import { toAbsoluteResourceUrl, toResourceUrl } from '@/utils/resourceUrl'
import './chef.scss'

const MAX_IMAGES = 6
type PendingRecipe = Omit<ChefDishAiRecipeDraft, 'ingredients'> & { ingredients?: DishTemplateIngredient[] }

const AUDIT_LABEL: Record<string, { text: string; tone: string }> = {
  DRAFT: { text: '草稿', tone: '' },
  PENDING_REVIEW: { text: '审核中', tone: 'warn' },
  APPROVED: { text: '已通过', tone: 'ok' },
  REJECTED: { text: '已驳回', tone: 'bad' }
}

const STATUS_LABEL: Record<string, string> = {
  DRAFT: '草稿',
  ON_SALE: '已上架',
  OFF_SALE: '已下架'
}

function isRemotePath(path: string) {
  // 微信开发者工具会把本机临时文件表示为 http://tmp/...，需先上传。
  if (/^https?:\/\/(tmp|usr)\//i.test(path)) return false
  return path.startsWith('/r/') || /^https?:\/\//i.test(path)
}

function displaySrc(path: string) {
  return toAbsoluteResourceUrl(path) || path
}

async function resolveUploadPaths(paths: string[]): Promise<string[]> {
  const out: string[] = []
  for (const path of paths) {
    if (!path) continue
    if (isRemotePath(path)) {
      out.push(toResourceUrl(path) || path)
    } else {
      out.push(await uploadChefDishImage(path))
    }
  }
  return out
}

export default function ChefDishesPage() {
  useChefWorkbench()
  const [list, setList] = useState<ChefDish[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const saveLock = useRef(false)
  const latestLoad = useRef(0)
  const [loadFailed, setLoadFailed] = useState(false)

  const [name, setName] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [stockType, setStockType] = useState<'UNLIMITED' | 'LIMITED'>('UNLIMITED')
  const [stock, setStock] = useState('')
  const [unit, setUnit] = useState('份')
  const [recommend, setRecommend] = useState(false)
  const [description, setDescription] = useState('')
  const [images, setImages] = useState<string[]>([])

  const [keyword, setKeyword] = useState('')
  const [tab, setTab] = useState<'ALL' | 'ON_SALE' | 'PENDING' | 'OFF'>('ALL')
  const [creating, setCreating] = useState(false)

  const [aiOpen, setAiOpen] = useState(false)
  const [aiText, setAiText] = useState('')
  const [aiUrl, setAiUrl] = useState('')
  const [aiSubmitting, setAiSubmitting] = useState(false)
  const [aiDrafts, setAiDrafts] = useState<ChefDishAiDraft[]>([])
  const [aiDraftIndex, setAiDraftIndex] = useState(0)
  const [pendingRecipe, setPendingRecipe] = useState<PendingRecipe | null>(null)
  const draft = useIngredientDraft(
    'chef-dish',
    {
      editingId,
      name,
      categoryId,
      stockType,
      stock,
      unit,
      recommend,
      description,
      images,
      aiDrafts,
      aiDraftIndex,
      pendingRecipe
    },
    (saved) => {
      setCreating(true)
      setEditingId(saved.editingId)
      setName(saved.name)
      setCategoryId(saved.categoryId)
      setStockType(saved.stockType)
      setStock(saved.stock)
      setUnit(saved.unit)
      setRecommend(saved.recommend)
      setDescription(saved.description)
      setImages(saved.images)
      setAiDrafts(saved.aiDrafts)
      setAiDraftIndex(saved.aiDraftIndex)
      setPendingRecipe(saved.pendingRecipe)
    }
  )

  const categoryNames = useMemo(() => categories.map((c) => c.name), [categories])
  const categoryIndex = categories.findIndex((c) => c.id === categoryId)

  const counts = useMemo(() => {
    const all = list.length
    const onSale = list.filter((d) => d.status === 'ON_SALE').length
    const pending = list.filter((d) => d.auditStatus === 'PENDING_REVIEW').length
    const off = list.filter((d) => d.status === 'OFF_SALE' || d.status === 'DRAFT').length
    return { all, onSale, pending, off }
  }, [list])

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return list.filter((d) => {
      if (tab === 'ON_SALE' && d.status !== 'ON_SALE') return false
      if (tab === 'PENDING' && d.auditStatus !== 'PENDING_REVIEW') return false
      if (tab === 'OFF' && d.status !== 'OFF_SALE' && d.status !== 'DRAFT') return false
      if (!q) return true
      return (d.name || '').toLowerCase().includes(q) || (d.categoryName || '').toLowerCase().includes(q)
    })
  }, [list, tab, keyword])

  const showForm = creating || editingId != null || list.length === 0

  const resetForm = () => {
    draft.clear()
    setEditingId(null)
    setCreating(false)
    setName('')
    setCategoryId(categories[0]?.id || '')
    setStockType('UNLIMITED')
    setStock('')
    setUnit('份')
    setRecommend(false)
    setDescription('')
    setImages([])
    setPendingRecipe(null)
    setAiDrafts([])
    setAiDraftIndex(0)
  }

  const applyAiDraftToForm = (draft: ChefDishAiDraft, cats: Category[]) => {
    setEditingId(null)
    setCreating(true)
    setName(draft.name || '')
    const matchedId = draft.categoryId || ''
    const inList = matchedId && cats.some((c) => c.id === matchedId)
    setCategoryId(inList ? matchedId : cats[0]?.id || '')
    setStockType('UNLIMITED')
    setStock('')
    setUnit('份')
    setRecommend(false)
    const descParts = [draft.subtitle, draft.description].filter(Boolean)
    setDescription(descParts.join(' · ') || '')
    setImages([])
    setPendingRecipe(draft.recipe || null)
    Taro.pageScrollTo({ scrollTop: 0, duration: 200 })
  }

  const runAiExtract = async () => {
    const text = aiText.trim()
    const url = aiUrl.trim()
    if (!text && !url) {
      Taro.showToast({ title: '请粘贴菜品文字或链接', icon: 'none' })
      return
    }
    if (aiSubmitting) return
    setAiSubmitting(true)
    try {
      const result = await extractChefDishes({
        text: text || undefined,
        url: url || undefined
      })
      if (result.degraded && (!result.dishes || result.dishes.length === 0)) {
        setAiOpen(false)
        setEditingId(null)
        setCreating(true)
        Taro.showToast({
          title: result.rejectReason || 'AI 暂不可用，请手动填写',
          icon: 'none'
        })
        return
      }
      if (!result.dishes.length) {
        Taro.showToast({
          title: result.rejectReason || '未识别到菜品',
          icon: 'none'
        })
        return
      }
      let cats = categories
      const first = result.dishes[0]
      if (first.newCategory && first.categoryName && !first.categoryId) {
        try {
          const created = await createChefCategory({
            name: first.categoryName.trim(),
            status: 'ENABLED'
          })
          cats = await fetchCategories().catch(() => cats)
          setCategories(cats)
          first.categoryId = created.id
          first.newCategory = false
        } catch {
          // 分类创建失败时仍回填表单，提示厨师手动选分类
          Taro.showToast({ title: '新分类创建失败，请手动选择', icon: 'none' })
        }
      }
      setAiDrafts(result.dishes)
      setAiDraftIndex(0)
      applyAiDraftToForm(first, cats)
      setAiOpen(false)
      setAiText('')
      setAiUrl('')
      const tip =
        result.dishes.length > 1 ? `已识别 ${result.dishes.length} 道菜，请确认后保存` : '已填入草稿，请确认后保存'
      Taro.showToast({ title: tip, icon: 'none' })
    } catch {
      // request 层已 toast
    } finally {
      setAiSubmitting(false)
    }
  }

  const load = async () => {
    const request = ++latestLoad.current
    try {
      const [records, cats] = await Promise.all([fetchAllChefDishes(), fetchCategories()])
      if (request !== latestLoad.current) return
      setLoadFailed(false)
      setList(records)
      setCategories(cats)
      if (cats.length > 0) setCategoryId((prev) => prev || cats[0].id)
    } catch {
      if (request === latestLoad.current) setLoadFailed(true)
    }
  }

  useDidShow(() => {
    void load()
  })

  const chooseImages = async () => {
    const remain = MAX_IMAGES - images.length
    if (remain <= 0) {
      Taro.showToast({ title: `最多 ${MAX_IMAGES} 张`, icon: 'none' })
      return
    }
    try {
      const res = await Taro.chooseImage({
        count: remain,
        sizeType: ['compressed'],
        sourceType: ['album', 'camera']
      })
      const paths = res.tempFilePaths || []
      if (paths.length) {
        setImages((prev) => [...prev, ...paths].slice(0, MAX_IMAGES))
      }
    } catch {
      // user cancel
    }
  }

  const startEdit = (d: ChefDish) => {
    if (d.auditStatus === 'PENDING_REVIEW') {
      Taro.showToast({ title: '审核中不可编辑，请先撤回', icon: 'none' })
      return
    }
    setCreating(false)
    setEditingId(d.id)
    setPendingRecipe(null)
    setAiDrafts([])
    setAiDraftIndex(0)
    setName(d.name || '')
    setCategoryId(d.categoryId || categories[0]?.id || '')
    setStockType(d.stockType === 'LIMITED' ? 'LIMITED' : 'UNLIMITED')
    setStock(d.stockType === 'LIMITED' ? String(d.stock ?? 0) : '')
    setUnit(d.unit || '份')
    setRecommend(Boolean(d.recommend))
    setDescription(d.description || '')
    const gallery = d.images?.length ? d.images : d.coverUrl || d.coverImage ? [d.coverUrl || d.coverImage!] : []
    setImages(gallery)
    Taro.pageScrollTo({ scrollTop: 0, duration: 200 })
  }

  const buildPayload = async (): Promise<ChefDishSavePayload | null> => {
    if (!name.trim()) {
      Taro.showToast({ title: '请填写菜名', icon: 'none' })
      return null
    }
    if (loadFailed || categoryIndex < 0) {
      const title = loadFailed
        ? '请先重试加载菜品和分类'
        : categories.length
          ? '请重新选择有效分类'
          : '暂无分类，请先去分类管理新建'
      Taro.showToast({ title, icon: 'none' })
      return null
    }
    Taro.showLoading({ title: '保存中…', mask: true })
    try {
      const uploaded = await resolveUploadPaths(images)
      const coverImage = uploaded[0] || ''
      return {
        name: name.trim(),
        categoryId,
        stockType,
        stock: stockType === 'LIMITED' ? Number(stock) || 0 : undefined,
        unit: unit.trim() || '份',
        recommend,
        description: description.trim() || undefined,
        coverImage,
        images: uploaded
      }
    } finally {
      Taro.hideLoading()
    }
  }

  const save = async () => {
    if (saveLock.current) return
    saveLock.current = true
    setSaving(true)
    try {
      const payload = await buildPayload()
      if (!payload) return
      const saved = editingId ? await updateChefDish(editingId, payload) : await createChefDish(payload)
      draft.clear()
      if (pendingRecipe) {
        // 菜品已落库。若菜谱写入失败，重试应更新同一菜品，避免重复创建。
        setEditingId(saved.id)
        await saveRecipeForDish(saved.id, pendingRecipe)
      }
      const remaining = aiDrafts.filter((_, i) => i !== aiDraftIndex)
      if (remaining.length > 0) {
        setAiDrafts(remaining)
        setAiDraftIndex(0)
        applyAiDraftToForm(remaining[0], categories)
        Taro.showToast({
          title: `已保存，还有 ${remaining.length} 道待确认`,
          icon: 'none'
        })
      } else {
        Taro.showToast({ title: editingId ? '已保存' : '已保存草稿', icon: 'success' })
        resetForm()
      }
      await load()
    } catch (e) {
      Taro.showToast({
        title: e instanceof Error ? e.message : '保存失败',
        icon: 'none'
      })
    } finally {
      saveLock.current = false
      setSaving(false)
    }
  }

  const saveRecipeForDish = async (dishId: string, recipe: PendingRecipe) => {
    try {
      await saveChefRecipe(dishId, {
        difficulty: recipe.difficulty || undefined,
        prepareMinutes: recipe.prepareMinutes,
        cookMinutes: recipe.cookMinutes,
        servings: recipe.servings,
        ingredients: (recipe.ingredients || [])
          .filter((i) => i.name?.trim())
          .map((i) => ({
            name: i.name.trim(),
            amount: (i.amount || '').trim(),
            processing: i.processing,
            iconKey: i.iconKey
          })),
        seasonings: (recipe.seasonings || [])
          .filter((i) => i.name?.trim())
          .map((i) => ({ name: i.name.trim(), amount: (i.amount || '').trim() })),
        steps: (recipe.steps || [])
          .filter((s) => s.content?.trim())
          .map((s, idx) => ({
            step: s.step ?? idx + 1,
            description: (s.content || '').trim()
          }))
      })
    } catch {
      throw new Error('菜品已存，菜谱未保存，请重试')
    }
  }

  const runAction = async (fn: () => Promise<unknown>) => {
    try {
      await fn()
      await load()
    } catch {
      // request layer toasts
    }
  }

  return (
    <View className="chef-page">
      <View className="chef-page__svc-switch">
        <ServiceSwitcher compact activeKey="chef" />
      </View>
      <View className="chef-dish__toolbar">
        <Text className="chef-dish__heading">菜品管理</Text>
        <View
          className="chef-page__search-ai ck-pressable"
          onClick={() => {
            setAiOpen(true)
            setAiText('')
            setAiUrl('')
          }}
        >
          <MiniIcon name="spark" tone="pine" size="sm" />
          <Text>AI 建菜</Text>
        </View>
        <View
          className="chef-page__search-add ck-pressable"
          onClick={() => {
            if (saveLock.current) return
            if (!showForm || editingId || aiDrafts.length) {
              resetForm()
              setCreating(true)
            }
            Taro.pageScrollTo({ scrollTop: 0, duration: 200 })
          }}
        >
          <MiniIcon name="plus" tone="white" size="sm" />
          <Text>新菜品</Text>
        </View>
      </View>
      <View className="chef-page__search">
        <MiniIcon name="search" size="sm" tone="pine" />
        <Input
          className="chef-page__search-input"
          value={keyword}
          confirmType="search"
          placeholder="搜索菜名或分类"
          onInput={(e) => setKeyword(e.detail.value)}
        />
        {keyword && (
          <Text className="chef-page__clear" onClick={() => setKeyword('')}>
            清空
          </Text>
        )}
      </View>

      <ScrollView scrollX className="chef-page__tabs">
        <View className="chef-page__tabs-inner">
          {(
            [
              { key: 'ALL', label: '全部', n: counts.all },
              { key: 'ON_SALE', label: '在售', n: counts.onSale },
              { key: 'PENDING', label: '提审中', n: counts.pending },
              { key: 'OFF', label: '已下架', n: counts.off }
            ] as const
          ).map((t) => (
            <Text
              key={t.key}
              className={`chef-page__tab ${tab === t.key ? 'chef-page__tab--on' : ''}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
              <Text className="chef-page__tab-count">{t.n}</Text>
            </Text>
          ))}
        </View>
      </ScrollView>

      {loadFailed && (
        <View className="chef-page__card" onClick={() => void load()}>
          <Text>菜品或分类加载失败，点击重试</Text>
        </View>
      )}
      {(showForm || editingId) && (
        <View className="chef-page__card">
          <Text className="chef-dish__form-title">{editingId ? '编辑菜品' : '新增菜品'}</Text>
          {aiDrafts.length > 1 ? (
            <ScrollView scrollX className="chef-dish__ai-picks" enhanced showScrollbar={false}>
              {aiDrafts.map((d, i) => (
                <Text
                  key={`${d.name}-${i}`}
                  className={`chef-dish__ai-pick ${i === aiDraftIndex ? 'chef-dish__ai-pick--on' : ''}`}
                  onClick={() => {
                    setAiDraftIndex(i)
                    applyAiDraftToForm(d, categories)
                  }}
                >
                  {d.name || `菜 ${i + 1}`}
                </Text>
              ))}
            </ScrollView>
          ) : null}
          {pendingRecipe ? <Text className="chef-dish__ai-tip">已附带菜谱草稿，保存后将一并写入</Text> : null}

          <View className="chef-page__field">
            <Text className="chef-page__label">菜品图片（首张为封面）</Text>
            <View className="chef-dish__images">
              {images.map((src, index) => (
                <View key={`${src}-${index}`} className="chef-dish__thumb-wrap">
                  <Image className="chef-dish__thumb" src={displaySrc(src)} mode="aspectFill" />
                  {index === 0 && <Text className="chef-dish__thumb-cover">封面</Text>}
                  <Text
                    className="chef-dish__thumb-del"
                    onClick={() => setImages((prev) => prev.filter((_, i) => i !== index))}
                  >
                    ×
                  </Text>
                </View>
              ))}
              {images.length < MAX_IMAGES && (
                <View className="chef-dish__add ck-pressable" onClick={() => void chooseImages()}>
                  <MiniIcon name="camera" tone="pine" />
                  <Text className="chef-dish__add-text">{images.length ? '继续添加' : '添加封面'}</Text>
                </View>
              )}
            </View>
          </View>

          <View className="chef-page__field">
            <Text className="chef-page__label">菜名</Text>
            <Input
              className="chef-page__input"
              value={name}
              placeholder="例如：番茄炒蛋"
              onInput={(e) => setName(e.detail.value)}
            />
          </View>

          <View className="chef-page__field">
            <Text className="chef-page__label">分类</Text>
            {loadFailed ? (
              <Text className="ck-muted" onClick={() => void load()}>
                重新加载分类 ›
              </Text>
            ) : categories.length > 0 ? (
              <Picker
                mode="selector"
                range={categoryNames}
                value={Math.max(0, categoryIndex)}
                onChange={(e) => {
                  const idx = Number(e.detail.value)
                  const cat = categories[idx]
                  if (cat) setCategoryId(cat.id)
                }}
              >
                <View className="chef-page__input" style={{ display: 'flex', alignItems: 'center' }}>
                  <Text>{categories[categoryIndex]?.name || '请选择'}</Text>
                </View>
              </Picker>
            ) : (
              <Text className="ck-muted" onClick={() => Taro.navigateTo({ url: '/pages/chef/categories' })}>
                暂无分类，去新建 ›
              </Text>
            )}
          </View>

          <View className="chef-page__field">
            <View className="chef-page__switch-row">
              <View>
                <Text className="chef-page__switch-text">标记为推荐</Text>
                <Text className="chef-page__switch-hint">食客端推荐列表会优先展示</Text>
              </View>
              <Switch checked={recommend} color="#FFB36B" onChange={(e) => setRecommend(Boolean(e.detail.value))} />
            </View>
          </View>

          <View className="chef-page__field">
            <Text className="chef-page__label">简介（可选）</Text>
            <Textarea
              className="chef-page__textarea"
              value={description}
              placeholder="口味、食材或做法亮点"
              maxlength={200}
              onInput={(e) => setDescription(e.detail.value)}
            />
          </View>

          {(!editingId || pendingRecipe) && (
            <View className="chef-page__field">
              <Text className="chef-page__label">备菜原料（可选）</Text>
              <IngredientPicker
                allowManual={!aiDrafts.length}
                saveDraft={draft.save}
                names={(pendingRecipe?.ingredients || []).map((row) => row.name)}
                onPick={(item, amount) =>
                  setPendingRecipe((prev) => ({
                    ...prev,
                    ingredients: [
                      ...(prev?.ingredients || []),
                      {
                        name: item.name,
                        amount: amount ? amount + item.unit : '适量',
                        processing: item.processing,
                        iconKey: item.iconKey
                      }
                    ]
                  }))
                }
              />
              {pendingRecipe?.ingredients?.map((row, index) => (
                <View key={index} className="chef-page__switch-row">
                  <IngredientIcon name={row.name} iconKey={row.iconKey} />
                  <Text className="chef-dish__ingredient">
                    {row.name} · {row.amount || '适量'}
                  </Text>
                  <Text
                    className="ck-muted"
                    onClick={() => {
                      const ingredients = pendingRecipe.ingredients?.filter((_, i) => i !== index)
                      setPendingRecipe(
                        !ingredients?.length && !aiDrafts[aiDraftIndex]?.recipe
                          ? null
                          : { ...pendingRecipe, ingredients }
                      )
                    }}
                  >
                    移除
                  </Text>
                </View>
              ))}
            </View>
          )}
          <Button
            className="ck-btn-primary chef-page__btn"
            loading={saving}
            disabled={saving || loadFailed}
            onClick={() => void save()}
          >
            {editingId ? '保存修改' : '保存为草稿'}
          </Button>
          {(editingId || (creating && list.length > 0)) && (
            <Button className="chef-page__btn-ghost" disabled={saving} onClick={resetForm}>
              {editingId ? '取消编辑' : '取消新建'}
            </Button>
          )}
        </View>
      )}

      <Text className="chef-page__section-title">我的菜品（{filtered.length}）</Text>
      {filtered.length === 0 ? (
        <View className="chef-page__empty">
          <EmptyState title="没有匹配的菜品" description="换个筛选条件，或点右上角新建" />
        </View>
      ) : (
        filtered.map((d) => {
          const audit = AUDIT_LABEL[d.auditStatus || ''] || { text: d.auditStatus || '', tone: '' }
          return (
            <View key={d.id} className="chef-page__card">
              <View className="chef-dish__item">
                {d.coverUrl ? (
                  <Image className="chef-dish__cover" src={d.coverUrl} mode="aspectFill" />
                ) : (
                  <View className="chef-dish__cover-empty">
                    <MiniIcon name="dish" size="lg" tone="pine" />
                  </View>
                )}
                <View className="chef-dish__meta">
                  <Text className="chef-dish__name">{d.name}</Text>
                  <View className="chef-dish__tags">
                    {d.recommend && <Text className="chef-dish__tag chef-dish__tag--rec">推荐</Text>}
                    {audit.text && (
                      <Text className={`chef-dish__tag ${audit.tone ? `chef-dish__tag--${audit.tone}` : ''}`}>
                        {audit.text}
                      </Text>
                    )}
                    <Text className="chef-dish__tag">{STATUS_LABEL[d.status] || d.status}</Text>
                  </View>
                  <Text className="chef-dish__desc">
                    {d.categoryName || '未分类'}
                    {d.stockType === 'LIMITED' && !d.stock ? ' · 已约满' : ''}
                    {d.rejectReason ? ` · 驳回：${d.rejectReason}` : ''}
                  </Text>
                </View>
              </View>
              <View className="chef-page__actions chef-dish__controls">
                <Button className="chef-page__action chef-page__action--ghost" size="mini" onClick={() => startEdit(d)}>
                  <MiniIcon name="pencil" tone="pine" size="sm" />
                  编辑
                </Button>
                <Button
                  className="chef-page__action chef-page__action--ghost"
                  size="mini"
                  onClick={() => Taro.navigateTo({ url: `/pages/chef/recipes?dishId=${d.id}` })}
                >
                  <MiniIcon name="cookbook" tone="pine" size="sm" />
                  菜谱
                </Button>
                {d.auditStatus === 'PENDING_REVIEW' && (
                  <Button
                    className="chef-page__action chef-page__action--danger"
                    size="mini"
                    onClick={() => void runAction(() => withdrawChefDish(d.id))}
                  >
                    撤回
                  </Button>
                )}
                {(d.auditStatus === 'DRAFT' || d.auditStatus === 'REJECTED' || !d.auditStatus) && (
                  <Button
                    className="chef-page__action chef-page__action--ok"
                    size="mini"
                    onClick={() =>
                      void runAction(async () => {
                        await submitChefDish(d.id)
                        Taro.showToast({ title: '已提交审核', icon: 'success' })
                      })
                    }
                  >
                    提审
                  </Button>
                )}
                {d.auditStatus === 'APPROVED' && d.status !== 'ON_SALE' && (
                  <Button
                    className="chef-page__action chef-page__action--ok"
                    size="mini"
                    onClick={() =>
                      void runAction(async () => {
                        await publishChefDish(d.id)
                        Taro.showToast({ title: '已上架', icon: 'success' })
                      })
                    }
                  >
                    上架
                  </Button>
                )}
                {d.auditStatus === 'APPROVED' && d.status === 'ON_SALE' && (
                  <Button
                    className="chef-page__action chef-page__action--danger"
                    size="mini"
                    onClick={() =>
                      void runAction(async () => {
                        await unpublishChefDish(d.id)
                        Taro.showToast({ title: '已下架', icon: 'success' })
                      })
                    }
                  >
                    下架
                  </Button>
                )}
                {(d.status === 'OFF_SALE' || d.status === 'DRAFT') && d.auditStatus !== 'PENDING_REVIEW' && (
                  <Button
                    className="chef-page__action chef-page__action--danger"
                    size="mini"
                    onClick={() =>
                      void (async () => {
                        const res = await Taro.showModal({
                          title: '删除菜品',
                          content: `确定删除「${d.name}」？删除后不可恢复。`
                        })
                        if (!res.confirm) return
                        await runAction(async () => {
                          await deleteChefDish(d.id)
                          if (editingId === d.id) resetForm()
                          Taro.showToast({ title: '已删除', icon: 'success' })
                        })
                      })()
                    }
                  >
                    删除
                  </Button>
                )}
              </View>
            </View>
          )
        })
      )}

      <AiPromptSheet
        visible={aiOpen}
        title="AI 建菜"
        hint="粘贴菜谱文字或网页链接，识别后填入表单，确认再保存。"
        placeholder="例如：红烧肉，五花肉慢炖，少油微甜…"
        showUrl
        submitting={aiSubmitting}
        text={aiText}
        url={aiUrl}
        onTextChange={setAiText}
        onUrlChange={setAiUrl}
        onClose={() => setAiOpen(false)}
        onSubmit={() => void runAiExtract()}
      />
    </View>
  )
}
