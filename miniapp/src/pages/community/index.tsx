import { Image, Input, Text, View } from '@tarojs/components'
import Taro, { useDidShow, usePullDownRefresh, useReachBottom } from '@tarojs/taro'
import { useEffect, useRef, useState } from 'react'
import { useStableCallback } from '@/hooks/useStableCallback'
import {
  CommunityComment,
  CommunityPost,
  deleteComment,
  deletePost,
  fetchComments,
  fetchPosts,
  sendComment,
  setLiked
} from '@/api/community'
import EmptyState from '@/components/EmptyState'
import Loading from '@/components/Loading'
import { useUserStore } from '@/stores/userStore'
import { toAbsoluteResourceUrl } from '@/utils/resourceUrl'
import './index.scss'

function timeLabel(value: number) {
  const date = new Date(Number(value))
  const pad = (n: number) => String(n).padStart(2, '0')
  const day =
    date.toDateString() === new Date().toDateString()
      ? '今天'
      : date.getFullYear() + '/' + (date.getMonth() + 1) + '/' + date.getDate()
  return day + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
}

function Comments({
  id,
  change,
  draft,
  setDraft
}: {
  id: string
  change: (delta: number) => void
  draft: string
  setDraft: (value: string) => void
}) {
  const [list, setList] = useState<CommunityComment[]>([])
  const [busy, setBusy] = useState(false)
  const [state, setState] = useState<'loading' | 'more' | 'done' | 'failed'>('loading')
  const cursor = useRef<string>()

  const load = useStableCallback(async (before?: string) => {
    cursor.current = before
    setState('loading')
    try {
      const rows = await fetchComments(id, before)
      setList((prev) => (before ? prev.concat(rows) : rows))
      cursor.current = rows[rows.length - 1]?.id
      setState(rows.length === 20 ? 'more' : 'done')
    } catch {
      setState('failed')
    }
  })
  useEffect(() => {
    void load()
  }, [id, load])

  const submit = async () => {
    if (busy || !draft.trim() || state === 'loading') return
    setBusy(true)
    try {
      await sendComment(id, draft.trim())
      setDraft('')
      change(1)
      await load()
    } catch {
      // 请求层提示失败，保留草稿。
    } finally {
      setBusy(false)
    }
  }

  const remove = async (commentId: string) => {
    if (busy || state === 'loading') return
    if (!(await Taro.showModal({ title: '删除这条评论？', confirmText: '删除' })).confirm) return
    setBusy(true)
    try {
      await deleteComment(commentId)
      setList((prev) => prev.filter((item) => item.id !== commentId))
      change(-1)
    } catch {
      // 请求层已提示。
    } finally {
      setBusy(false)
    }
  }

  return (
    <View className="circle__comments">
      <View className="circle__row">
        <Input
          className="circle__input"
          placeholder="聊两句…"
          maxlength={300}
          value={draft}
          disabled={busy}
          confirmType="send"
          onInput={(e) => setDraft(e.detail.value)}
          onConfirm={submit}
        />
        <Text className={busy || !draft.trim() || state === 'loading' ? 'is-muted' : 'is-hot'} onClick={submit}>
          发送
        </Text>
      </View>
      {list.map((item) => (
        <View key={item.id} className="circle__reply">
          <View className="circle__row">
            <Text className="circle__name">{item.nickname || '厨房好友'}</Text>
            <Text className="circle__date">{timeLabel(item.timestamp)}</Text>
          </View>
          <Text>{item.content}</Text>
          {item.mine && (
            <Text className="circle__delete" onClick={() => void remove(item.id)}>
              删除
            </Text>
          )}
        </View>
      ))}
      {state !== 'done' && (
        <View className="circle__foot" onClick={() => !busy && state !== 'loading' && void load(cursor.current)}>
          {state === 'loading' ? '加载中…' : state === 'failed' ? '评论加载失败，点击重试' : '查看更多评论'}
        </View>
      )}
    </View>
  )
}

