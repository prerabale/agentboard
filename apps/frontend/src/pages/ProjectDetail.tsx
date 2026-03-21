import React, { useEffect, useState } from 'react';
import { Card, Tabs, Tag, Row, Col, Spin } from 'antd';
import { DndContext, type DragEndEvent } from '@dnd-kit/core';
import { useParams } from 'react-router-dom';
import KanbanBoard from '../components/KanbanBoard';
import { useTaskStore } from '../stores/taskStore';
import { useProjectStore } from '../stores/projectStore';
import { useAgentStore } from '../stores/agentStore';
import AgentStatusCard from '../components/AgentStatusCard';
import TaskDetail from './TaskDetail';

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
      <DndContext onDragEnd={handleDragEnd}>
        <KanbanBoard columns={columns} isMobile={isMobile} />
      </DndContext>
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
        <Card>
          <Tabs items={tabItems} />
        </Card>
        <TaskDetail taskId={selectedTaskId} onClose={() => setSelectedTaskId(null)} />
      </div>
    </Spin>
  );
};

export default ProjectDetail;
