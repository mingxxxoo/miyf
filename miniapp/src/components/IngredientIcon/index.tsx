import {Image} from '@tarojs/components'
import {useEffect, useState} from 'react'
import {get} from '@/api/request'
import {toAbsoluteResourceUrl} from '@/utils/resourceUrl'

// 统一使用 32 × 32 画布。图形只来自本地常量，用户录入的文字不拼进 SVG。
const shape = (color: string, d: string) => `<path fill="#${color}" d="${d}"/>`
const line = (color: string, d: string) => `<path fill="none" stroke="#${color}" stroke-width="2" d="${d}"/>`
const dot = (color: string, x: number, y: number, r: number) =>
  `<circle fill="#${color}" cx="${x}" cy="${y}" r="${r}"/>`

const leaf = '438349'
const cream = 'fff4d4'
const sprig = shape(leaf, 'M16 12Q6 12 7 4Q14 3 16 10Q18 1 26 3Q25 12 16 12')
const bottle = (color: string) => shape(color, 'M12 6H20V11Q25 14 25 18V27Q25 30 22 30H10Q7 30 7 27V18Q7 14 12 11Z') +
  shape('bf4832', 'M11 2H21V7H11Z') + shape(cream, 'M7 17H25V25H7Z') + dot(color, 16, 21, 3)
const jar = (color: string) => shape('876041', 'M9 3H23V9H9Z') +
  shape('b3c7c4', 'M9 8H23L26 16V29H6V16Z') + shape(color, 'M8 16L17 13L24 17V27H8Z') +
  line('fffdf5', 'M11 12L10 17')

