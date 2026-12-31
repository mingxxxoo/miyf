import { del, get, post, put, uploadImage } from '@/api/request'

export interface CommunityComment {
  id: string
  nickname?: string
  avatarUrl?: string
  content: string
  mine: boolean
  timestamp: number
}

export interface CommunityPost extends CommunityComment {
  images: string[]
  dishName?: string
  liked: boolean
  likeCount: number
  commentCount: number
}

const base = '/api/community'
export const fetchPosts = (before?: string, mine = false) => get<CommunityPost[]>(base, { before, mine })
export const uploadPostImage = (path: string) => uploadImage<string>(base + '/images', path)
export const publishPost = (content: string, imageIds: string[], dishId?: string) =>
  post<void>(base, { content, imageIds, dishId })
export const deletePost = (id: string) => del<void>(base + '/' + id)
export const setLiked = (id: string, liked: boolean) => put<void>(base + '/' + id + '/like?liked=' + liked)
export const fetchComments = (id: string, before?: string) =>
  get<CommunityComment[]>(base + '/' + id + '/comments', { before })
export const sendComment = (id: string, content: string) => post<void>(base + '/' + id + '/comments', { content })
export const deleteComment = (id: string) => del<void>(base + '/comments/' + id)
