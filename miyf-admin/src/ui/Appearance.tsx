import { type ReactNode, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ConfigProvider, Radio, Space, theme, type ThemeConfig } from 'antd'
import { CheckOutlined, DesktopOutlined, MoonOutlined, SunOutlined } from '@ant-design/icons'
import zhCN from 'antd/locale/zh_CN'
import dayjs from 'dayjs'
import 'dayjs/locale/zh-cn'
import { useAuthStore } from '@/stores/authStore'
import { defaults, usePreferences } from '@/stores/preferences'

const system = window.matchMedia('(prefers-color-scheme: dark)')
const load = () => usePreferences.getState().load(useAuthStore.getState().user?.id)
load()
useAuthStore.subscribe(load)

export default function Appearance({ children }: { children: ReactNode }) {
  const { mode, color, font } = usePreferences((s) => s.settings)
  const [night, setNight] = useState(system.matches)
  useLayoutEffect(() => {
    const sync = () => setNight(system.matches)
    system.addEventListener('change', sync)
    return () => system.removeEventListener('change', sync)
  }, [])
  const dark = mode === 'auto' ? night : mode === 'dark'
  const config = useMemo<ThemeConfig>(
    () => ({
      algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
      token: {
        colorPrimary: color,
        fontSize: font,
        borderRadius: 8,
        borderRadiusLG: 15,
        controlHeight: 36,
        colorBgLayout: dark ? '#101a1b' : '#f5f7f8',
        colorBgContainer: dark ? '#192728' : '#fff',
        colorText: dark ? '#e5f0ef' : '#172e32',
        colorTextSecondary: dark ? '#a2b9b9' : '#637579',
        colorBorderSecondary: dark ? '#324445' : '#e3eae9',
        colorBorder: dark ? '#435756' : '#d9e3e2'
      },
      components: {
        Card: { bodyPadding: 22, headerHeight: 54 },
        Layout: { headerHeight: 66 },
        Menu: { itemHeight: 43, itemBorderRadius: 9, itemMarginInline: 0, itemMarginBlock: 2, iconSize: 18 },
        Table: {
          headerBg: dark ? '#203031' : '#f7f9fa',
          headerSplitColor: 'transparent',
          cellPaddingBlockMD: 14,
          cellPaddingInlineMD: 16,
          rowHoverBg: dark ? '#243736' : '#f5f9f8'
        },
        Button: { primaryShadow: 'none', defaultShadow: 'none' }
      }
    }),
    [dark, color, font]
  )
  useLayoutEffect(() => {
    const root = document.documentElement
    root.style.colorScheme = dark ? 'dark' : 'light'
    root.dataset.mode = dark ? 'dark' : 'light'
    dayjs.locale('zh-cn')
    const token = theme.getDesignToken(config)
    const vars = {
      primary: token.colorPrimary,
      secondary: token.colorSuccess,
      bg: token.colorBgLayout,
      surface: token.colorBgContainer,
      text: token.colorText,
      muted: token.colorTextSecondary,
      border: token.colorBorderSecondary,
      hover: token.colorPrimaryBg,
      shadow: token.boxShadowTertiary,
      font: font + 'px',
      title: font + 11 + 'px',
      small: font - 2 + 'px'
    }
    for (const [name, value] of Object.entries(vars)) root.style.setProperty('--ck-' + name, value)
    ConfigProvider.config({
      holderRender: (node) => (
        <ConfigProvider theme={config} locale={zhCN}>
          {node}
        </ConfigProvider>
      )
    })
  }, [config, dark, font])
  return (
    <ConfigProvider theme={config} locale={zhCN} button={{ autoInsertSpace: false }}>
      {children}
    </ConfigProvider>
  )
}

const themeColors = {
  翡翠绿: '#008566',
  湖水青: '#087f91',
  晴空蓝: '#2467da',
  靛蓝: '#5454cb',
  紫罗兰: '#8444c6',
  玫瑰红: '#c83167',
  琥珀橙: '#c35913'
}
const modes = [
  ['light', '浅色', SunOutlined],
  ['dark', '深色', MoonOutlined],
  ['auto', '系统', DesktopOutlined]
] as const

export function AppearanceTools() {
  const { settings, update } = usePreferences()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<string>()
  const panelId = useId()
  const wrapper = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (event: Event) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      trigger.current?.focus()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  return (
    <Space size={4}>
      <div ref={wrapper} className="theme-wrap">
        <button
          ref={trigger}
          type="button"
          className="theme-toggle"
          title="主题设置"
          aria-label="主题设置"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => {
            setDraft(undefined)
            setOpen(!open)
          }}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 3a9 9 0 1 0 0 18c2 0 2.5-1.5 1.5-3s0-3 2-3H18c5 0 4-12-6-12ZM7 12h.1M9 8h.1M14 7h.1M17 10h.1" />
          </svg>
        </button>
        {open && (
          <section id={panelId} aria-label="主题设置" className="theme-panel">
            <div className="theme-heading">
              <strong>主题设置</strong>
              <button type="button" onClick={() => update(defaults)}>
                恢复默认
              </button>
            </div>
            <div className="theme-modes">
              {modes.map(([mode, label, Icon]) => (
                <button
                  type="button"
                  key={mode}
                  title={mode === 'auto' ? '跟随系统' : label}
                  aria-pressed={settings.mode === mode}
                  onClick={() => update({ mode })}
                >
                  <Icon />
                  {label}
                </button>
              ))}
            </div>
            <strong>主题色</strong>
            <div className="theme-swatches">
              {Object.entries(themeColors).map(([name, color]) => (
                <button
                  type="button"
                  key={color}
                  title={name}
                  aria-label={name}
                  aria-pressed={settings.color.toLowerCase() === color}
                  style={{
                    background: color,
                    outlineColor: color
                  }}
                  onClick={() => update({ color })}
                >
                  {settings.color.toLowerCase() === color && <CheckOutlined />}
                </button>
              ))}
            </div>
            <div className="theme-custom">
              <label>
                <input type="color" value={settings.color} onChange={(e) => update({ color: e.target.value })} />
                自定义颜色
              </label>
              <input
                type="text"
                aria-label="十六进制颜色"
                maxLength={7}
                required
                pattern="#?[a-fA-F0-9]{6}"
                value={draft ?? settings.color.toUpperCase()}
                onBlur={() => setDraft(undefined)}
                onChange={(e) => {
                  const value = e.target.value
                  setDraft(value)
                  if (/^#?[a-f\d]{6}$/i.test(value)) update({ color: '#' + value.replace('#', '').toLowerCase() })
                }}
              />
            </div>
            <details className="theme-more">
              <summary>字体与密度</summary>
              <Space direction="vertical" size={10}>
                <Radio.Group
                  value={settings.font}
                  onChange={(e) => update({ font: e.target.value })}
                  aria-label="字体"
                  options={[12, 14, 16].map((value, i) => ({
                    value,
                    label: ['小号', '标准', '大号'][i]
                  }))}
                />
                <Radio.Group
                  value={settings.density}
                  onChange={(e) => update({ density: e.target.value })}
                  aria-label="密度"
                  options={['small', 'middle', 'large'].map((value, i) => ({
                    value,
                    label: ['紧凑', '标准', '宽松'][i]
                  }))}
                />
              </Space>
            </details>
          </section>
        )}
      </div>
    </Space>
  )
}
