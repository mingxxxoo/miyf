import { del, get, post, put, uploadImage } from '@/api/request'

export interface CommunityComment {
  id: string
  nickname?: string
  avatarUrl?: string
  content: string
  mine: boolean
  timestamp: number
}

export interface CommunityReplyThread extends CommunityComment {
  parentId?: string
  replyCount: number
  hasMore?: boolean
}

export interface CommunityCounts {
  commentCount: number
  replyCount: number
}

export interface CommunityPost extends CommunityComment {
  images: string[]
  dishName?: string
  recipeSnapshot?: string
  liked: boolean
  likeCount: number
  commentCount: number
}

const base = '/api/community'
export const fetchPosts = (before?: string, mine = false) => get<CommunityPost[]>(base, { before, mine })
export const uploadPostImage = (path: string) => uploadImage<string>(base + '/images', path)
export const publishPost = (content: string, imageIds: string[], dishId?: string, shareRecipe = false) =>
  post<void>(base, { content, imageIds, dishId, shareRecipe })
export const deletePost = (id: string) => del<void>(base + '/' + id)
export const setLiked = (id: string, liked: boolean) => put<void>(base + '/' + id + '/like?liked=' + liked)
export const fetchComments = (id: string, before?: string, parentId?: string) =>
  get<CommunityReplyThread[]>(base + '/' + id + '/comments', { before, parentId })
export const sendComment = (id: string, content: string, parentId?: string) =>
  post<CommunityCounts>(base + '/' + id + '/comments' + (parentId ? '?parentId=' + encodeURIComponent(parentId) : ''), {
    content
  })
export const deleteComment = (id: string) => del<CommunityCounts>(base + '/comments/' + id)
