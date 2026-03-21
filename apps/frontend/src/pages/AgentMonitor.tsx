import React, { useEffect } from 'react';
import { Row, Col, Card, Spin } from 'antd';
import AgentStatusCard from '../components/AgentStatusCard';
import { useAgentStore } from '../stores/agentStore';
import { useNavigate } from 'react-router-dom';

interface AgentMonitorProps {
  isMobile?: boolean;
}

const AgentMonitor: React.FC<AgentMonitorProps> = ({ isMobile = false }) => {
  const agents = useAgentStore((s) => s.agents);
  const loading = useAgentStore((s) => s.loading);
  const fetchAgentStatus = useAgentStore((s) => s.fetchAgentStatus);
  const navigate = useNavigate();

  useEffect(() => {
    fetchAgentStatus();
  }, [fetchAgentStatus]);

  const agentColSpan = isMobile ? 24 : 8;

  return (
    <Card title={isMobile ? undefined : "Agent 监控面板"}>
      <Spin spinning={loading}>
        <Row gutter={[16, 16]}>
          {agents.map((agent) => (
            <Col span={agentColSpan} key={agent.id}>
              <AgentStatusCard
                agent={agent}
                onClick={() => navigate(`/agents/${agent.id}`)}
              />
            </Col>
          ))}
        </Row>
      </Spin>
    </Card>
  );
};

export default AgentMonitor;
