import {useCallback, useEffect, useRef, useState} from 'react'
import {useNavigate} from 'react-router-dom'
import {Alert, Button, Form, Input} from '@/ui/controls'
import {AppearanceTools} from '@/ui/Appearance'
import {
    ArrowRightOutlined,
    LockOutlined,
    ReloadOutlined,
    SafetyCertificateOutlined,
    UserOutlined
} from '@ant-design/icons'
import {authApi, type LoginRisk} from '@/api'
import {ApiError} from '@/api/http'
import {useAuthStore} from '@/stores/authStore'
import {usePermissionStore} from '@/stores/permissionStore'
import breakfast from './breakfast.svg'

function applyRisk(risk?: LoginRisk | null) {
  if (!risk) {
      return {captchaRequired: false, locked: false, lockRemainSeconds: 0}
  }
  return {
    captchaRequired: !!risk.captchaRequired,
    locked: !!risk.locked,
      lockRemainSeconds: Number(risk.lockRemainSeconds || 0)
  }
}

export default function LoginPage() {
    const [loading, setLoading] = useState(false)
    const [formError, setFormError] = useState<string | null>(null)
    const [captchaRequired, setCaptchaRequired] = useState(false)
    const [locked, setLocked] = useState(false)
    const [lockRemain, setLockRemain] = useState(0)
    const [captchaId, setCaptchaId] = useState('')
    const [captchaImg, setCaptchaImg] = useState('')
    const [captchaLoading, setCaptchaLoading] = useState(false)
    const navigate = useNavigate()
    const login = useAuthStore((s) => s.login)
    const setPermissions = usePermissionStore((s) => s.setPermissions)
    const [form] = Form.useForm()
    const timerRef = useRef<number | null>(null)

  const clearTimer = () => {
    if (timerRef.current != null) {
        window.clearInterval(timerRef.current)
        timerRef.current = null
    }
  }

  const startLockCountdown = useCallback((seconds: number) => {
      clearTimer()
      setLockRemain(seconds)
      if (seconds <= 0) return
    timerRef.current = window.setInterval(() => {
      setLockRemain((prev) => {
        if (prev <= 1) {
            clearTimer()
            setLocked(false)
            return 0
        }
          return prev - 1
      })
    }, 1000)
  }, [])

    useEffect(() => () => clearTimer(), [])

  const refreshCaptcha = async () => {
      setCaptchaLoading(true)
    try {
        const cap = await authApi.captcha()
        setCaptchaId(cap.captchaId)
        setCaptchaImg(cap.imageBase64)
        form.setFieldValue('captchaCode', undefined)
    } catch (err) {
        setFormError(err instanceof Error ? err.message : '验证码加载失败')
    } finally {
        setCaptchaLoading(false)
    }
  }

  const syncRiskFromUsername = async (username?: string) => {
      const name = (username ?? form.getFieldValue('username') ?? '').trim()
      if (!name) return
    try {
        const risk = await authApi.loginStatus(name)
        const state = applyRisk(risk)
        setCaptchaRequired(state.captchaRequired)
        setLocked(state.locked)
      if (state.locked) {
          startLockCountdown(state.lockRemainSeconds)
      }
      if (state.captchaRequired && !captchaImg) {
          await refreshCaptcha()
      }
    } catch {
      // 状态查询失败不阻断登录
    }
  }

  const handleRiskPayload = async (data: unknown) => {
      const risk = data as LoginRisk | undefined
      const state = applyRisk(risk)
      setCaptchaRequired(state.captchaRequired)
      setLocked(state.locked)
    if (state.locked) {
        startLockCountdown(state.lockRemainSeconds)
    }
    if (state.captchaRequired) {
        await refreshCaptcha()
    }
  }

    const onFinish = async (values: { username: string; password: string; captchaCode?: string }) => {
        setLoading(true)
        setFormError(null)
    try {
      const result = await authApi.login(values.username, values.password, {
        captchaId: captchaRequired ? captchaId : undefined,
          captchaCode: captchaRequired ? values.captchaCode : undefined
      })
        login(result.token, result.user, result.permissions)
        setPermissions(result.permissions || [])
        navigate('/dashboard')
    } catch (err) {
        const apiErr = err instanceof ApiError ? err : null
        const message = apiErr?.message || (err instanceof Error ? err.message : '登录失败，请检查账号密码')
        setFormError(message)
      if (apiErr?.data) {
          await handleRiskPayload(apiErr.data)
      } else if (apiErr?.code === 41011 || apiErr?.code === 41012) {
          setCaptchaRequired(true)
          await refreshCaptcha()
      } else {
          await syncRiskFromUsername(values.username)
      }
    } finally {
        setLoading(false)
    }
    }

    const lockHint = locked && lockRemain > 0 ? `账号已临时锁定，请 ${lockRemain} 秒后再试` : null

  return (
      <main className="login-page">
          <aside className="login-poster" aria-hidden="true">
              <div className="login-motto">
                  好好吃饭，
                  <br/>
                  好好生活。
              </div>
              <img src={breakfast} alt=""/>
          </aside>
          <section className="login-panel" aria-labelledby="login-heading">
              <header className="login-top">
                  <div className="admin-logo">
            <span className="admin-logo-icon">
              <svg
                  width="25"
                  height="25"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
              >
                <path d="M2 12h20a10 10 0 0 1-20 0ZM8 8q-2-2 0-4M13 8q-2-3 0-6M18 8q-2-2 0-4"/>
              </svg>
            </span>
                      miyf
                  </div>
                  <AppearanceTools/>
              </header>
              <div className="login-card">
                  <div className="login-brand">
                      <h1 id="login-heading">欢迎回来</h1>
                      <p>使用管理员账号登录 miyf 管理后台</p>
                  </div>

                  {(formError || lockHint) && (
                      <Alert
                          className="login-alert"
                          type={locked ? 'warning' : 'error'}
                          showIcon
                          closable={!locked}
                          onClose={() => setFormError(null)}
                          message={lockHint || formError}
                          style={{marginBottom: 16}}
                      />
                  )}

                  <Form
                      form={form}
                      layout="vertical"
                      requiredMark={false}
                      onFinish={onFinish}
                      size="large"
                      initialValues={{username: 'admin'}}
                      disabled={locked}
                  >
                      <Form.Item label="用户名" name="username" rules={[{required: true, message: '请输入用户名'}]}>
                          <Input
                              prefix={<UserOutlined/>}
                              placeholder="请输入用户名"
                              autoComplete="username"
                              onBlur={() => void syncRiskFromUsername()}
                          />
                      </Form.Item>

                      <Form.Item label="密码" name="password" rules={[{required: true, message: '请输入密码'}]}>
                          <Input.Password prefix={<LockOutlined/>} placeholder="请输入密码"
                                          autoComplete="current-password"/>
                      </Form.Item>

                      {captchaRequired && (
                          <Form.Item
                              label="验证码"
                              htmlFor="captchaCode"
                              extra="连续登录失败 6 次将临时锁定账号"
                              className="login-captcha-item"
                          >
                              <div className="login-captcha-row">
                                  <Form.Item name="captchaCode" noStyle
                                             rules={[{required: true, message: '请输入验证码'}]}>
                                      <Input
                                          prefix={<SafetyCertificateOutlined/>}
                                          placeholder="验证码"
                                          maxLength={6}
                                          autoComplete="off"
                                      />
                                  </Form.Item>
                                  <button
                                      type="button"
                                      className="login-captcha-trigger"
                                      disabled={captchaLoading || locked}
                                      onClick={() => void refreshCaptcha()}
                                      title="刷新验证码"
                                      aria-label="刷新验证码"
                                  >
                                      {captchaImg ? (
                                          <img src={`data:image/png;base64,${captchaImg}`} alt="验证码"
                                               className="login-captcha-img"/>
                                      ) : (
                                          <span
                                              className="login-captcha-placeholder">{captchaLoading ? '加载中' : '获取验证码'}</span>
                                      )}
                                      <ReloadOutlined
                                          className={`login-captcha-reload${captchaLoading ? ' is-spinning' : ''}`}/>
                                  </button>
                              </div>
                          </Form.Item>
                      )}

                      <Form.Item className="login-submit">
                          <Button
                              type="primary"
                              htmlType="submit"
                              block
                              loading={loading}
                              disabled={locked}
                              icon={!locked && !loading && <ArrowRightOutlined/>}
                              iconPosition="end"
                          >
                              {locked ? '已锁定' : '登录'}
                          </Button>
                      </Form.Item>
                  </Form>
              </div>

        <div className="login-legal">
          <a href="/privacy">隐私政策</a>
          <span>·</span>
          <a href="/terms">用户协议</a>
        </div>
          </section>
      </main>
  )
}
