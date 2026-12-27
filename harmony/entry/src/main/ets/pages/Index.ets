import { common } from '@kit.AbilityKit'
import { http } from '@kit.NetworkKit'
import { Binding, Dish, imageUrl, Invite, Kitchen, Order, OrderItem, Profile, Recipe, recipeText, Service } from '../Service'
import { changePortions, day, labels, mealType, Portion, progress, two } from '../Booking'
import { ChefTools } from './ChefTools'
import { Health } from './Health'

const RED = '#A14327'
const GREEN = '#285849'
const TABS = ['首页', '菜单', '预约', '健康', '我的']
const ACTIONS = ['确认预约', '开始备餐', '可以取餐', '完成']

@Entry
@ComponentV2
struct Index {
  private api: Service = new Service()
  private scroller: Scroller = new Scroller()
  @Local profile: Profile | null = null
  @Local binding: Binding | null = null
  @Local kitchen: Kitchen | null = null
  @Local invite: string = ''
  @Local applications: Binding[] = []
  @Local code: string = ''
  @Local busy: boolean = false
  @Local error: string = ''
  @Local tab: number = 0
  @Local page: number = 1
  @Local dishes: Dish[] = []
  @Local orders: Order[] = []
  @Local selected: OrderItem[] = []
  @Local keyword: string = ''
  @Local expanded: string = ''
  @Local details: string = ''
  @Local date: string = day(new Date())
  @Local time: string = ''
  @Local guests: string = '2'
  @Local remark: string = ''
  @Local rating: number = 5
  @Local review: string = ''
  @Local reviewOrder: string = ''
  @Local reviewDish: string = ''

  @Computed
  get chef(): boolean {
    return this.profile?.activeRole === 'CHEF'
  }

  @Computed
  get visibleDishes(): Dish[] {
    return this.dishes.filter((dish: Dish) =>
      (dish.name + (dish.categoryName || '')).includes(this.keyword.trim()))
  }

  private context(): common.UIAbilityContext {
    return this.getUIContext().getHostContext() as common.UIAbilityContext
  }

  private reset(): void {
    this.tab = 0
    this.page = 1
    this.selected = []
    this.dishes = []
    this.orders = []
    this.binding = null
    this.kitchen = null
    this.applications = []
    this.invite = ''
    this.code = ''
    this.remark = ''
    this.keyword = ''
    this.expanded = ''
    this.details = ''
    this.date = day(new Date())
    this.time = ''
    this.guests = '2'
    this.review = ''
    this.reviewOrder = ''
    this.reviewDish = ''
    this.error = ''
  }

  private logout(): void {
    this.api.clear()
    this.profile = null
    this.reset()
  }

  private async perform(task: () => Promise<void>): Promise<void> {
    if (this.busy) return
    this.error = ''
    this.busy = true
    try {
      await task()
    } catch (e) {
      const message = (e as Error).message
      if (message === '请重新登录') this.logout()
      this.error = message || '操作未完成，请检查网络后重试'
    } finally {
      this.busy = false
    }
  }

  private async load(tab: number, page: number = 1): Promise<void> {
    if (tab !== this.tab || page === 1) this.expanded = ''
    this.tab = tab
    if (page === 1) this.scroller.scrollTo({ xOffset: 0, yOffset: 0 })
    if (tab === 0) {
      if (this.chef) {
        this.kitchen = await this.api.request<Kitchen | null>('/my-kitchen')
        if (this.kitchen) {
          this.applications = await this.api.list<Binding>('/bindings?status=PENDING', 1)
        }
      } else if (this.profile?.activeRole === 'DINER') {
        this.dishes = []
        this.binding = await this.api.request<Binding | null>('/bindings/mine')
        if (this.binding?.status !== 'BOUND') this.selected = []
        if (this.binding?.status === 'BOUND') {
          this.dishes = await this.api.request<Dish[]>('/dishes/recommend?limit=6') || []
        }
      }
    } else if (tab === 1) {
      if (page === 1) this.dishes = []
      const rows = await this.api.list<Dish>(this.chef ? '/chef/dishes' : '/dishes', page)
      this.dishes = page === 1 ? rows : this.dishes.concat(rows)
    } else if (tab === 2) {
      if (page === 1) this.orders = []
      const rows = await this.api.list<Order>(this.chef ? '/chef/orders' : '/orders', page)
      this.orders = page === 1 ? rows : this.orders.concat(rows)
    }
    this.page = page
  }

