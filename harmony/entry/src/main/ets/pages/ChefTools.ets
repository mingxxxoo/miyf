import { http } from '@kit.NetworkKit'
import { Dish, Extraction, Kitchen, recipeText, Service } from '../Service'

interface Stats {
  todayOrders: number
  weekOrders: number
  onSaleDishes: number
  boundDiners: number
  pendingOrders: number
}

@ComponentV2
export struct ChefTools {
  @Param @Require api: Service
  @Param home: boolean = false
  @Param kitchen: Kitchen | null = null
  @Param dish: Dish | null = null
  @Event run: (task: () => Promise<void>) => void = () => {}
  @Local editing: boolean = false
  @Local name: string = ''
  @Local intro: string = ''
  @Local prompt: string = ''
  @Local recipe: string = ''
  @Local stats: Stats | null = null

  private edit(): void {
    this.name = this.kitchen?.name || ''
    this.intro = this.kitchen?.intro || ''
    this.recipe = ''
    this.prompt = ''
    this.editing = true
  }

  private async save(): Promise<void> {
    if (this.home) {
      const payload: Kitchen = {
        name: this.name.trim(), intro: this.intro.trim(),
        coverImage: this.kitchen?.coverImage, status: this.kitchen?.status
      }
      await this.api.request<Kitchen>('/my-kitchen', http.RequestMethod.PUT, payload)
    } else {
      const payload: Record<string, string> = {
        name: this.name.trim(), description: this.intro.trim(), stockType: 'UNLIMITED'
      }
      await this.api.request<Dish>('/chef/dishes', http.RequestMethod.POST, payload)
    }
    this.editing = false
  }

  private async extract(): Promise<void> {
    const payload: Record<string, string> = { text: this.prompt.trim() }
    const data = await this.api.request<Extraction>('/chef/ai/dishes/extract', http.RequestMethod.POST, payload)
    const draft = data.dishes?.[0]
    if (!draft) throw new Error(data.rejectReason || '没有识别到菜品，请补充描述')
    this.name = draft.name
    this.intro = draft.description || ''
    this.recipe = recipeText(draft.recipe)
  }

  private change(action: string): void {
    if (!this.dish) return
    const path = '/chef/dishes/' + encodeURIComponent(this.dish.id) + '/' + action
    this.run(async () => { await this.api.request<void>(path, http.RequestMethod.POST) })
  }

  build() {
    Column({ space: 12 }) {
      if (this.dish) {
        if (this.dish.auditStatus === 'PENDING_REVIEW') {
          Button('撤回审核').onClick(() => this.change('withdraw-audit'))
        } else if (this.dish.auditStatus === 'APPROVED') {
          Button(this.dish.status === 'ON_SALE' ? '下架' : '上架').backgroundColor('#285849')
            .onClick(() => this.change(this.dish?.status === 'ON_SALE' ? 'unpublish' : 'publish'))
        } else if (!this.dish.auditStatus || this.dish.auditStatus === 'DRAFT' || this.dish.auditStatus === 'REJECTED') {
          Button('提交审核').backgroundColor('#A14327').onClick(() => this.change('submit-audit'))
        }
      } else if (!this.editing) {
        if (this.home && this.kitchen) {
          Button('查询厨房统计').backgroundColor('#F1E5DA').fontColor('#A14327')
            .onClick(() => this.run(async () => {
              this.stats = await this.api.request<Stats>('/chef/stats')
            }))
          if (this.stats) {
            Text('今日预约 ' + this.stats.todayOrders + ' · 本周 ' + this.stats.weekOrders + ' · 待确认 ' + this.stats.pendingOrders)
            Text('在售菜品 ' + this.stats.onSaleDishes + ' · 食客 ' + this.stats.boundDiners)
          }
        }
        Button(this.home ? (this.kitchen ? '编辑厨房' : '创建厨房') : '＋ 新菜品').backgroundColor('#285849')
          .onClick(() => this.edit())
      } else {
        if (!this.home) {
          TextArea({ placeholder: '描述一道菜，让 AI 整理草稿', text: this.prompt })
            .onChange(v => this.prompt = v)
          Button('提取第一道菜').enabled(!!this.prompt.trim()).backgroundColor('#285849')
            .onClick(() => this.run(() => this.extract()))
          if (this.recipe) {
            Text('AI 步骤仅供参考，不随菜品保存').fontColor('#A14327')
            Text(this.recipe)
          }
          Text('新菜品默认不限份数，保存为草稿。').fontSize(14)
        }
        TextInput({ placeholder: this.home ? '厨房名称' : '菜名', text: this.name }).onChange(v => this.name = v)
        TextArea({ placeholder: '简介', text: this.intro }).onChange(v => this.intro = v)
        Row({ space: 12 }) {
          Button('取消').backgroundColor('#626B65').onClick(() => this.editing = false)
          Button('保存').backgroundColor('#A14327').enabled(!!this.name.trim()).onClick(() => this.run(() => this.save()))
        }
      }
    }.width('100%')
  }
}
