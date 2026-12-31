/**
 * Miyf Admin UI：在 Ant Design 之上的统一封装。
 */
export {
  FormGrid,
  FormItem,
  FormModal,
  FormDrawer,
  DEFAULT_FORM_LAYOUT,
  FormLayoutContext,
  resolveColSpan,
  useFormLayout
} from './form'
export type {
  FormGridProps,
  FormItemProps,
  FormModalProps,
  FormDrawerProps,
  FormColumns,
  FormLayoutConfig
} from './form'

export { default as PageHeader } from './PageHeader'
export type { PageHeaderProps } from './PageHeader'
export { default as PageToolbar } from './PageToolbar'
export { default as FilterPanel } from './FilterPanel'
export { default as StatusBadge } from './StatusBadge'
export { default as MetricCard } from './MetricCard'
export { default as EmptyState } from './EmptyState'
export { default as ErrorState } from './ErrorState'
export { default as LoadingState } from './LoadingState'
export { default as DetailDrawer } from './DetailDrawer'
export { default as Breadcrumbs } from './Breadcrumbs'
export { default as ConfirmAction, confirmAction } from './ConfirmAction'
export { default as SettingSection } from './SettingSection'
export type { SettingSectionProps } from './SettingSection'
export { default as SplitWorkspace } from './SplitWorkspace'
export type { SplitWorkspaceProps } from './SplitWorkspace'
export { default as ChangeSummaryModal } from './ChangeSummaryModal'
export type { ChangeItem } from './ChangeSummaryModal'

export { default as PageTable } from '@/components/PageTable'
export { default as SearchForm } from '@/components/SearchForm'
export type { SearchField } from '@/components/SearchForm'
export { default as ConfirmDialog, confirmDialog } from '@/components/ConfirmDialog'

export { MButton, MTable } from './controls'
export {
  Input as MInput,
  InputNumber as MInputNumber,
  Select as MSelect,
  Switch as MSwitch,
  TreeSelect as MTreeSelect,
  Cascader as MCascader,
  Radio as MRadio,
  Checkbox as MCheckbox,
  DatePicker as MDatePicker,
  TimePicker as MTimePicker,
  Form as MForm,
  Tree as MTree,
  Tag as MTag,
  Descriptions as MDescriptions,
  Modal as MModal,
  Drawer as MDrawer,
  Popover as MPopover,
  Card as MCard,
  Tabs as MTabs,
  Upload as MUpload,
  message as MMessage,
  notification as MNotification
} from './controls'
export { default as MIcon } from '@ant-design/icons'
export {
  FormGrid as MFormGrid,
  FormItem as MFormItem,
  FormModal as MFormModal,
  FormDrawer as MFormDrawer
} from './form'
export { default as MSearchForm } from '@/components/SearchForm'
export { default as MStatus } from './StatusBadge'
export { default as MConfirm } from './ConfirmAction'
export { default as MLoading } from './LoadingState'
export { default as MError } from './ErrorState'
export { default as MEmpty } from './EmptyState'
export { default as MToolbar } from './PageToolbar'
export { default as MSplitPanel } from './SplitWorkspace'
export { default as MDetailDrawer } from './DetailDrawer'
export { MPage, MCrudPage, MDictSelect, MDictTag, MPermissionButton } from './BusinessControls'
import { DatePicker, Input, Typography } from './controls'

export const MTextarea = Input.TextArea
export const MPassword = Input.Password
export const MRangePicker = DatePicker.RangePicker
export const MLink = Typography.Link
export const MText = Typography.Text
