import { Image, Input, Text, View } from '@tarojs/components'
import Taro, { useDidShow, usePullDownRefresh, useReachBottom } from '@tarojs/taro'
import { useEffect, useRef, useState } from 'react'
import { useStableCallback } from '@/hooks/useStableCallback'
import {
  CommunityCounts,
  CommunityReplyThread,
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

function Replies({
  id,
  parent,
  writing,
  change
}: {
  id: string
  parent: CommunityReplyThread
  writing: { current: boolean }
  change: (counts: CommunityCounts) => void
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  return (
    <View>
      <Text className="circle__toggle" onClick={() => !writing.current && setOpen(!open)}>
        {open ? '收起回复' : parent.replyCount ? '查看回复 · ' + parent.replyCount : '回复'}
      </Text>
      {open && <Comments id={id} parent={parent} writing={writing} draft={draft} setDraft={setDraft} change={change} />}
    </View>
  )
}

export function Comments({
  id,
  parent,
  preview = false,
  writing,
  change,
  draft,
  setDraft
}: {
  id: string
  parent?: CommunityReplyThread
  preview?: boolean
  writing: { current: boolean }
  change: (counts: CommunityCounts) => void
  draft: string
  setDraft: (value: string) => void
}) {
  const [list, setList] = useState<CommunityReplyThread[]>([])
  const [busy, setBusy] = useState(false)
  const [state, setState] = useState<'loading' | 'more' | 'done' | 'failed'>('loading')
  const cursor = useRef<string>()
  const loading = useRef(false)

  const load = useStableCallback(async (before?: string) => {
    if (loading.current) return
    loading.current = true
    cursor.current = before
    setState('loading')
    try {
      const rows = await fetchComments(id, before, parent?.id)
      // 动态总数包含回复，预览是否有更多只能按主评论判断。
      if (preview) {
        setList(rows.slice(0, 15))
        setState(rows.length > 15 ? 'more' : 'done')
        return
      }
      setList((prev) => (before ? prev.concat(rows) : rows))
      const last = rows[rows.length - 1]
      cursor.current = last?.id
      setState(last?.hasMore ? 'more' : 'done')
    } catch {
      setState('failed')
    } finally {
      loading.current = false
    }
  })
  useEffect(() => {
    void load()
  }, [id, parent?.id, load])

  const submit = async () => {
    if (writing.current || loading.current || !draft.trim() || state === 'loading') return
    writing.current = true
    setBusy(true)
    try {
      const counts = await sendComment(id, draft.trim(), parent?.id)
      setDraft('')
      change(counts)
      await load()
    } catch {
      // 请求层提示失败，保留草稿。
    } finally {
      writing.current = false
      setBusy(false)
    }
  }

  const remove = async (comment: CommunityReplyThread) => {
    if (writing.current || loading.current || state === 'loading') return
    writing.current = true
    setBusy(true)
    try {
      const result = await Taro.showModal({
        title: parent ? '删除这条回复？' : '删除这条评论？',
        content: parent ? '' : '这条评论下的所有回复也会一并删除。',
        confirmText: '删除'
      })
      if (!result.confirm) return
      const counts = await deleteComment(comment.id)
      setList((prev) => prev.filter((item) => item.id !== comment.id))
      change(counts)
      if (preview && state === 'more') await load()
      else if (list.length === 1 && state === 'more') await load(cursor.current)
    } catch {
      // 请求层已提示。
    } finally {
      writing.current = false
      setBusy(false)
    }
  }

  return (
    <View className={parent ? 'circle__thread' : 'circle__comments'}>
      <View className="circle__row">
        <Input
          className="circle__input"
          placeholder={parent ? '回复 ' + (parent.nickname || '厨房好友') + '…' : '聊两句…'}
          maxlength={300}
          value={draft}
          disabled={busy}
          confirmType="send"
          onInput={(e) => setDraft(e.detail.value)}
          onConfirm={submit}
        />
        <Text className={busy || !draft.trim() || state === 'loading' ? 'is-muted' : 'is-hot'} onClick={submit}>
          {parent ? '回复' : '发送'}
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
            <Text className="circle__delete" onClick={() => void remove(item)}>
              删除
            </Text>
          )}
          {!parent && (
            <Replies
              id={id}
              parent={item}
              writing={writing}
              change={(counts) => {
                setList((prev) =>
                  prev.map((row) => (row.id === item.id ? { ...row, replyCount: counts.replyCount } : row))
                )
                change(counts)
              }}
            />
          )}
        </View>
      ))}
      {preview && state === 'more' && (
        <View
          className="circle__foot is-hot"
          onClick={() => !writing.current && Taro.navigateTo({ url: '/pages/community/detail?id=' + id })}
        >
          查看更多评论 ›
        </View>
      )}
      {state !== 'done' && !(preview && state === 'more') && (
        <View
          className="circle__foot"
          onClick={() => !writing.current && state !== 'loading' && void load(cursor.current)}
        >
          {state === 'loading' && '加载中…'}
          {state === 'failed' && '加载失败，点击重试'}
          {state === 'more' && (parent ? '查看更多回复' : '查看更多评论')}
        </View>
      )}
    </View>
  )
}

function PostCard({ item, remove }: { item: CommunityPost; remove: () => void }) {
  // 同一动态的评论和回复共享写入锁，避免较早的响应覆盖最新计数。
  const writing = useRef(false)
  const [open, setOpen] = useState(item.commentCount > 0)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [liked, setLike] = useState(item.liked)
  const [celebrate, setCelebrate] = useState(false)
  const [recipeOpen, setRecipeOpen] = useState(false)
  const [count, setCount] = useState(item.commentCount)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const event = 'community:comments:' + item.id
    const update = (total: number) => {
      setCount(total)
      setRevision((value) => value + 1)
    }
    Taro.eventCenter.on(event, update)
    return () => {
      Taro.eventCenter.off(event, update)
    }
  }, [item.id])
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
        setCelebrate(!liked)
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
      {!!item.dishName && (
        <View className="circle__dish">
          <View className="circle__row" onClick={() => item.recipeSnapshot && setRecipeOpen(!recipeOpen)}>
            <Text className="circle__author">分享菜品 · {item.dishName}</Text>
            {!!item.recipeSnapshot && <Text>{recipeOpen ? '收起做法 ↑' : '查看做法 ↓'}</Text>}
          </View>
          {recipeOpen && (
            <Text className="circle__body circle__recipe" selectable>
              {item.recipeSnapshot}
            </Text>
          )}
        </View>
      )}
      <View className="circle__actions">
        <View className={'circle__pill' + (liked ? ' is-liked' : '')} onClick={() => void act(false)}>
          <Text className={celebrate ? 'circle__pop' : ''}>{liked ? '♥' : '♡'}</Text>
          <Text>
            {liked ? '已赞 ' : '赞 '}
            {Number(item.likeCount) + Number(liked) - Number(item.liked) || ''}
          </Text>
          {celebrate && (
            <Text className="circle__spark" onAnimationEnd={() => setCelebrate(false)}>
              ✦ ♥ ✧
            </Text>
          )}
        </View>
        <View className={'circle__pill' + (open ? ' is-open' : '')} onClick={() => !writing.current && setOpen(!open)}>
          <Text className="circle__bubble">•••</Text>
          <Text>{open ? '收起评论' : '评论 ' + (count || '')}</Text>
        </View>
      </View>
      {open && (
        <Comments
          key={revision}
          preview
          id={item.id}
          writing={writing}
          draft={draft}
          setDraft={setDraft}
          change={(counts) => setCount(counts.commentCount)}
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