// 先识别复合名称，避免把蚝油、鸡蛋、鱼露等误作肉类或水产。
const icons: [RegExp, string][] = [
  [/花生酱|芝麻酱/, jar('c68849')],
  [/白萝卜|萝卜干|^萝卜$/, shape('e1dec3', 'M3 29Q8 1 20 10Q32 21 3 29') + line(leaf, 'M20 11L21 3M22 12L28 5M23 14L30 13') + line('fffdf2', 'M10 20L16 13')],
  [/莲藕|藕片|藕带/, dot('b97b48', 16, 16, 14) + dot('ffdfad', 16, 16, 12) + dot('ad7040', 16, 9, 3) + dot('ad7040', 9, 15, 3) + dot('ad7040', 23, 15, 3) + dot('ad7040', 12, 22, 3) + dot('ad7040', 20, 22, 3)],
  [/香蕉|芭蕉/, shape('efa52b', 'M3 23Q25 27 23 4L27 3Q36 31 7 29Z') + shape('ffe164', 'M3 23Q24 25 23 5H26Q29 27 5 26Z') + line('85542f', 'M24 4L23 2M4 24L5 26')],
  [/葡萄|提子/, sprig + dot('774396', 10, 14, 6) + dot('854aa6', 22, 14, 6) + dot('674587', 16, 25, 5) + dot('ab6ac2', 16, 17, 6)],
  [/草莓/, shape('ea513e', 'M4 13Q4 3 16 8Q28 3 28 13Q27 23 16 30Q5 23 4 13') + sprig + dot(cream, 10, 15, 1.4) + dot(cream, 20, 17, 1.4) + dot(cream, 15, 22, 1.4)],
  [/西瓜/, shape(leaf, 'M1 12H31Q29 28 16 28Q3 28 1 12') + shape('ee5649', 'M4 12H28Q26 24 16 24Q6 24 4 12') + dot('473725', 10, 16, 1.4) + dot('473725', 21, 16, 1.4) + dot('473725', 16, 20, 1.4)],
  [/番茄酱|辣椒酱|豆瓣酱|甜面酱|黄豆酱|沙拉酱/, jar('c94728')],
  [/生抽|老抽|酱油|蚝油|鱼露|蒸鱼豉油|醋|料酒|黄酒/, bottle('743d25')],
  [/黄油|奶酪|芝士/, shape('f6b532', 'M3 15L19 5L29 11V25L3 28Z') + shape('ffe17a', 'M3 15L19 5L29 11Z') + dot('dd8e15', 11, 21, 3) + dot('dd8e15', 23, 17, 2)],
  [/食用油|香油|麻油|油$|橄榄油/, bottle('e4a62a')],
  [/鸡精|味精|盐|小苏打|泡打粉/, jar('fffdf7')],
  [/糖|蜂蜜/, jar('f5bd65')],
  [/胡椒|花椒|孜然|五香粉|辣椒粉|咖喱粉|八角|桂皮/, jar('a86339')],
  [/番茄|西红柿|圣女果|tomato/i, dot('e54833', 16, 18, 12) + shape(leaf, 'M16 8L22 4L21 9L27 12L18 12L15 16L13 11L6 11L12 7L11 3Z') + line('ffab80', 'M8 16L7 20')],
  [/鸡蛋|鹌鹑蛋|鸭蛋|皮蛋|蛋清|蛋黄|鹅蛋|^蛋$|^eggs?$/i, shape('d89250', 'M16 2C5 2 -3 30 16 30S27 2 16 2') + shape('ffe3ac', 'M15 3C7 3 0 26 15 26S23 3 15 3') + line('fffbee', 'M10 12L9 16')],
  [/牛奶|酸奶|椰奶|豆浆|奶油|乳酪|milk/i, shape('68afcf', 'M6 10L11 3H22L26 10V29H6Z') + shape('fff9e8', 'M7 11H20V28H7ZM7 10L12 4H17L20 10Z') + dot('68afcf', 14, 20, 4)],
  [/豆腐|豆干|腐竹|豆皮/, shape('d8a968', 'M2 11L17 4L30 11V23L15 29L2 23Z') + shape('fff2cb', 'M2 11L17 4L30 11L15 17Z') + shape('f9dba4', 'M2 11L15 17V29L2 23Z')],
  [/胡萝卜|红萝卜|carrot/i, shape('f68328', 'M3 29Q8 1 20 10Q32 21 3 29') + line(leaf, 'M20 11L21 3M22 12L28 5M23 14L30 13') + line('bf5121', 'M8 17L12 20M14 25L12 23')],
  [/土豆|马铃薯|洋芋|红薯|番薯|芋头|山药|potato/i, shape('dca153', 'M4 14C12 0 29 3 29 14Q29 26 13 28Q-2 28 4 14') + dot('a86b2e', 10, 18, 2) + dot('a86b2e', 20, 12, 1.6) + dot('a86b2e', 21, 21, 1.3)],
  [/洋葱|红葱头|onion/i, shape('bb669a', 'M15 2C14 10 3 9 3 19C3 33 29 33 29 19C29 9 18 10 17 2Z') + line('f2bade', 'M14 10Q5 21 14 27M18 10Q27 21 18 27')],
  [/蒜苗|葱|韭菜|蒜薹|蒜苔/, shape('4d9b55', 'M7 26L10 3L15 4L14 13L20 2L24 4L18 16L28 9L30 13L12 28Z') + shape('d7eabd', 'M7 18L17 24L9 31L2 27Z')],
  [/大蒜|蒜|garlic/i, shape('e0c0ae', 'M14 2H18Q17 10 24 12C35 19 26 31 16 28C4 32 -2 17 8 12Q14 9 14 2') + shape('fff3dc', 'M16 7Q2 28 16 28Q30 28 16 7') + line('bd8c83', 'M16 12V27')],
  [/姜|ginger/i, shape('dca64a', 'M4 25Q0 18 9 16L7 9Q7 3 14 5L17 12L22 5Q28 2 29 10L24 16Q33 22 24 25L17 21Q9 32 4 25') + line('ffda86', 'M9 20L16 16M22 12L25 8')],
  [/西兰花|花菜|菜花/, shape('8bbd57', 'M12 29L11 19L5 13L9 10L16 17L24 10L27 15L20 21L20 29Z') + dot('428749', 9, 13, 7) + dot('347946', 23, 13, 7) + dot('61a252', 16, 9, 7)],
  [/黄瓜|青瓜|丝瓜|苦瓜|西葫芦/, shape('458d48', 'M3 22L20 4C27 -2 34 8 27 14L11 29Q1 32 3 22') + line('a7d66a', 'M9 22L23 8') + dot('cce589', 23, 23, 7) + dot('609846', 23, 23, 3)],
  [/辣椒|小米辣|青椒|红椒|尖椒|彩椒|甜椒|杭椒/, shape('dd3e2a', 'M2 28Q13 23 16 11C19 3 30 9 26 16Q21 30 2 28') + shape(leaf, 'M16 11L19 6L24 6L27 1L30 3L27 8L28 15L22 11L20 14Z')],
  [/茄子/, shape('81489a', 'M4 20C12 19 12 5 22 6C36 9 19 32 7 29Q0 28 4 20') + shape(leaf, 'M15 9L22 4L28 1L30 4L26 7L27 15L21 10L17 13Z')],
  [/玉米|苞米/, shape('f5bb29', 'M5 24C5 14 20 -5 27 5Q34 14 12 28Z') + line('ffe57d', 'M13 13L21 20M17 9L25 16M12 21L24 7') + shape(leaf, 'M3 30L4 12L10 23L24 22L12 30Z')],
  [/蘑菇|菇|菌|木耳|香蕈/, shape('e1ba85', 'M12 14H20L23 29H9Z') + shape('a2633b', 'M2 19C2 -2 30 -2 30 19Q16 23 2 19') + line('ffdca7', 'M12 9L20 15M19 9L12 15')],
  [/南瓜|金瓜/, dot('ed7a1b', 11, 18, 10) + dot('ed7a1b', 21, 18, 10) + shape('ffaf35', 'M16 6C6 6 6 30 16 30S26 6 16 6') + line(leaf, 'M16 8Q15 3 20 2')],
  [/豌豆|青豆|毛豆|四季豆|豆角|荷兰豆|黄豆|绿豆/, shape(leaf, 'M2 27Q5 4 30 4Q25 29 2 27') + dot('bada68', 10, 20, 4) + dot('bada68', 16, 14, 4) + dot('bada68', 23, 10, 3)],
  [/白菜|青菜|油菜|生菜|菠菜|香菜|芹菜|菜心|包菜|茼蒿|蔬菜|叶菜|空心菜|油麦菜|娃娃菜|卷心菜/, shape('83b948', 'M14 29C-4 19 0 5 11 11Q11 -2 21 4L22 13Q37 8 25 24Z') + line('e0f1b0', 'M13 29L17 10M14 22L8 16M15 24L24 17')],
  [/虾|shrimp/i, shape('f47952', 'M28 11C23 -3 1 3 3 18Q5 33 22 26L30 29L28 23L30 18L22 22Q11 25 12 16L17 13L29 15Z') + dot('563f35', 22, 9, 2) + line('ffcf96', 'M13 6L15 12M5 12L11 15M6 22L11 20')],
  [/螃蟹|蟹/, dot('df502d', 6, 9, 5) + dot('df502d', 26, 9, 5) + line('ce4121', 'M6 9L10 20L3 24M26 9L22 20L29 24M11 20L8 28M21 20L24 28') + shape('f47537', 'M5 18C5 9 27 9 27 18S5 30 5 18') + dot('473725', 12, 15, 1.5) + dot('473725', 20, 15, 1.5)],
  [/鱼|水产|海鲜|贝|蛤|生蚝|海带|fish/i, shape('4191ae', 'M2 16Q10 0 24 12L31 6L29 24L23 20Q10 32 2 16') + dot('fffdf7', 9, 15, 3) + dot('173e52', 9, 15, 1.6) + line('98dbd4', 'M15 10Q20 16 15 22')],
  [/鸡|鸭|鹅|禽|翅|chicken/i, shape('efcf99', 'M15 20L8 28Q2 32 3 26Q-1 22 6 21L12 15Z') + shape('c96c2e', 'M9 18Q12 1 22 3C34 4 32 24 15 24Z') + line('ffc87d', 'M16 12Q18 7 23 8')],
  [/五花|培根|排骨|猪|里脊|火腿|腊肉|香肠|pork/i, shape('cf5754', 'M3 10L27 4L30 23L6 29Z') + shape('ffe1b6', 'M4 14L28 8L29 12L5 18ZM5 22L29 16L30 20L6 26Z')],
  [/牛|羊|肉|骨|肥肠|beef/i, shape('b7413c', 'M3 17C3 5 20 -1 28 10Q34 21 20 22Q16 32 7 28Q2 26 3 17') + dot(cream, 20, 12, 5) + dot('ca8364', 20, 12, 2) + line('ffc398', 'M8 23L10 15L15 17')],
  [/米粉|面条|挂面|粉丝|意面|拉面|粉条/, shape('efb632', 'M5 10L21 3L28 22L11 29Z') + line(cream, 'M10 10L16 26M15 7L21 24M19 6L25 21') + shape('c44c2e', 'M7 16L24 9L26 14L9 21Z')],
  [/米|主食|面粉|淀粉|燕麦|糯米|粗粮|饭/, dot('ecd9b5', 16, 15, 12) + dot('fff9e9', 16, 16, 10) + shape('568e9d', 'M2 15H30Q28 27 21 27V30H11V27Q4 26 2 15') + line('bce7dd', 'M6 19H26')],
  [/柠檬|橙|橘|柚/, dot('f7ae21', 16, 16, 14) + dot('fff6ce', 16, 16, 11) + dot('ffca3c', 16, 16, 9) + line('fff6ce', 'M16 6V26M7 11L25 21M7 21L25 11')],
  [/苹果|水果|梨|桃/, shape('da4237', 'M16 10C-6 0 3 35 16 28C29 35 38 0 16 10') + sprig],
  [/花生|坚果|腰果|核桃/, shape('d79949', 'M4 19Q5 15 11 14Q14 0 24 4Q35 9 21 19Q17 33 8 28Q2 26 4 19') + line('ffe3a1', 'M9 19L14 24M17 9L23 14')],
  [/水$|高汤|清汤/, shape('4faac4', 'M16 2C11 9 4 15 5 21C7 33 25 33 27 21Q28 15 16 2') + line('c3f2f7', 'M10 18Q8 22 13 25')]
]

