import { common } from '@kit.AbilityKit'
import { http } from '@kit.NetworkKit'
import { Sample, Service } from '../Service'

interface Authorization {
  authorized: boolean
}

interface Link {
  authorizeUrl: string
}

interface Trend {
  pointCount: number
  min?: number
  max?: number
  avg?: number
}

interface SyncResult {
  status: string
  ingestedCount?: number
  errorMessage?: string
}

class Metric {
  code: string
  label: string
  unit: string

  constructor(code: string, label: string, unit: string) {
    this.code = code
    this.label = label
    this.unit = unit
  }
}

const metrics: Metric[] = [
  new Metric('WEIGHT', '体重', 'kg'), new Metric('STEPS', '步数', '步'),
  new Metric('HEART_RATE', '心率', 'bpm'), new Metric('SLEEP_MINUTES', '睡眠', '小时'),
  new Metric('BLOOD_PRESSURE_SYS', '收缩压', 'mmHg'), new Metric('BLOOD_PRESSURE_DIA', '舒张压', 'mmHg'),
  new Metric('BLOOD_GLUCOSE', '血糖', 'mmol/L'), new Metric('BODY_FAT', '体脂', '%'),
  new Metric('HEIGHT', '身高', 'cm'), new Metric('BMI', 'BMI', ''), new Metric('STRESS', '压力', '分')
]
const HUAWEI = '/health/providers/huawei'

@ComponentV2
export struct Health {
  @Param @Require api: Service
  @Event run: (task: () => Promise<void>) => void = () => {}
  @Local samples: Sample[] = []
  @Local metric: Metric = metrics[0]
  @Local value: string = ''
  @Local authorized: boolean = false
  @Local notice: string = ''
  @Local loaded: boolean = false
  @Local trend: Trend | null = null

  aboutToAppear(): void {
    this.run(() => this.refresh())
  }

  private async refresh(): Promise<void> {
    this.trend = null
    this.samples = await this.api.request<Sample[]>('/health/me/samples?limit=50') || []
    this.loaded = true
    const status = await this.api.request<Authorization>(HUAWEI + '/oauth/status')
    this.authorized = status.authorized
  }

  private measure(value?: number): string {
    if (value === undefined || value === null) return '—'
    return (this.metric.code === 'SLEEP_MINUTES' ? value / 60 : value).toFixed(1) + ' ' + this.metric.unit
  }

  private async save(): Promise<void> {
    const value = Number(this.value)
    if (!this.value.trim() || !Number.isFinite(value) || value < 0) throw new Error('请输入有效数值')
    const sleep = this.metric.code === 'SLEEP_MINUTES'
    const body: Record<string, string | number> = {
      metricCode: this.metric.code, valueNum: sleep ? Math.round(value * 60) : value,
      measuredTime: new Date().toISOString(),
      unit: sleep ? 'min' : (this.metric.code === 'STRESS' ? 'score' : this.metric.unit)
    }
    await this.api.request<Sample>('/health/me/samples', http.RequestMethod.POST, body)
    this.value = ''
    await this.refresh()
  }

  private async authorize(): Promise<void> {
    const link = await this.api.request<Link>(HUAWEI + '/authorize-url')
    if (!link.authorizeUrl.startsWith('https://oauth-login.cloud.huawei.com/oauth2/v3/authorize?')) {
      throw new Error('无法确认华为授权页面地址')
    }
    const context = this.getUIContext().getHostContext() as common.UIAbilityContext
    await context.startAbility({ action: 'ohos.want.action.viewData', uri: link.authorizeUrl })
    this.notice = '完成授权后，请返回并点击刷新。'
  }

  private async sync(): Promise<void> {
    const body: Record<string, string> = {}
    const result = await this.api.request<SyncResult>(HUAWEI + '/sync', http.RequestMethod.POST, body)
    this.notice = result.errorMessage || ('同步状态 ' + result.status + ' · 新增 ' + (result.ingestedCount || 0) + ' 条')
    await this.refresh()
  }

  private display(sample: Sample): string {
    const metric = metrics.find((item: Metric) => item.code === sample.metricCode)
    if (sample.metricCode === 'SLEEP_MINUTES') return '睡眠  ' + (sample.valueNum / 60).toFixed(1) + ' 小时'
    return (metric?.label || sample.metricCode) + '  ' + sample.valueNum + ' ' + (sample.unit || metric?.unit || '')
  }

  build() {
    Column({ space: 16 }) {
      Row() {
        Text('胡闹健康').fontSize(26).fontWeight(FontWeight.Bold).layoutWeight(1)
        Button('刷新').backgroundColor('#285849').onClick(() => this.run(() => this.refresh()))
      }.width('100%')
      Text('记录日常变化，仅供生活方式参考。').fontColor('#626B65')
      Button(this.authorized ? '同步华为运动健康' : '授权华为运动健康').backgroundColor('#285849')
        .onClick(() => this.run(() => this.authorized ? this.sync() : this.authorize()))
      if (this.notice) {
        Text(this.notice).fontColor('#285849')
      }
      Row({ space: 10 }) {
        Select(metrics.map((item: Metric): SelectOption => { return { value: item.label } }))
          .value(this.metric.label).onSelect(index => {
            this.metric = metrics[index]
            this.value = ''
            this.trend = null
          })
        TextInput({ placeholder: '数值', text: this.value }).type(InputType.NUMBER_DECIMAL)
          .layoutWeight(1).onChange(v => this.value = v)
        Text(this.metric.unit)
      }.width('100%')
      Button('记录当前测量值').enabled(!!this.value.trim()).backgroundColor('#A14327')
        .onClick(() => this.run(() => this.save()))
      Button('查看' + this.metric.label + '统计').backgroundColor('#285849').onClick(() => this.run(async () => {
        this.trend = await this.api.request<Trend>('/health/me/trends?limit=30&metricCode=' + this.metric.code)
      }))
      if (this.trend) {
        Text('最近 ' + this.trend.pointCount + ' 条 · 平均 ' + this.measure(this.trend.avg))
        Text('最低 ' + this.measure(this.trend.min) + ' · 最高 ' + this.measure(this.trend.max))
      }
      Text('最近记录').fontSize(20).fontWeight(FontWeight.Bold)
      if (this.loaded && !this.samples.length) {
        Text('暂无记录').fontColor('#626B65')
      }
      ForEach(this.samples, (sample: Sample) => {
        Column({ space: 6 }) {
          Text(this.display(sample)).fontSize(18).fontWeight(FontWeight.Medium)
          Text(new Date(sample.measuredTime).toLocaleString()).fontSize(13).fontColor('#626B65')
        }.alignItems(HorizontalAlign.Start).width('100%').padding(16).backgroundColor(Color.White).borderRadius(16)
      })
    }.alignItems(HorizontalAlign.Start).width('100%')
  }
}
