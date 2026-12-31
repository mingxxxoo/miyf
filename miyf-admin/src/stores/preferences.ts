import { create } from 'zustand'

export const defaults = {
  color: '#008566',
  mode: 'light' as 'light' | 'dark' | 'auto',
  font: 14,
  density: 'small' as 'small' | 'middle' | 'large'
}
type Settings = typeof defaults
type State = {
  key: string
  settings: Settings
  load: (id?: string) => void
  update: (patch: Partial<Settings>) => void
}

export const usePreferences = create<State>((set, get) => ({
  key: '',
  settings: defaults,
  load(id) {
    const key = 'miyf:appearance:' + (id ? 'user:' + id : 'guest')
    if (key === get().key) return
    let settings = { ...defaults }
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null')
      if (
        saved &&
        /^#[\da-f]{6}$/i.test(saved.color) &&
        [12, 14, 16].includes(saved.font) &&
        ['small', 'middle', 'large'].includes(saved.density) &&
        ['light', 'dark', 'auto'].includes(saved.mode)
      ) {
        const { color, font, density, mode } = saved
        settings = { color, font, density, mode }
      }
    } catch {
      /* 浏览器禁止存储时仍可使用默认主题。 */
    }
    set({ key, settings })
  },
  update(patch) {
    const { key, settings: previous } = get()
    const settings = { ...previous, ...patch }
    set({ settings })
    try {
      localStorage.setItem(key, JSON.stringify(settings))
    } catch {
      /* 仅本次会话生效。 */
    }
  }
}))