function PostCard({ item, remove }: { item: CommunityPost; remove: () => void }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [liked, setLike] = useState(item.liked)
  const [count, setCount] = useState(item.commentCount)
  const urls = (item.images || []).map((path) => toAbsoluteResourceUrl(path) || '')
  const avatar = toAbsoluteResourceUrl(item.avatarUrl)
  const name = item.nickname || '厨房好友'

  const act = async (deleting: boolean) => {
    if (busy) return
    setBusy(true)
    try {
      if (deleting) {
        const result = await Taro.showModal({
          title: '删除这条动态？',
          content: '点赞和评论也会一并删除。',
          confirmText: '删除'
        })
        if (!result.confirm) return
        await deletePost(item.id)
        remove()
      } else {
        await setLiked(item.id, !liked)
        setLike(!liked)
      }
    } catch {
      // 仅在请求成功后更新界面。
    } finally {
      setBusy(false)
    }
  }

  return (
    <View className="circle__card">
      <View className="circle__row">
        {avatar ? (
          <Image className="circle__avatar" src={avatar} mode="aspectFill" />
        ) : (
          <View className="circle__avatar">{Array.from(name)[0]}</View>
        )}
        <View className="circle__author">
          <Text className="circle__name">{name}</Text>
          <Text className="circle__date">{timeLabel(item.timestamp)}</Text>
        </View>
        {item.mine && (
          <Text className="circle__delete" onClick={() => void act(true)}>
            删除
          </Text>
        )}
      </View>
      {!!item.content && (
        <Text className="circle__body" selectable>
          {item.content}
        </Text>
      )}
      {urls.length > 0 && (
        <View className={'circle__grid size-' + urls.length}>
          {urls.map((url) => (
            <Image
              key={url}
              className="circle__photo"
              mode="aspectFill"
              lazyLoad
              src={url}
              onClick={() => void Taro.previewImage({ current: url, urls })}
            />
          ))}
        </View>
      )}
      {!!item.dishName && <View className="circle__dish">分享菜品 · {item.dishName}</View>}
      <View className="circle__actions">
        <Text className={liked ? 'is-hot' : ''} onClick={() => void act(false)}>
          {liked ? '♥ 已赞 ' : '♡ 赞 '}
          {Number(item.likeCount) + Number(liked) - Number(item.liked) || ''}
        </Text>
        <Text onClick={() => setOpen(!open)}>{open ? '收起评论' : '评论 ' + (count || '')}</Text>
      </View>
      {open && (
        <Comments
          id={item.id}
          draft={draft}
          setDraft={setDraft}
          change={(delta) => setCount((n) => Math.max(0, n + delta))}
        />
      )}
    </View>
  )
}

export default function CommunityPage() {
  const { isLoggedIn, requireLogin, user } = useUserStore()
  const [posts, setPosts] = useState<CommunityPost[]>([])
  const [mine, setMine] = useState(false)
  const [state, setState] = useState<'loading' | 'more' | 'done' | 'failed'>('loading')
  const [version, setVersion] = useState(0)
  const cursor = useRef<string>()
  const request = useRef(0)

  const load = useStableCallback(async (reset = false) => {
    if (!isLoggedIn || (!reset && (state === 'loading' || state === 'done'))) return
    const seq = ++request.current
    const before = reset ? undefined : cursor.current
    setState('loading')
    try {
      const rows = await fetchPosts(before, mine)
      if (seq !== request.current) return
      if (!before) setVersion((v) => v + 1)
      setPosts((prev) => (before ? prev.concat(rows) : rows))
      cursor.current = rows[rows.length - 1]?.id
      setState(rows.length === 10 ? 'more' : 'done')
    } catch {
      if (seq !== request.current) return
      cursor.current = before
      setState('failed')
    }
  })

  const refresh = useRef(false)
  useDidShow(() => {
    if (refresh.current && isLoggedIn) {
      refresh.current = false
      void Taro.pageScrollTo({ scrollTop: 0, duration: 0 })
      void load(true)
    }
  })
  useEffect(() => {
    const published = () => {
      refresh.current = true
    }
    Taro.eventCenter.on('community:published', published)
    return () => {
      Taro.eventCenter.off('community:published', published)
    }
  }, [])
  useEffect(() => {
    request.current++
    setPosts([])
    cursor.current = undefined
    if (isLoggedIn) {
      void load(true)
    }
  }, [isLoggedIn, user?.id, mine, load])
  usePullDownRefresh(async () => {
    try {
      await load(true)
    } finally {
      Taro.stopPullDownRefresh()
    }
  })
  useReachBottom(() => {
    if (state === 'more') void load()
  })
  const create = () => Taro.navigateTo({ url: '/pages/community/create' })

  if (!isLoggedIn)
    return <EmptyState title="登录后查看大家的分享" actionText="去登录" onAction={() => void requireLogin()} />
  return (
    <View className="circle">
      <View className="circle__hero">
        <View>
          <Text className="circle__title">饭桌内外</Text>
          <Text>晒一道菜，聊聊今天</Text>
        </View>
        <View className="circle__button" onClick={create}>
          ＋ 发动态
        </View>
      </View>
      <View className="circle__tabs">
        <Text className={!mine ? 'is-active' : ''} onClick={() => setMine(false)}>
          最新动态
        </Text>
        <Text className={mine ? 'is-active' : ''} onClick={() => setMine(true)}>
          我的动态
        </Text>
      </View>
      {posts.map((item) => (
        <PostCard
          key={version + '-' + item.id}
          item={item}
          remove={() => setPosts((prev) => prev.filter((p) => p.id !== item.id))}
        />
      ))}
      {!posts.length && state === 'loading' ? (
        <Loading text="正在读取动态…" />
      ) : !posts.length && state === 'done' ? (
        <EmptyState
          title={mine ? '你还没有发布动态' : '还没有动态'}
          description="分享第一份厨房日常吧。"
          actionText="发动态"
          onAction={create}
        />
      ) : (
        <View className="circle__foot" onClick={() => void load()}>
          {state === 'failed'
            ? '加载失败，点击重试'
            : state === 'more'
              ? '查看更多动态'
              : state === 'loading'
                ? '正在加载…'
                : '已经到底啦'}
        </View>
      )}
    </View>
  )
}
