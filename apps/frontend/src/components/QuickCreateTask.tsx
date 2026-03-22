import React, { useState } from 'react';
import {
  Modal,
  Form,
  Input,
  Select,
  DatePicker,
  Tag,
  Button,
  Space,
  message,
} from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import type { Task } from '../types';
import { useTaskStore } from '../stores/taskStore';
import { useAgentStore } from '../stores/agentStore';
import dayjs from 'dayjs';

const { TextArea } = Input;

interface QuickCreateTaskProps {
  reqId: string;
  /** 默认添加到哪一列，默认 'todo' */
  defaultColumn?: string;
}

const priorityOptions = [
  { value: 'high', label: <Tag color="red">高优先级</Tag> },
  { value: 'medium', label: <Tag color="orange">中优先级</Tag> },
  { value: 'low', label: <Tag color="green">低优先级</Tag> },
];

const columnOptions = [
  { value: 'todo', label: '🕐 待处理' },
  { value: 'in_progress', label: '🔄 进行中' },
  { value: 'done', label: '✅ 已完成' },
];

const QuickCreateTask: React.FC<QuickCreateTaskProps> = ({
  reqId,
  defaultColumn = 'todo',
}) => {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form] = Form.useForm();
  const createTask = useTaskStore((s) => s.createTask);
  const agents = useAgentStore((s) => s.agents);

  const handleOpen = () => {
    form.resetFields();
    form.setFieldsValue({ priority: 'medium', column: defaultColumn });
    setOpen(true);
  };

  const handleFinish = async (values: {
    title: string;
    description?: string;
    priority: Task['priority'];
    column: string;
    agentId?: string;
    dueDate?: dayjs.Dayjs;
  }) => {
    setSubmitting(true);
    try {
      await createTask({
        reqId,
        title: values.title,
        description: values.description || '',
        priority: values.priority,
        column: values.column,
        agentId: values.agentId,
        assignee: values.agentId
          ? agents.find((a) => a.id === values.agentId)?.name || ''
          : '',
        agentWorkStatus: 'not_started',
      } as any);
      message.success('任务创建成功');
      setOpen(false);
      form.resetFields();
    } catch (err: any) {
      message.error('创建失败：' + (err.message || '未知错误'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Button
        type="dashed"
        icon={<PlusOutlined />}
        onClick={handleOpen}
        block
        style={{ marginTop: 8 }}
      >
        快速创建任务
      </Button>

      <Modal
        title="📋 快速创建任务"
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
        destroyOnClose
        width={480}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleFinish}
          style={{ marginTop: 16 }}
          initialValues={{ column: defaultColumn }}
        >
          {/* 标题 */}
          <Form.Item
            name="title"
            label="任务标题"
            rules={[{ required: true, message: '请输入任务标题' }]}
          >
            <Input
              placeholder="例如：设计登录页面"
              maxLength={200}
              showCount
              autoFocus
            />
          </Form.Item>

          {/* 描述 */}
          <Form.Item name="description" label="任务描述">
            <TextArea
              placeholder="详细描述任务内容（可选）"
              rows={3}
              maxLength={1000}
              showCount
            />
          </Form.Item>

          {/* 状态列 + 优先级 */}
          <Space align="start" style={{ display: 'flex' }}>
            <Form.Item name="column" label="状态" style={{ flex: 1 }}>
              <Select options={columnOptions} />
            </Form.Item>
            <Form.Item name="priority" label="优先级" style={{ flex: 1 }}>
              <Select options={priorityOptions} />
            </Form.Item>
          </Space>

          {/* Agent + 截止日期 */}
          <Space align="start" style={{ display: 'flex' }}>
            <Form.Item name="agentId" label="派发 Agent" style={{ flex: 1 }}>
              <Select
                allowClear
                placeholder="暂不派发"
                options={agents.map((a) => ({
                  value: a.id,
                  label: (
                    <span>
                      {a.avatar} {a.name}（{a.role}）
                    </span>
                  ),
                }))}
              />
            </Form.Item>
            <Form.Item name="dueDate" label="截止日期" style={{ flex: 1 }}>
              <DatePicker
                style={{ width: '100%' }}
                format="YYYY-MM-DD"
                disabledDate={(current) =>
                  current && current < dayjs().startOf('day')
                }
              />
            </Form.Item>
          </Space>

          <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
            <Space>
              <Button onClick={() => setOpen(false)}>取消</Button>
              <Button type="primary" htmlType="submit" loading={submitting}>
                创建任务
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
};

export default QuickCreateTask;
