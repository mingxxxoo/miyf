import http, { checkSession } from './http'

export type ExcelList<T> = {
  title: string
  headers: string[]
  filters?: Record<string, unknown>
} & ({ url: string; cells?: never } | { url?: never; cells: (record: T) => (string | number)[] })

/** 支持文件系统 API 的浏览器将响应流直接写入文件，其他浏览器使用原生下载链接。 */
export async function saveExcel(title: string, url: string, data?: unknown, columns?: string[]) {
  const name = title + '.xlsx'
  const picker = (
    window as Window & {
      showSaveFilePicker?: (options: { suggestedName: string }) => Promise<FileSystemFileHandle>
    }
  ).showSaveFilePicker
  const file = picker ? await picker.call(window, { suggestedName: name }) : undefined
  const result = await http.request<ReadableStream<Uint8Array>>({
    url,
    method: data === undefined ? 'GET' : 'POST',
    data,
    params: columns ? { columns: columns.join(',') } : undefined,
    adapter: 'fetch',
    responseType: 'stream',
    timeout: 0
  })
  if (!String(result.headers['content-type']).includes('spreadsheetml.sheet')) {
    const body = await new Response(result.data).json().catch(() => null)
    checkSession(result.config.headers.Authorization, body?.code === 40100)
    throw new Error(body?.message || '下载失败，请刷新后重试')
  }
  if (file) {
    await result.data.pipeTo(await file.createWritable())
    return
  }
  const href = URL.createObjectURL(await new Response(result.data).blob())
  const link = document.createElement('a')
  link.href = href
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(href), 60000)
}