const fallback = sprig + shape('cf8c3d', 'M2 13H30L26 28H6Z') + line(cream, 'M9 17L10 24M16 17V24M23 17L22 24')

function uri(body: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" stroke-linecap="round">${body}</svg>`
  return 'data:image/svg+xml,' + encodeURIComponent(svg)
}

const sources = icons.map(([pattern, body]) => ({pattern, src: uri(body)}))
const basket = uri(fallback)

function lookup(value: string) {
  return sources.find(icon => icon.pattern.test(value))?.src
}

// 持久化固定名称而非列表下标，调整展示顺序时保留已选图标。
export const iconGroups = [
  {label: '蔬菜', keys: ['番茄', '白菜', '西兰花', '黄瓜', '茄子', '辣椒', '胡萝卜', '白萝卜', '土豆', '洋葱', '葱', '姜', '大蒜', '蘑菇', '莲藕', '南瓜', '豌豆']},
  {label: '肉蛋水产', keys: ['猪肉', '牛肉', '鸡腿', '鸡蛋', '鱼', '虾', '螃蟹']},
  {label: '主食乳品', keys: ['大米', '面条', '玉米', '豆腐', '牛奶', '黄油']},
  {label: '调料', keys: ['盐', '糖', '生抽', '食用油', '胡椒', '番茄酱', '花生酱']},
  {label: '水果及其他', keys: ['苹果', '香蕉', '柠檬', '葡萄', '西瓜', '草莓', '花生', '水', '通用']}
]
const choices = new Map(iconGroups.flatMap(group => group.keys.map(key => [key, lookup(key) || basket] as const)))

