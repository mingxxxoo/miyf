import { Button, Image, Input, Text, Textarea, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useRef, useState } from 'react'
import Loading from '@/components/Loading'
import EmptyState from '@/components/EmptyState'
import { fetchInvite, fetchMyKitchen, type InviteVo, saveMyKitchen, uploadKitchenCover } from '@/api/kitchen'
import ServiceSwitcher from '@/components/ServiceSwitcher'
import { useChefWorkbench } from '@/hooks/useChefWorkbench'
import { toAbsoluteResourceUrl } from '@/utils/resourceUrl'
import './chef.scss'

export default function ChefKitchenPage() {
  useChefWorkbench()
  const [name, setName] = useState('')
  const [intro, setIntro] = useState('')
  const [coverImage, setCoverImage] = useState('')
  const [coverPreview, setCoverPreview] = useState('')
  const [invite, setInvite] = useState<InviteVo | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const initialized = useRef(false)
  const busy = useRef(false)
  const request = useRef(0)

  const load = async () => {
    const current = ++request.current
    setLoading(true)
    setFailed(false)
    try {
      const kitchen = await fetchMyKitchen()
      if (current !== request.current) return
      initialized.current = true
      if (!kitchen) return
      setName(kitchen.name || '')
      setIntro(kitchen.intro || '')
      setCoverImage(kitchen.coverImage || '')
      setCoverPreview(toAbsoluteResourceUrl(kitchen.coverImage) || '')
      void fetchInvite()
        .then(setInvite)
        .catch(() => setInvite(null))
    } catch {
      if (current === request.current) setFailed(true)
    } finally {
      if (current === request.current) setLoading(false)
    }
  }

  useDidShow(() => {
    // 从相册返回也会触发 onShow，避免覆盖尚未保存的名称和简介。
    if (!initialized.current) void load()
  })

  const pickCover = async () => {
    if (busy.current) return
    busy.current = true
    setUploading(true)
    try {
      const picked = await Taro.chooseImage({ count: 1, sizeType: ['compressed'] })
      const path = picked.tempFilePaths?.[0]
      if (!path) return
      const url = await uploadKitchenCover(path)
      setCoverImage(url)
      setCoverPreview(toAbsoluteResourceUrl(url) || path)
      Taro.showToast({ title: '封面已上传', icon: 'success' })
    } catch (err) {
      if (/cancel/i.test(String((err as { errMsg?: string })?.errMsg || err))) return
      Taro.showToast({
        title: err instanceof Error ? err.message : '上传失败',
        icon: 'none'
      })
    } finally {
      busy.current = false
      setUploading(false)
    }
  }

  const save = async () => {
    if (!name.trim()) {
      Taro.showToast({ title: '请填写厨房名', icon: 'none' })
      return
    }
    if (busy.current || failed || loading) return
    busy.current = true
    setSaving(true)
    try {
      await saveMyKitchen({
        name: name.trim(),
        intro: intro.trim(),
        coverImage: coverImage || undefined
      })
      Taro.showToast({ title: '已保存', icon: 'success' })
      if (!invite)
        void fetchInvite()
          .then(setInvite)
          .catch(() => setInvite(null))
    } catch {
      // 请求层已提示失败，保留输入供重试。
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  if (loading) return <Loading />
  if (failed) return <EmptyState title="厨房资料加载失败" actionText="重试" onAction={() => void load()} />

  return (
    <View className="chef-page">
      <View className="chef-page__svc-switch">
        <ServiceSwitcher compact activeKey="chef" />
      </View>
      <View className="chef-page__hero">
        <Text className="chef-page__title">厨房名片</Text>
        <Text className="chef-page__sub">轻点封面，换一张厨房照片</Text>
      </View>
      <View className="chef-page__cover" onClick={() => !uploading && void pickCover()}>
        {coverPreview ? <Image className="chef-page__cover-img" src={coverPreview} mode="aspectFill" /> : null}
        <Text className="chef-page__edit-cover">{uploading ? '上传中…' : '更换封面'}</Text>
        <View className="chef-page__big-avatar">
          {coverPreview ? (
            <Image className="chef-page__avatar-img" src={coverPreview} mode="aspectFill" />
          ) : (
            <Text>厨</Text>
          )}
        </View>
      </View>

      <View className="chef-page__card">
        <View className="chef-page__field">
          <Text className="chef-page__label">厨房名称</Text>
          <Input
            className="chef-page__input"
            value={name}
            maxlength={128}
            disabled={saving}
            placeholder="例如：老王的灶"
            onInput={(e) => setName(e.detail.value)}
          />
        </View>
        <View className="chef-page__field">
          <Text className="chef-page__label">简介</Text>
          <Textarea
            className="chef-page__textarea"
            value={intro}
            disabled={saving}
            placeholder="风格、擅长菜系、取餐说明等"
            maxlength={1000}
            onInput={(e) => setIntro(e.detail.value)}
          />
        </View>
        <Button
          className="ck-btn-primary chef-page__btn"
          disabled={saving || uploading}
          loading={saving}
          onClick={() => void save()}
        >
          保存资料
        </Button>
      </View>

      {invite?.code ? (
        <View className="chef-page__invite-mini">
          <View style={{ flex: 1 }}>
            <Text className="chef-page__invite-code">{invite.code}</Text>
            <Text className="chef-page__oc-time" style={{ display: 'block', marginTop: '6px' }}>
              邀请码 · 可复制分享给食客
            </Text>
          </View>
          <Button
            className="chef-page__btn-xs chef-page__btn-xs--solid"
            size="mini"
            onClick={() => void Taro.setClipboardData({ data: invite.code })}
          >
            复制
          </Button>
        </View>
      ) : null}
    </View>
  )
}