  private async identify(): Promise<void> {
    this.profile = await this.api.request<Profile>('/user/me')
    await this.load(0)
  }

  private async showRecipe(dish: Dish): Promise<void> {
    if (this.expanded === dish.id) {
      this.expanded = ''
      return
    }
    const path = '/dishes/' + encodeURIComponent(dish.id)
    const detail = await this.api.request<Dish>(path)
    const recipe = await this.api.request<Recipe>(path + '/recipe')
    this.details = (detail.description || '') + '\n' + (recipeText(recipe) || '暂无配方')
    this.expanded = dish.id
  }

  private role(value: string): void {
    this.perform(async () => {
      const known = value === 'CHEF' ? this.profile?.chef : this.profile?.diner
      const payload: Record<string, string> = { role: value }
      await this.api.request<void>('/user/me/role', known ? http.RequestMethod.PUT : http.RequestMethod.POST, payload)
      this.reset()
      this.profile = null
      await this.identify()
    })
  }

  private async book(): Promise<void> {
    if (!/^([1-9]|[1-4][0-9]|50)$/.test(this.guests)) throw new Error('用餐人数为 1 至 50 位')
    if (this.date < day(new Date()) || (this.time && new Date(this.date + 'T' + this.time + ':00').getTime() <= Date.now())) {
      throw new Error('请选择未来的用餐时间')
    }
    const payload: Record<string, string | number | Portion[]> = {
      mealDate: this.date,
      guestCount: Number(this.guests), remark: this.remark.trim(),
      items: this.selected.map((item: OrderItem) => new Portion(item))
    }
    if (this.time) {
      payload['mealTime'] = this.time
      payload['mealType'] = mealType(this.time)
    }
    await this.api.request<Order>('/orders', http.RequestMethod.POST, payload)
    this.selected = []
    this.remark = ''
    this.time = ''
    this.getUIContext().getPromptAction().showToast({ message: '预约已提交' })
    await this.load(2)
  }

  private updateOrder(order: Order): void {
    const index = progress.indexOf(order.status)
    this.getUIContext().showAlertDialog({
      title: this.chef ? ACTIONS[index] : '取消预约',
      message: order.orderNo + '  ' + (order.mealDate || ''),
      primaryButton: { value: '返回', action: () => {} },
      secondaryButton: { value: '确定', action: () => {
        this.perform(async () => {
          const id = encodeURIComponent(order.id)
          if (this.chef) {
            const payload: Record<string, string> = { status: progress[index + 1] }
            await this.api.request<void>('/chef/orders/' + id + '/status', http.RequestMethod.PUT, payload)
          } else {
            await this.api.request<Order>('/orders/' + id + '/cancel', http.RequestMethod.POST)
          }
          await this.load(2)
        })
      } }
    })
  }

  @Builder
  roles() {
    Text('选择身份').fontSize(22).fontWeight(FontWeight.Bold)
    Button(this.profile?.diner ? '切换为食客' : '开通食客身份').backgroundColor(RED).width('100%')
      .enabled(this.profile?.activeRole !== 'DINER').onClick(() => this.role('DINER'))
    Button(this.profile?.chef ? '切换为厨师' : '开通厨师身份').backgroundColor(GREEN).width('100%')
      .enabled(!this.chef).onClick(() => this.role('CHEF'))
  }

