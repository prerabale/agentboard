import React from 'react';
import { Card, Tag, Badge } from 'antd';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Task } from '../types';
import { useTaskStore } from '../stores/taskStore';
import { useAgentStore } from '../stores/agentStore';

const priorityColor: Record<Task['priority'], string> = {
  high: 'red',
  medium: 'orange',
  low: 'green',
};

const statusLabel: Record<Task['agentWorkStatus'], string> = {
  not_started: '未开始',
  dispatching: '派发中',
  in_progress: '进行中',
  completed: '已完成',
  exception: '异常',
};

const statusColor: Record<Task['agentWorkStatus'], string> = {
  not_started: 'default',
  dispatching: 'processing',
  in_progress: 'warning',
  completed: 'success',
  exception: 'error',
};

interface TaskCardProps {
  task: Task;
  isMobile?: boolean;
}

const TaskCard: React.FC<TaskCardProps> = ({ task, isMobile = false }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: task.id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    cursor: isMobile ? 'pointer' : 'grab',
    marginBottom: isMobile ? 12 : 8,
  };

  const setSelectedTask = useTaskStore((s) => s.setSelectedTask);
  const agents = useAgentStore((s) => s.agents);
  const agent = agents.find((a) => a.id === task.agentId);

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <Card
        size="small"
        hoverable={!isMobile}
        onClick={() => setSelectedTask(task.id)}
        style={{ borderLeft: `3px solid ${agent?.color || '#ccc'}` }}
      >
        <div style={{ fontWeight: 500, marginBottom: 8 }}>{task.title}</div>
        <div style={{ fontSize: 12, color: '#666', marginBottom: 8 }}>
          {task.description.slice(0, 60)}
          {task.description.length > 60 ? '...' : ''}
        </div>
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          <Tag color={priorityColor[task.priority]}>
            {task.priority === 'high' ? '高' : task.priority === 'medium' ? '中' : '低'}
          </Tag>
          <Badge status={statusColor[task.agentWorkStatus] as any} text={statusLabel[task.agentWorkStatus]} />
        </div>
        {agent && (
          <div style={{ marginTop: 8, fontSize: 12, color: agent.color }}>
            {agent.avatar} {agent.name}
          </div>
        )}
      </Card>
    </div>
  );
};

export default TaskCard;
