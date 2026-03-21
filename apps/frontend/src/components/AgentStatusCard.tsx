import React from 'react';
import { Card, Badge, Tag } from 'antd';
import type { Agent } from '../types';

const statusConfig: Record<Agent['status'], { color: string; text: string }> = {
  busy: { color: 'processing', text: '忙碌中' },
  idle: { color: 'success', text: '空闲' },
  subagent: { color: 'warning', text: '子代理' },
  offline: { color: 'default', text: '离线' },
};

interface AgentStatusCardProps {
  agent: Agent;
  onClick?: () => void;
}

const AgentStatusCard: React.FC<AgentStatusCardProps> = ({ agent, onClick }) => {
  const config = statusConfig[agent.status];

  return (
    <Card
      hoverable
      onClick={onClick}
      style={{ borderTop: `3px solid ${agent.color}` }}
      size="small"
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span style={{ fontSize: 32 }}>{agent.avatar}</span>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 600, fontSize: 16 }}>{agent.name}</div>
          <div style={{ fontSize: 12, color: '#666' }}>{agent.role}</div>
          <div style={{ marginTop: 4 }}>
            <Badge status={config.color as any} text={config.text} />
          </div>
        </div>
      </div>
      <div style={{ marginTop: 8 }}>
        <Tag style={{ background: agent.color, color: '#fff', border: 'none' }}>
          {agent.color}
        </Tag>
      </div>
    </Card>
  );
};

export default AgentStatusCard;