  @Builder
  home() {
    Column({ space: 10 }) {
      Text(this.chef ? '厨师工作台' : '胡闹厨房').fontColor('#FFDDB9').fontSize(15)
      Text(this.chef ? this.kitchen?.name || '我的厨房' : this.binding?.kitchenName || '今天吃什么？')
        .fontColor(Color.White).fontSize(27).fontWeight(FontWeight.Bold)
      if (this.chef && this.kitchen) {
        Text(this.kitchen.intro || '一起准备下一餐').fontColor(Color.White)
      }
    }.alignItems(HorizontalAlign.Start).padding(24).width('100%').borderRadius(24).backgroundColor(GREEN)
    if (this.chef) {
      ChefTools({ api: this.api, kitchen: this.kitchen, home: true, run: (task: () => Promise<void>) => {
        this.perform(async () => { await task(); await this.load(0) })
      } })
      if (this.kitchen) {
        Button(this.invite ? '邀请码  ' + this.invite : '查看厨房邀请码').backgroundColor(RED)
          .onClick(() => this.perform(async () => {
            this.invite = (await this.api.request<Invite>('/my-kitchen/invite')).code
          }))
        Text('加入申请 · ' + this.applications.length).fontWeight(FontWeight.Bold)
        ForEach(this.applications, (person: Binding) => {
          Row({ space: 8 }) {
            Text(person.dinerNickname || '食客').layoutWeight(1)
            Button('同意').backgroundColor(GREEN).onClick(() => this.perform(async () => {
              await this.api.request<void>('/bindings/' + encodeURIComponent(person.id) + '/approve', http.RequestMethod.POST)
              await this.load(0)
            }))
          }.width('100%')
        })
      }
    } else if (this.binding?.status === 'BOUND') {
      Button('浏览全部菜单').backgroundColor(RED).onClick(() => this.perform(() => this.load(1)))
      Text('厨房推荐').fontSize(20).fontWeight(FontWeight.Bold)
      this.menu()
    } else if (this.binding?.status === 'PENDING') {
      Text('申请已提交，等待厨师确认')
    } else {
      Text(this.binding?.rejectReason || '输入厨房邀请码，和家人一起吃饭。')
      TextInput({ placeholder: '6 位邀请码', text: this.code }).maxLength(6).onChange(v => this.code = v)
      Button('申请加入').backgroundColor(RED).enabled(this.code.trim().length === 6)
        .onClick(() => this.perform(async () => {
          const body: Record<string, string> = { code: this.code.trim() }
          this.binding = await this.api.request<Binding>('/bindings/apply', http.RequestMethod.POST, body)
          this.code = ''
          await this.load(0)
        }))
    }
  }

  @Builder
  menu() {
    if (this.tab === 1) {
      if (this.chef) {
        ChefTools({ api: this.api, run: (task: () => Promise<void>) => {
          this.perform(async () => { await task(); await this.load(1) })
        } })
      }
      Search({ placeholder: '搜索已加载的菜品或分类', value: this.keyword }).onChange(v => this.keyword = v)
    }
    if (!this.busy && (this.tab === 0 ? this.dishes : this.visibleDishes).length === 0) {
      Text(this.tab === 0 ? '暂无推荐' : '暂无匹配菜品').fontColor('#626B65')
    }
    ForEach(this.tab === 0 ? this.dishes : this.visibleDishes, (dish: Dish) => {
      Column({ space: 10 }) {
        if (imageUrl(dish)) {
          Image(imageUrl(dish)).width('100%').height(168).borderRadius(14).objectFit(ImageFit.Cover)
        }
        Text(dish.name).fontSize(20).fontWeight(FontWeight.Bold)
        Text((dish.categoryName ? dish.categoryName + ' · ' : '') + (dish.description || dish.subtitle || '')).fontColor('#626B65')
        if (this.chef) {
          ChefTools({ api: this.api, dish: dish, run: (task: () => Promise<void>) => {
            this.perform(async () => { await task(); await this.load(1) })
          } })
        } else {
          Text(this.expanded === dish.id ? '收起详情' : '查看菜品与做法').fontColor(GREEN).padding(6)
            .onClick(() => this.perform(() => this.showRecipe(dish)))
          if (this.expanded === dish.id) {
            Text(this.details).lineHeight(24)
          }
          Button(dish.stockType === 'LIMITED' && !dish.stock ? '已约满' : '＋ 选一份').backgroundColor(RED)
            .enabled(dish.stockType !== 'LIMITED' || !!dish.stock)
            .onClick(() => this.selected = changePortions(this.selected, dish.id, dish.name, 1))
        }
      }.alignItems(HorizontalAlign.Start).padding(16).width('100%').backgroundColor(Color.White).borderRadius(20)
    })
  }