type CatalogIcon = {iconKey: string; name: string; category: string; enabled: boolean; imagePath?: string}
let catalog: Map<string, CatalogIcon> | undefined
let pending: Promise<void> | undefined
let refreshed = 0
const listeners = new Set<() => void>()

/** 多个原料共用一次请求。停用项只用于历史回显，旧服务器离线时沿用本地图标。 */
export function refreshIcons() {
  if (!pending) {
    pending = get<CatalogIcon[]>('/api/my-kitchen/ingredient-icons', undefined, {showError: false})
      .then(rows => {
        catalog = new Map(rows.map(row => [row.iconKey, row]))
        listeners.forEach(notify => notify())
      })
      .catch(() => undefined)
      .finally(() => { pending = undefined; refreshed = Date.now() })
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
    return () => { listeners.delete(notify) }
  }, [])
  return icons
}

export function useIconOptions() {
  const icons = useCatalog()
  const groups = [...iconGroups, {label: '自定义', keys: []}].map(group => ({
    label: group.label,
    keys: icons ? Array.from(icons.values()).filter(i => i.enabled && i.category === group.label).map(i => i.iconKey) : group.keys
  })).filter(group => group.keys.length)
  return {
    iconGroups: groups.length ? groups : [{label: '默认', keys: []}],
    labelFor: (key: string) => icons?.get(key)?.name || (key.startsWith('img_') ? '自定义' : key)
  }
}

/** 手选图标优先；旧记录及选择自动匹配的食材沿用名称和分类规则。 */
export default function IngredientIcon({name, category = '', iconKey, size = 20}: {
  name: string
  category?: string
  iconKey?: string
  size?: number
}) {
  const group = category === '蛋奶' ? '鸡蛋' : /调料|调味/.test(category) ? '盐' : category
  const icons = useCatalog()
  const custom = icons?.get(iconKey || '')?.imagePath
  const auto = lookup(name.trim()) || lookup(group) || basket
  const disabled = icons && Array.from(icons.values()).some(i => !i.enabled && choices.get(i.iconKey) === auto)
  const src = toAbsoluteResourceUrl(custom) || choices.get(iconKey || '') ||
    (disabled || iconKey?.startsWith('img_') ? basket : auto)
  return <Image className='ingredient-icon' mode='aspectFit' src={src}
    style={{width: `${size}px`, height: `${size}px`, flexShrink: 0}} />
}
