import { Image, View } from '@tarojs/components'
import { useEffect, useState } from 'react'
import { get } from '@/api/request'
import { toAbsoluteResourceUrl } from '@/utils/resourceUrl'

type CatalogIcon = { iconKey: string; name: string; category: string; enabled: boolean; imagePath?: string }
let catalog: Map<string, CatalogIcon> | undefined
let pending: Promise<void> | undefined
let refreshed = 0
const listeners = new Set<() => void>()

/** 多个原料共用目录请求。刷新失败保留上次成功的图片地址。 */
export function refreshIcons() {
  if (!pending) {
    pending = get<CatalogIcon[]>('/api/my-kitchen/ingredient-icons', undefined, { showError: false })
      .then((rows) => {
        catalog = new Map(rows.map((row) => [row.iconKey, row]))
        listeners.forEach((notify) => notify())
      })
      .catch(() => undefined)
      .finally(() => {
        pending = undefined
        refreshed = Date.now()
      })
  }
  return pending
}

function useCatalog() {
  const [icons, setIcons] = useState(catalog)
  useEffect(() => {
    const notify = () => setIcons(catalog)
    listeners.add(notify)
    notify()
    if (Date.now() - refreshed > 60000) void refreshIcons()
    return () => {
      listeners.delete(notify)
    }
  }, [])
  return icons
}

export function useIconOptions() {
  const icons = useCatalog()
  const groups = ['蔬菜', '肉蛋水产', '主食乳品', '调料', '水果及其他', '自定义']
    .map((label) => ({
      label,
      keys: Array.from(icons?.values() ?? [])
        .filter((i) => i.enabled && i.category === label)
        .map((i) => i.iconKey)
    }))
    .filter((group) => group.keys.length)
  return {
    iconGroups: groups.length ? groups : [{ label: '默认', keys: [] }],
    labelFor: (key: string) => icons?.get(key)?.name || (key.startsWith('img_') ? '自定义' : key)
  }
}

// 自动匹配只解析目录标识。复合名称优先，避免把蚝油、鸡蛋、鱼露等误作肉类或水产。
const rules: [RegExp, string][] = [
  [/花生酱|芝麻酱/, '花生酱'],
  [/白萝卜|萝卜干|^萝卜$/, '白萝卜'],
  [/莲藕|藕片|藕带/, '莲藕'],
  [/香蕉|芭蕉/, '香蕉'],
  [/葡萄|提子/, '葡萄'],
  [/草莓/, '草莓'],
  [/西瓜/, '西瓜'],
  [/番茄酱|辣椒酱|豆瓣酱|甜面酱|黄豆酱|沙拉酱/, '番茄酱'],
  [/生抽|老抽|酱油|蚝油|鱼露|蒸鱼豉油|醋|料酒|黄酒/, '生抽'],
  [/黄油|奶酪|芝士/, '黄油'],
  [/食用油|香油|麻油|油$|橄榄油/, '食用油'],
  [/鸡精|味精|盐|小苏打|泡打粉/, '盐'],
  [/糖|蜂蜜/, '糖'],
  [/胡椒|花椒|孜然|五香粉|辣椒粉|咖喱粉|八角|桂皮/, '胡椒'],
  [/番茄|西红柿|圣女果|tomato/i, '番茄'],
  [/鸡蛋|鹌鹑蛋|鸭蛋|皮蛋|蛋清|蛋黄|鹅蛋|^蛋$|^eggs?$/i, '鸡蛋'],
  [/牛奶|酸奶|椰奶|豆浆|奶油|乳酪|milk/i, '牛奶'],
  [/豆腐|豆干|腐竹|豆皮/, '豆腐'],
  [/胡萝卜|红萝卜|carrot/i, '胡萝卜'],
  [/土豆|马铃薯|洋芋|红薯|番薯|芋头|山药|potato/i, '土豆'],
  [/洋葱|红葱头|onion/i, '洋葱'],
  [/蒜苗|葱|韭菜|蒜薹|蒜苔/, '葱'],
  [/大蒜|蒜|garlic/i, '大蒜'],
  [/姜|ginger/i, '姜'],
  [/西兰花|花菜|菜花/, '西兰花'],
  [/黄瓜|青瓜|丝瓜|苦瓜|西葫芦/, '黄瓜'],
  [/辣椒|小米辣|青椒|红椒|尖椒|彩椒|甜椒|杭椒/, '辣椒'],
  [/茄子/, '茄子'],
  [/玉米|苞米/, '玉米'],
  [/蘑菇|菇|菌|木耳|香蕈/, '蘑菇'],
  [/南瓜|金瓜/, '南瓜'],
  [/豌豆|青豆|毛豆|四季豆|豆角|荷兰豆|黄豆|绿豆/, '豌豆'],
  [/白菜|青菜|油菜|生菜|菠菜|香菜|芹菜|菜心|包菜|茼蒿|蔬菜|叶菜|空心菜|油麦菜|娃娃菜|卷心菜/, '白菜'],
  [/虾|shrimp/i, '虾'],
  [/螃蟹|蟹/, '螃蟹'],
  [/鱼|水产|海鲜|贝|蛤|生蚝|海带|fish/i, '鱼'],
  [/鸡|鸭|鹅|禽|翅|chicken/i, '鸡腿'],
  [/五花|培根|排骨|猪|里脊|火腿|腊肉|香肠|pork/i, '猪肉'],
  [/牛|羊|肉|骨|肥肠|beef/i, '牛肉'],
  [/米粉|面条|挂面|粉丝|意面|拉面|粉条/, '面条'],
  [/米|主食|面粉|淀粉|燕麦|糯米|粗粮|饭/, '大米'],
  [/柠檬|橙|橘|柚/, '柠檬'],
  [/苹果|水果|梨|桃/, '苹果'],
  [/花生|坚果|腰果|核桃/, '花生'],
  [/水$|高汤|清汤/, '水']
]

function lookup(value: string) {
  return rules.find(([pattern]) => pattern.test(value))?.[1]
}

/** 明确选用的停用图标保留历史回显，自动匹配只使用启用项。 */
export default function IngredientIcon({
  name,
  category = '',
  iconKey,
  size = 20
}: {
  name: string
  category?: string
  iconKey?: string
  size?: number
}) {
  const icons = useCatalog()
  const [failed, setFailed] = useState('')
  const group = category === '蛋奶' ? '鸡蛋' : /调料|调味/.test(category) ? '盐' : category
  const selected = icons?.get(iconKey || '')
  const auto =
    !selected && !iconKey?.startsWith('img_') ? icons?.get(lookup(name.trim()) || lookup(group) || '通用') : undefined
  const fallback = toAbsoluteResourceUrl(icons?.get('通用')?.imagePath)
  const image = toAbsoluteResourceUrl(selected?.imagePath || (auto?.enabled ? auto.imagePath : undefined))
  const src = image && image !== failed ? image : fallback
  const style = { width: `${size}px`, height: `${size}px`, flexShrink: 0 }
  if (!src) return <View className="ingredient-icon" style={style} />
  return (
    <Image
      className="ingredient-icon"
      mode="aspectFit"
      src={src}
      style={style}
      onError={() => {
        if (src !== fallback) setFailed(src)
      }}
    />
  )
}