  @Builder
  booking() {
    Text('这餐想吃').fontSize(22).fontWeight(FontWeight.Bold)
    ForEach(this.selected, (item: OrderItem) => {
      Row({ space: 10 }) {
        Text(item.dishName).layoutWeight(1)
        Button('−').backgroundColor(GREEN)
          .onClick(() => this.selected = changePortions(this.selected, item.dishId, item.dishName, -1))
        Text(String(item.quantity))
        Button('＋').backgroundColor(GREEN)
          .onClick(() => this.selected = changePortions(this.selected, item.dishId, item.dishName, 1))
      }.width('100%')
    })
    Row({ space: 8 }) {
      Button(this.date).backgroundColor(GREEN).onClick(() => {
        this.getUIContext().showDatePickerDialog({
          start: new Date(), selected: new Date(this.date + 'T12:00:00'),
          onDateAccept: (date: Date) => { this.date = day(date) }
        })
      })
      Button(this.time || '时间选填').backgroundColor(GREEN).onClick(() => {
        this.getUIContext().showTimePickerDialog({
          useMilitaryTime: true,
          onAccept: (value: TimePickerResult) => { this.time = two(value.hour || 0) + ':' + two(value.minute || 0) }
        })
      })
    }
    Row() {
      Text('用餐人数  ')
      TextInput({ text: this.guests }).type(InputType.Number).maxLength(2).layoutWeight(1)
        .onChange(v => this.guests = v)
    }.width('100%')
    TextInput({ placeholder: '口味、忌口等备注', text: this.remark }).onChange(v => this.remark = v)
    Button('提交预约').width('100%').backgroundColor(RED).onClick(() => this.perform(() => this.book()))
  }

  @Builder
  feedback(order: Order, item: OrderItem) {
    if (this.reviewOrder === order.id && this.reviewDish === item.dishId) {
      Rating({ rating: this.rating }).stars(5).stepSize(1).onChange(v => this.rating = v)
      TextInput({ text: this.review, placeholder: '说说这道菜' }).onChange(v => this.review = v)
      Button('提交评价').backgroundColor(RED).enabled(this.rating >= 1).onClick(() => this.perform(async () => {
        const body: Record<string, string | number> = {
          orderId: order.id, dishId: item.dishId, rating: this.rating, content: this.review
        }
        await this.api.request<Object>('/comments', http.RequestMethod.POST, body)
        this.reviewOrder = ''
        await this.load(2)
      }))
    } else {
      Button('评价这道菜').backgroundColor(GREEN).onClick(() => {
        this.reviewOrder = order.id
        this.reviewDish = item.dishId
        this.review = ''
        this.rating = 5
      })
    }
  }

  @Builder
  historyList() {
    if (this.selected.length) {
      this.booking()
    }
    Text('预约记录').fontSize(20).fontWeight(FontWeight.Bold)
    if (!this.busy && !this.orders.length) {
      Text('暂无预约记录').fontColor('#626B65')
    }
    ForEach(this.orders, (order: Order) => {
      Column({ space: 10 }) {
        Text(labels[order.status] || order.status).fontColor(RED).fontWeight(FontWeight.Bold)
        Text((order.mealDate || '') + '  ' + (order.mealTime || '') + '   ' + (order.userNickname || ''))
        Text(order.orderNo + (order.guestCount ? ' · ' + order.guestCount + ' 位' : '')).fontSize(13)
        ForEach(order.items || [], (item: OrderItem) => {
          Text(item.dishName + ' × ' + item.quantity)
          if (!this.chef && order.status === 'COMPLETED' && !item.commented) {
            this.feedback(order, item)
          }
        })
        if (order.remark) {
          Text(order.remark).fontColor(GREEN)
        }
        if (this.chef && progress.indexOf(order.status) >= 0 && progress.indexOf(order.status) < ACTIONS.length) {
          Button(ACTIONS[progress.indexOf(order.status)]).backgroundColor(GREEN).onClick(() => this.updateOrder(order))
        } else if (!this.chef && order.status === 'PENDING') {
          Button('取消预约').backgroundColor(RED).onClick(() => this.updateOrder(order))
        }
      }.alignItems(HorizontalAlign.Start).padding(18).width('100%').backgroundColor(Color.White).borderRadius(20)
    })
  }

