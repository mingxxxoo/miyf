import { Image, Input, Switch, Text, Textarea, View } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { useRef, useState } from 'react'
import { publishPost, uploadPostImage } from '@/api/community'
import { fetchDishTemplates } from '@/api/dishTemplate'
import { useUserStore } from '@/stores/userStore'
import type { DishTemplate } from '@/types'
import './index.scss'

export default function CreatePostPage() {
  const { isLoggedIn, requireLogin } = useUserStore()
  const [content, setContent] = useState('')
  const [paths, setPaths] = useState<string[]>([])
  const [dish, setDish] = useState<DishTemplate>()
  const [shareRecipe, setShareRecipe] = useState(false)
  const [picker, setPicker] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [choices, setChoices] = useState<DishTemplate[]>([])
  const [page, setPage] = useState(0)
  const [more, setMore] = useState(false)
  const [searching, setSearching] = useState(false)
  const [failed, setFailed] = useState(false)
  const [sending, setSending] = useState(false)
  const [uploaded, setUploaded] = useState(0)
  const submitting = useRef(false)
  const uploads = useRef(new Map<string, string>())
  const ready = !!(content.trim() || paths.length || dish)

  const choose = async () => {
    if (sending) return
    try {
      const result = await Taro.chooseMedia({
        count: 9 - paths.length,
        mediaType: ['image'],
        sizeType: ['compressed'],
        sourceType: ['album', 'camera']
      })
      const files = result.tempFiles.filter((file) => file.size <= 10 * 1024 * 1024)
      if (files.length !== result.tempFiles.length) Taro.showToast({ title: '已跳过超过 10 MB 的图片', icon: 'none' })
      setPaths((prev) => Array.from(new Set([...prev, ...files.map((file) => file.tempFilePath)])).slice(0, 9))
    } catch (err) {
      if (!String((err as { errMsg?: string }).errMsg).includes('cancel')) {
        Taro.showToast({ title: '无法选择图片，请检查权限', icon: 'none' })
      }
    }
  }

  const search = async (next = 1) => {
    if (searching || sending) return
    setSearching(true)
    setFailed(false)
    if (next === 1) setChoices([])
    try {
      const result = await fetchDishTemplates({ status: 'published', keyword: keyword.trim(), page: next, rows: 10 })
      const rows = result.records || []
      setChoices((prev) => (next === 1 ? rows : prev.concat(rows)))
      setPage(next)
      setMore(next * 10 < result.total)
    } catch {
      setFailed(true)
    } finally {
      setSearching(false)
    }
  }

  const moveImage = async (path: string) => {
    if (sending || paths.length < 2) return
    const index = paths.indexOf(path)
    const steps = index === 0 ? [1] : index === paths.length - 1 ? [-1] : [-1, 1]
    const choice = await Taro.showActionSheet({
      itemList: steps.map((step) => (step < 0 ? '向前移动' : '向后移动'))
    }).catch(() => null)
    if (!choice || submitting.current) return
    const reordered = paths.slice()
    reordered.splice(index, 1)
    reordered.splice(index + steps[choice.tapIndex], 0, path)
    setPaths(reordered)
  }

  const submit = async () => {
    if (submitting.current || !ready) return
    // 登录校验也会异步返回，提前锁定以避免连续点击重复发布。
    submitting.current = true
    setSending(true)
    setUploaded(0)
    try {
      if (!(await requireLogin())) {
        submitting.current = false
        setSending(false)
        return
      }
      const ids: string[] = []
      // 失败重试时复用已上传的图片，保持用户选图顺序。
      for (const path of paths) {
        const id = uploads.current.get(path) || (await uploadPostImage(path))
        uploads.current.set(path, id)
        ids.push(id)
        setUploaded(ids.length)
      }
      await publishPost(content.trim(), ids, dish?.id, !!dish && shareRecipe)
    } catch (err) {
      submitting.current = false
      setSending(false)
      Taro.showToast({ title: err instanceof Error ? err.message : '发布失败，请重试', icon: 'none' })
      return
    }
    Taro.eventCenter.trigger('community:published')
    await Taro.switchTab({ url: '/pages/community/index' })
    Taro.showToast({ title: '发布成功', icon: 'success' })
  }

  if (!isLoggedIn)
    return (
      <View className="circle__foot" onClick={() => void requireLogin()}>
        登录后发布动态
      </View>
    )
  return (
    <View className="circle">
      <View className="circle__card">
        <Textarea
          className="circle__editor"
          placeholder="今天吃了什么？也可以分享生活中的小事…"
          value={content}
          maxlength={1000}
          disabled={sending}
          onInput={(e) => setContent(e.detail.value)}
        />
        <View className="circle__counter">{content.length} / 1000</View>
        <View className="circle__grid">
          {paths.map((path) => (
            <View className="circle__tile" key={path}>
              <Image
                className="circle__photo"
                src={path}
                mode="aspectFill"
                onLongPress={() => void moveImage(path)}
                onClick={() => void Taro.previewImage({ current: path, urls: paths })}
              />
              {!sending && (
                <View
                  className="circle__remove"
                  ariaRole="button"
                  ariaLabel="移除图片"
                  onClick={() => setPaths(paths.filter((p) => p !== path))}
                >
                  ×
                </View>
              )}
            </View>
          ))}
          {!sending && paths.length < 9 && (
            <View className="circle__add" onClick={choose}>
              ＋ 图片 {paths.length}/9
            </View>
          )}
        </View>
        {!sending && paths.length > 1 && <View className="circle__date">长按图片调整顺序</View>}
        <View
          className="circle__dish"
          onClick={() => {
            if (sending) return
            setPicker(!picker)
            if (!picker) void search()
          }}
        >
          {dish ? '已关联 · ' + dish.name : picker ? '收起菜品列表' : '＋ 关联菜品（可选）'}
        </View>
        {dish && (
          <View className="circle__comments">
            <View className="circle__row">
              <Text className="circle__author circle__name">一起分享做法</Text>
              <Switch
                color="#21563f"
                disabled={sending}
                checked={shareRecipe}
                onChange={(e) => setShareRecipe(e.detail.value)}
              />
            </View>
            <View className="circle__date">
              {shareRecipe
                ? '圈子里的所有用户都能看到发布时的食材、用量和文字步骤。之后修改菜谱不会更新这条动态。'
                : '当前只分享菜名。开启后，厨房外的圈子用户也能查看做法。'}
            </View>
            {!sending && (
              <View
                className="circle__toggle"
                onClick={() => {
                  setDish(undefined)
                  setShareRecipe(false)
                }}
              >
                取消关联
              </View>
            )}
          </View>
        )}
        {picker && !sending && (
          <View className="circle__comments">
            <View className="circle__row">
              <Input
                className="circle__input"
                placeholder="搜索厨房已发布的菜品"
                disabled={searching}
                value={keyword}
                confirmType="search"
                onConfirm={() => void search()}
                onInput={(e) => {
                  setKeyword(e.detail.value)
                  setMore(false)
                }}
              />
              <Text className="is-hot" onClick={() => void search()}>
                搜索
              </Text>
            </View>
            {choices.map((item) => (
              <View
                className="circle__choice"
                key={item.id}
                onClick={() => {
                  setDish(item)
                  setShareRecipe(false)
                  setPicker(false)
                }}
              >
                {item.name}
              </View>
            ))}
            {searching ? (
              <View className="circle__foot">正在查找…</View>
            ) : failed ? (
              <View className="circle__foot" onClick={() => void search()}>
                请确认已加入厨房，点击重试
              </View>
            ) : !choices.length ? (
              <View className="circle__foot">没有找到已发布的菜品</View>
            ) : (
              more && (
                <View className="circle__foot" onClick={() => void search(page + 1)}>
                  加载更多
                </View>
              )
            )}
          </View>
        )}
      </View>
      <View className="circle__row circle__publish">
        <Text>所有登录用户可见</Text>
        <View className={'circle__button' + (!ready || sending ? ' is-disabled' : '')} onClick={submit}>
          {sending ? (uploaded < paths.length ? '上传中 ' + uploaded + '/' + paths.length : '发布中…') : '发布'}
        </View>
      </View>
    </View>
  )
}
