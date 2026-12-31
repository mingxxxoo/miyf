import { View } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { useRef, useState } from 'react'
import EmptyState from '@/components/EmptyState'
import { useUserStore } from '@/stores/userStore'
import { Comments } from './Community'

export default function CommentDetailPage() {
  const { id } = useRouter().params
  const { isLoggedIn, requireLogin } = useUserStore()
  const writing = useRef(false)
  const [draft, setDraft] = useState('')

  if (!id || !/^[1-9]\d*$/.test(id)) return <EmptyState title="动态不存在" />
  if (!isLoggedIn) return <EmptyState title="登录后查看评论" actionText="去登录" onAction={() => void requireLogin()} />

  return (
    <View className="circle">
      <View className="circle__title">全部评论</View>
      <Comments
        id={id}
        writing={writing}
        draft={draft}
        setDraft={setDraft}
        change={(counts) => Taro.eventCenter.trigger('community:comments:' + id, counts.commentCount)}
      />
    </View>
  )
}