  build() {
    Navigation() {
      Column({ space: 12 }) {
        if (this.busy) {
          LoadingProgress().width(28).height(28).color(RED)
        }
        if (this.error) {
          Text(this.error).fontColor(RED).padding(10).maxLines(3)
        }
        Scroll(this.scroller) {
          Column({ space: 16 }) {
            if (!this.profile) {
              Image($r('app.media.logo')).width(100).height(100).borderRadius(30).margin({ top: 80 })
              Text('糊涂生活').fontSize(34).fontWeight(FontWeight.Bold).fontColor(GREEN)
              Text('和家人约一餐，记下每天的好状态。').fontColor('#626B65')
              Button('使用华为账号登录').width('100%').backgroundColor(RED).margin({ top: 32 })
                .onClick(() => this.perform(async () => {
                  await this.api.login(this.context())
                  await this.identify()
                }))
            } else if (!this.profile.activeRole || this.tab === 4) {
              Text(this.profile.nickname || '糊涂生活').fontSize(26).fontWeight(FontWeight.Bold)
              this.roles()
              Button('退出登录').backgroundColor('#EFE5DB').fontColor(RED).onClick(() => this.logout())
              Text('关于糊涂生活 · 1.0.0').fontColor('#626B65')
            } else if (this.tab === 3) {
              Health({ api: this.api, run: (task: () => Promise<void>) => { this.perform(task) } })
            } else {
              Row() {
                Text(TABS[this.tab]).fontSize(26).fontWeight(FontWeight.Bold).layoutWeight(1)
                Button('刷新').backgroundColor('#E3EFE9').fontColor(GREEN)
                  .onClick(() => this.perform(() => this.load(this.tab)))
              }.width('100%')
              if (this.tab === 0) {
                this.home()
              } else if (this.tab === 1) {
                this.menu()
              } else {
                this.historyList()
              }
              if ((this.tab === 1 && this.dishes.length === this.page * 20) ||
                (this.tab === 2 && this.orders.length === this.page * 20)) {
                Button('加载更多').backgroundColor(GREEN).onClick(() => this.perform(() => this.load(this.tab, this.page + 1)))
              }
            }
          }.width('100%').padding(20)
        }.layoutWeight(1).align(Alignment.Top).enabled(!this.busy)
        if (this.selected.length && this.tab !== 2) {
          Button('已选 ' + this.selected.length + ' 道菜 · 去预约').backgroundColor(RED).enabled(!this.busy)
            .onClick(() => this.perform(() => this.load(2)))
        }
        if (this.profile?.activeRole) {
          Row() {
            ForEach(TABS, (title: string, index: number) => {
              Text(title).layoutWeight(1).textAlign(TextAlign.Center).height(54)
                .fontColor(index === this.tab ? RED : '#626B65')
                .fontWeight(index === this.tab ? FontWeight.Bold : FontWeight.Normal)
                .enabled(!this.busy && (index !== 1 && index !== 2 || this.chef || this.binding?.status === 'BOUND'))
                .opacity(index !== 1 && index !== 2 || this.chef || this.binding?.status === 'BOUND' ? 1 : 0.4)
                .onClick(() => {
                  if (this.tab !== index) this.perform(() => this.load(index))
                })
            })
          }.backgroundColor(Color.White).width('100%')
        }
      }.width('100%').height('100%').backgroundColor('#FFF9F1')
    }.hideTitleBar(true).mode(NavigationMode.Stack)
  }
}
