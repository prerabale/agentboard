import React, { useEffect } from 'react';
import { Card, Typography, Spin } from 'antd';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import TurnTimeline from '../components/TurnTimeline';
import { useAgentStore } from '../stores/agentStore';

const { Title } = Typography;

const AgentSessionDetail: React.FC = () => {
  const { agentId } = useParams<{ agentId: string }>();
  const navigate = useNavigate();
  const agents = useAgentStore((s) => s.agents);
  const currentSessionTurns = useAgentStore((s) => s.currentSessionTurns);
  const currentAgentId = useAgentStore((s) => s.currentSessionAgentId);
  const loading = useAgentStore((s) => s.loading);
  const fetchAgentStatus = useAgentStore((s) => s.fetchAgentStatus);

  useEffect(() => {
    fetchAgentStatus();
  }, [fetchAgentStatus]);

  const agent = agents.find((a) => a.id === agentId);
  const isCurrentAgent = currentAgentId === agentId;

  return (
    <Spin spinning={loading}>
      <div>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/agents')} style={{ marginBottom: 16 }}>
          返回 Agent 列表
        </Button>
        <Card>
          <Title level={4}>
            {agent?.avatar} {agent?.name} - 执行过程
          </Title>
          {agent && (
            <div style={{ color: agent.color, marginBottom: 16 }}>
              角色: {agent.role} | 状态: {agent.status}
            </div>
          )}
          {isCurrentAgent && currentSessionTurns.length > 0 ? (
            <TurnTimeline turns={currentSessionTurns} />
          ) : (
            <Card type="inner" style={{ textAlign: 'center', color: '#999' }}>
              暂无执行记录
            </Card>
          )}
        </Card>
      </div>
    </Spin>
  );
};

export default AgentSessionDetail;
