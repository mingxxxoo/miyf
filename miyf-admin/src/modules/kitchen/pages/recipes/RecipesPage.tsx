import { useCallback, useEffect, useRef, useState } from 'react'

import { Button, Form, Input, InputNumber, message, Modal, Select, Space } from '@/ui/controls'

import PageTable from '@/components/PageTable'

import { confirmDialog } from '@/components/ConfirmDialog'

import { dishApi, recipeApi } from '@/api'

import type { Dish, DishRecipe, RecipeIngredient, RecipeStep } from '@/types'
import { EmptyState, PageHeader } from '@/ui'

function RecipeRows({ name, label }: { name: 'ingredients' | 'seasonings' | 'steps'; label: string }) {
  const form = Form.useFormInstance()
  const isStep = name === 'steps'
  return (
    <Form.List
      name={name}
      rules={[
        {
          validator: async (_, rows) => {
            if (name !== 'seasonings' && !rows?.length) throw new Error(`请添加${label}`)
          }
        }
      ]}
    >
      {(fields, { add, remove }, { errors }) => (
        <Form.Item label={label}>
          {fields.map(({ key, name: index }) => {
            const row = form.getFieldValue([name, index])
            return (
              <Space key={key} align="start" style={{ display: 'flex' }}>
                <Form.Item
                  name={[index, isStep ? 'description' : 'name']}
                  rules={[{ required: true, whitespace: true, message: `请填写${label}` }]}
                >
                  {isStep ? (
                    <Input.TextArea
                      autoSize={{ minRows: 2 }}
                      style={{ width: 380 }}
                      placeholder={`第 ${index + 1} 步`}
                    />
                  ) : (
                    <Input placeholder="名称" />
                  )}
                </Form.Item>
                {isStep ? (
                  <span>
                    {[
                      row?.title,
                      row?.durationSeconds ? `${row.durationSeconds} 秒` : '',
                      row?.imageUrl && '有图',
                      row?.video && '有视频'
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                ) : (
                  <Form.Item name={[index, 'amount']}>
                    <Input placeholder="用量" suffix={row?.unit} />
                  </Form.Item>
                )}
                <Button type="link" danger onClick={() => remove(index)}>
                  移除
                </Button>
              </Space>
            )
          })}
          <Button type="dashed" onClick={() => add({})}>
            添加{label}
          </Button>
          <Form.ErrorList errors={errors} />
        </Form.Item>
      )}
    </Form.List>
  )
}

export default function RecipesPage() {
  const [loading, setLoading] = useState(false)

  const [data, setData] = useState<DishRecipe[]>([])

  const [total, setTotal] = useState(0)

  const [page, setPage] = useState(1)

  const [pageSize, setPageSize] = useState(10)

  const [dishes, setDishes] = useState<Dish[]>([])

  const [open, setOpen] = useState(false)

  const [editing, setEditing] = useState<DishRecipe | null>(null)

  const [form] = Form.useForm()
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const latestRequest = useRef(0)

  const fetchData = useCallback(async () => {
    const request = ++latestRequest.current
    setLoading(true)

    try {
      const res = await recipeApi.page({ page, pageSize })
      if (request !== latestRequest.current) return

      setData(res.records ?? [])

      setTotal(res.total ?? 0)
    } catch (err) {
      if (request !== latestRequest.current) return
      setData([])

      setTotal(0)

      message.error(err instanceof Error ? err.message : '加载菜谱失败')
    } finally {
      if (request === latestRequest.current) setLoading(false)
    }
  }, [page, pageSize])

  useEffect(() => {
    void fetchData()
  }, [fetchData])

  useEffect(() => {
    dishApi

      .page({ page: 1, pageSize: 200 })

      .then((res) => setDishes(res.records || []))

      .catch(() => setDishes([]))
  }, [])

  const openCreate = () => {
    setEditing(null)

    form.resetFields()

    form.setFieldsValue({
      difficulty: 'EASY',

      ingredientsText: '',

      seasoningsText: '',

      stepsText: ''
    })

    setOpen(true)
  }

  const openEdit = (record: DishRecipe) => {
    setEditing(record)
    form.resetFields()

    form.setFieldsValue({
      dishId: record.dishId,

      description: record.description,

      difficulty: record.difficulty || 'EASY',

      prepareMinutes: record.prepareMinutes,

      cookMinutes: record.cookMinutes,

      servings: record.servings,

      tips: record.tips,

      ingredients: record.ingredients,
      seasonings: record.seasonings,
      steps: record.steps.map((s) => ({ ...s, description: s.description || s.content || '' }))
    })

    setOpen(true)
  }

  const parseLines = (text: string) =>
    String(text || '')
      .split('\n')

      .map((l) => l.trim())

      .filter(Boolean)

      .map((line) => {
        const [name, ...rest] = line.split(/\s+/)

        // 批量录入未写用量时沿用默认值。
        return { name, amount: rest.length ? rest.join(' ') : '适量' }
      })

  const handleSubmit = async () => {
    if (savingRef.current) return
    const values = await form.validateFields().catch(() => null)
    if (!values || savingRef.current) return

    // 读取完整行，保留不在输入框内的图片、计时、替代食材等信息。
    const materials = (key: 'ingredients' | 'seasonings') =>
      (form.getFieldValue(key) as RecipeIngredient[]).map((item) => ({
        ...item,
        name: item.name.trim(),
        amount: item.amount?.trim()
      }))
    const ingredients = editing ? materials('ingredients') : parseLines(values.ingredientsText)

    const seasonings = editing ? materials('seasonings') : parseLines(values.seasoningsText)

    const steps = editing
      ? (form.getFieldValue('steps') as RecipeStep[]).map((step, i) => ({
          ...step,
          step: i + 1,
          description: step.description?.trim()
        }))
      : String(values.stepsText || '')
          .split('\n')

          .map((l) => l.trim())

          .filter(Boolean)

          .map((text, i) => ({ step: i + 1, description: text, content: text }))

    if (!ingredients.length || !steps.length) {
      message.warning('请至少填写一种食材和一个步骤')
      return
    }

    const payload: Partial<DishRecipe> = {
      dishId: String(values.dishId),

      description: values.description,

      difficulty: values.difficulty,

      prepareMinutes: values.prepareMinutes,

      cookMinutes: values.cookMinutes,

      servings: values.servings,

      tips: values.tips,
      nutrition: editing?.nutrition,

      ingredients,

      seasonings,

      steps
    }

    savingRef.current = true
    setSaving(true)
    try {
      if (editing?.id) {
        await recipeApi.update(editing.id, payload)

        message.success('菜谱已更新')
      } else {
        await recipeApi.create(payload)

        message.success('菜谱已创建')
      }

      setOpen(false)

      void fetchData()
    } catch (err) {
      message.error(err instanceof Error ? err.message : '保存失败')
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const handleDelete = (record: DishRecipe) => {
    if (!record.id) return

    confirmDialog({
      title: '删除菜谱',

      content: '确定删除这份菜谱吗？',

      danger: true,

      onOk: async () => {
        try {
          await recipeApi.remove(record.id!)

          message.success('已删除')

          void fetchData()
        } catch (err) {
          message.error(err instanceof Error ? err.message : '删除失败')
        }
      }
    })
  }

  return (
    <div className="ck-page">
      <PageHeader title="食谱管理" />
      <PageTable<DishRecipe>
        title="食谱列表"

        loading={loading}

        rowKey={(r) => r.id || r.dishId}

        extra={
          <Button type="primary" onClick={openCreate}>
            新增菜谱
          </Button>
        }

        columns={[
          {
            title: '菜品',

            dataIndex: 'dishName',

            render: (v?: string, r?: DishRecipe) => v || dishes.find((d) => d.id === r?.dishId)?.name || '—'
          },

          { title: '难度', dataIndex: 'difficulty', render: (v?: string) => v || '—' },

          {
            title: '食材数',

            key: 'ingredients',

            render: (_, r) => r.ingredients?.length ?? 0
          },

          {
            title: '步骤数',

            key: 'steps',

            render: (_, r) => r.steps?.length ?? 0
          },

          {
            title: '操作',

            key: 'action',

            render: (_, record) => (
              <Space>
                <Button type="link" onClick={() => openEdit(record)}>
                  编辑
                </Button>

                <Button type="link" danger onClick={() => handleDelete(record)}>
                  删除
                </Button>
              </Space>
            )
          }
        ]}

        dataSource={data}

        pagination={{
          current: page,

          pageSize,

          total,

          onChange: (p, ps) => {
            setPage(p)

            setPageSize(ps)
          }
        }}

        locale={{ emptyText: <EmptyState description="还没有食谱，给菜品补上做法吧" /> }}
      />

      <Modal
        title={editing ? '编辑菜谱' : '新增菜谱'}

        open={open}

        onOk={() => void handleSubmit()}

        confirmLoading={saving}
        onCancel={() => {
          if (!savingRef.current) setOpen(false)
        }}

        width={720}

        destroyOnClose
      >
        <Form form={form} layout="vertical" disabled={saving}>
          <Form.Item name="dishId" label="菜品" rules={[{ required: true, message: '请选择菜品' }]}>
            <Select
              showSearch

              optionFilterProp="label"

              options={dishes.map((d) => ({ value: d.id, label: d.name }))}

              disabled={Boolean(editing)}
            />
          </Form.Item>

          <Form.Item name="description" label="描述">
            <Input.TextArea rows={2} />
          </Form.Item>

          <Form.Item name="difficulty" label="难度">
            <Select
              options={[
                { value: 'EASY', label: '简单' },

                { value: 'MEDIUM', label: '中等' },

                { value: 'HARD', label: '较难' }
              ]}
            />
          </Form.Item>

          <Space style={{ display: 'flex' }} size="middle">
            <Form.Item name="prepareMinutes" label="准备(分)">
              <InputNumber min={0} />
            </Form.Item>

            <Form.Item name="cookMinutes" label="烹饪(分)">
              <InputNumber min={0} />
            </Form.Item>

            <Form.Item name="servings" label="份量">
              <InputNumber min={1} />
            </Form.Item>
          </Space>

          {editing ? (
            <>
              <RecipeRows name="ingredients" label="食材" />
              <RecipeRows name="seasonings" label="调味" />
              <RecipeRows name="steps" label="步骤" />
            </>
          ) : (
            <>
              <Form.Item
                name="ingredientsText"

                label="食材（每行：名称 用量）"

                rules={[{ required: true, message: '请填写食材' }]}
              >
                <Input.TextArea rows={4} placeholder={'鸡蛋 2个\n番茄 2个'} />
              </Form.Item>

              <Form.Item name="seasoningsText" label="调味（每行：名称 用量）">
                <Input.TextArea rows={3} placeholder={'盐 少许'} />
              </Form.Item>

              <Form.Item
                name="stepsText"

                label="步骤（每行一步）"

                rules={[{ required: true, message: '请填写步骤' }]}
              >
                <Input.TextArea rows={5} placeholder={'打散鸡蛋\n炒至凝固'} />
              </Form.Item>
            </>
          )}
          <Form.Item name="tips" label="小贴士">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
