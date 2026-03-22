import React, { useEffect, useState } from 'react';
import { Card, Tabs, Tag, Row, Col, Spin, Button, Modal, Form, Input, Select, message } from 'antd';
import { DndContext, type DragEndEvent } from '@dnd-kit/core';
import { useParams } from 'react-router-dom';
import { PlusOutlined } from '@ant-design/icons';
import KanbanBoard from '../components/KanbanBoard';
import QuickCreateTask from '../components/QuickCreateTask';
import { useTaskStore } from '../stores/taskStore';
import { useProjectStore } from '../stores/projectStore';
import { useAgentStore } from '../stores/agentStore';
import AgentStatusCard from '../components/AgentStatusCard';
import TaskDetail from './TaskDetail';
import { requirementApi } from '../services/api';
import type { Requirement } from '../types';

interface ProjectDetailProps {
  isMobile?: boolean;
}

const ProjectDetail: React.FC<ProjectDetailProps> = ({ isMobile = false }) => {
  const { projectId } = useParams<{ projectId: string }>();
  const columns = useTaskStore((s) => s.columns);
  const moveTask = useTaskStore((s) => s.moveTask);
  const fetchTasks = useTaskStore((s) => s.fetchTasks);
  const requirements = useProjectStore((s) => s.requirements);
  const fetchRequirements = useProjectStore((s) => s.fetchRequirements);
  const loading = useProjectStore((s) => s.loading);
  const agents = useAgentStore((s) => s.agents);
  const fetchAgentStatus = useAgentStore((s) => s.fetchAgentStatus);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [reqModalOpen, setReqModalOpen] = useState(false);
  const [reqSubmitting, setReqSubmitting] = useState(false);
  const [reqForm] = Form.useForm();

  useEffect(() => {
    fetchAgentStatus();
  }, [fetchAgentStatus]);

  useEffect(() => {
    if (projectId) {
      fetchRequirements(projectId);
    }
  }, [projectId, fetchRequirements]);

  useEffect(() => {
    // 默认加载第一个需求的任务
    if (requirements.length > 0) {
      fetchTasks(requirements[0].id);
    }
  }, [requirements, fetchTasks]);

  const handleCreateRequirement = async (values: {
    name: string;
    description?: string;
    priority?: Requirement['priority'];
    agentIds?: string[];
  }) => {
    if (!projectId) return;
    setReqSubmitting(true);
    try {
      await requirementApi.create({
        projectId,
        name: values.name,
        description: values.description,
        priority: values.priority,
        agents: values.agentIds || [],
      } as any);
      message.success('需求创建成功');
      setReqModalOpen(false);
      reqForm.resetFields();
      fetchRequirements(projectId);
    } catch (err: any) {
      message.error('创建失败：' + (err.message || '未知错误'));
    } finally {
      setReqSubmitting(false);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      // active.id 是 taskId，over.id 是 column id
      moveTask(active.id as string, over.id as string);
    }
  };

  const tabItems = requirements.map((req) => ({
    key: req.id,
    label: (
      <span>
        {req.name}
        <Tag
          color={req.status === 'in_progress' ? 'processing' : 'success'}
          style={{ marginLeft: 8 }}
        >
          {req.status === 'in_progress' ? '进行中' : '已完成'}
        </Tag>
      </span>
    ),
    children: (
      <>
        <div
          style={{
            marginBottom: 16,
            display: 'flex',
            justifyContent: isMobile ? 'center' : 'flex-end',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <QuickCreateTask reqId={req.id} defaultColumn="todo" />
        </div>
        <DndContext onDragEnd={handleDragEnd}>
          <KanbanBoard columns={columns} isMobile={isMobile} />
        </DndContext>
      </>
    ),
  }));

  const agentColSpan = isMobile ? 24 : 6;

  return (
    <Spin spinning={loading}>
      <div>
        <Row gutter={[16, 16]} style={{ marginBottom: isMobile ? 16 : 24 }}>
          {agents.map((agent) => (
            <Col span={agentColSpan} key={agent.id}>
              <AgentStatusCard agent={agent} />
            </Col>
          ))}
        </Row>
        <Card
          extra={
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                reqForm.resetFields();
                setReqModalOpen(true);
              }}
              size="small"
            >
              新建需求
            </Button>
          }
        >
          <Tabs items={tabItems} />
        </Card>
        <TaskDetail taskId={selectedTaskId} onClose={() => setSelectedTaskId(null)} />

      {/* 新建需求 Modal */}
      <Modal
        title="📋 新建需求"
        open={reqModalOpen}
        onCancel={() => {
          setReqModalOpen(false);
          reqForm.resetFields();
        }}
        footer={null}
        destroyOnClose
      >
        <Form
          form={reqForm}
          layout="vertical"
          onFinish={handleCreateRequirement}
          style={{ marginTop: 16 }}
        >
          <Form.Item
            name="name"
            label="需求名称"
            rules={[{ required: true, message: '请输入需求名称' }]}
          >
            <Input placeholder="例如：登录模块开发" maxLength={200} showCount autoFocus />
          </Form.Item>

          <Form.Item name="description" label="需求描述">
            <Input.TextArea
              placeholder="详细描述需求内容（可选）"
              rows={3}
              maxLength={1000}
              showCount
            />
          </Form.Item>

          <Form.Item name="priority" label="优先级" initialValue="medium">
            <Select
              options={[
                { value: 'high', label: <Tag color="red">高优先级</Tag> },
                { value: 'medium', label: <Tag color="orange">中优先级</Tag> },
                { value: 'low', label: <Tag color="green">低优先级</Tag> },
              ]}
            />
          </Form.Item>

          <Form.Item name="agentIds" label="关联 Agent">
            <Select
              mode="multiple"
              allowClear
              placeholder="选择负责此需求的 Agent（可选）"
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

          <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
            <Button
              onClick={() => {
                setReqModalOpen(false);
                reqForm.resetFields();
              }}
              style={{ marginRight: 8 }}
            >
              取消
            </Button>
            <Button type="primary" htmlType="submit" loading={reqSubmitting}>
              创建需求
            </Button>
          </Form.Item>
        </Form>
      </Modal>
      </div>
    </Spin>
  );
};

export default ProjectDetail;
