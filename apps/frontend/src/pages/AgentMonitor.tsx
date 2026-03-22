import React, { useEffect, useState, useCallback } from 'react';
import {
  Row,
  Col,
  Card,
  Spin,
  Tag,
  Badge,
  Collapse,
  Button,
  Modal,
  Typography,
  Space,
  Tooltip,
  Empty,
} from 'antd';
import {
  RobotOutlined,
  ClockCircleOutlined,
  ThunderboltOutlined,
  DesktopOutlined,
} from '@ant-design/icons';
import { useAgentStore } from '../stores/agentStore';
import { useNavigate } from 'react-router-dom';
import { agentApi } from '../services/api';
import type { Agent } from '../types';

const { Title, Text } = Typography;

const { Panel } = Collapse;

/** 状态颜色映射 */
const statusColor: Record<Agent['status'], string> = {
  busy: '#3b82f6',
  idle: '#22c55e',
  subagent: '#f59e0b',
  offline: '#94a3b8',
};

/** 状态文字映射 */
const statusText: Record<Agent['status'], string> = {
  busy: '忙碌中',
  idle: '空闲',
  subagent: '子代理',
  offline: '离线',
};

/** 将毫秒转为可读时长 */
function formatAge(ageMs: number): string {
  if (ageMs < 60_000) return `${Math.round(ageMs / 1000)}秒`;
  if (ageMs < 3_600_000) return `${Math.round(ageMs / 60_000)}分钟`;
  return `${Math.round(ageMs / 3_600_000)}小时`;
}

/** 单个 Agent 详情卡片（含活跃 Session 列表）*/
interface AgentPanelCardProps {
  agent: Agent;
  onViewTimeline?: (agentId: string, sessionId: string) => void;
}

interface Session {
  sessionId: string;
  key: string;
  ageMs: number;
  totalTokens: number;
  updatedAt: string;
  label?: string;
}

const AgentPanelCard: React.FC<AgentPanelCardProps> = ({ agent, onViewTimeline }) => {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  const fetchSessions = useCallback(async () => {
    if (!open) return;
    setLoading(true);
    try {
      const data = await agentApi.sessions(agent.id) as unknown as { sessions?: Session[]; data?: Session[] };
      // data 可能是 sessions 数组或对象，兼容处理
      const list: Session[] = Array.isArray(data)
        ? data
        : (data as any)?.sessions
        ?? (data as any)?.data
        ?? [];
      setSessions(list);
    } catch {
      setSessions([]);
    } finally {
      setLoading(false);
    }
  }, [agent.id, open]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const handleOpen = () => {
    setOpen(true);
    fetchSessions();
  };

  return (
    <>
      <Card
        size="small"
        hoverable
        onClick={handleOpen}
        style={{
          borderTop: `3px solid ${statusColor[agent.status]}`,
          cursor: 'pointer',
        }}
      >
        <Space align="start" style={{ width: '100%' }} size="middle">
          {/* Agent 头像 */}
          <span style={{ fontSize: 36 }}>{agent.avatar}</span>

          {/* 基本信息 */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600, fontSize: 15 }}>{agent.name}</div>
            <div style={{ fontSize: 12, color: '#666' }}>{agent.role}</div>

            {/* 状态徽章 */}
            <div style={{ marginTop: 6 }}>
              <Tag
                style={{
                  background: statusColor[agent.status],
                  color: '#fff',
                  border: 'none',
                  fontSize: 11,
                }}
              >
                {statusText[agent.status]}
              </Tag>
              <span style={{ marginLeft: 8, fontSize: 11, color: '#999' }}>
                {agent.color}
              </span>
            </div>
          </div>

          {/* Session 数量指示 */}
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 20, fontWeight: 700, color: statusColor[agent.status] }}>
              {sessions.length || '–'}
            </div>
            <div style={{ fontSize: 10, color: '#999' }}>活跃会话</div>
          </div>
        </Space>
      </Card>

      {/* Session 列表弹窗 */}
      <Modal
        title={
          <Space>
            <span style={{ fontSize: 24 }}>{agent.avatar}</span>
            <span>
              {agent.name}
              <Tag
                style={{
                  marginLeft: 8,
                  background: statusColor[agent.status],
                  color: '#fff',
                  border: 'none',
                }}
              >
                {statusText[agent.status]}
              </Tag>
            </span>
          </Space>
        }
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
        width={600}
      >
        <Spin spinning={loading}>
          {sessions.length === 0 ? (
            <Empty description="暂无活跃会话" style={{ margin: '24px 0' }} />
          ) : (
            <Collapse defaultActiveKey={[]} ghost>
              {sessions.map((session) => (
                <Panel
                  key={session.sessionId}
                  header={
                    <Space>
                      <DesktopOutlined />
                      <Text code style={{ fontSize: 11 }}>
                        {session.sessionId}
                      </Text>
                      {session.label && (
                        <Tag style={{ fontSize: 11 }}>{session.label}</Tag>
                      )}
                      <span style={{ fontSize: 11, color: '#888' }}>
                        <ClockCircleOutlined style={{ marginRight: 4 }} />
                        {formatAge(session.ageMs)}
                      </span>
                      {session.totalTokens > 0 && (
                        <span style={{ fontSize: 11, color: '#888' }}>
                          <ThunderboltOutlined style={{ marginRight: 4 }} />
                          {(session.totalTokens / 1000).toFixed(1)}k tokens
                        </span>
                      )}
                    </Space>
                  }
                >
                  <Space direction="vertical" style={{ width: '100%' }} size="small">
                    <div style={{ fontSize: 12, color: '#666' }}>
                      <strong>Session ID:</strong>{' '}
                      <Text copyable style={{ fontSize: 11 }}>
                        {session.sessionId}
                      </Text>
                    </div>
                    {session.key && (
                      <div style={{ fontSize: 12, color: '#666' }}>
                        <strong>Key:</strong> {session.key}
                      </div>
                    )}
                    <div style={{ fontSize: 12, color: '#666' }}>
                      <strong>最后活跃:</strong>{' '}
                      {new Date(session.updatedAt).toLocaleString()}
                    </div>
                    {onViewTimeline && (
                      <Button
                        type="link"
                        size="small"
                        onClick={() => onViewTimeline(agent.id, session.sessionId)}
                        style={{ padding: 0 }}
                      >
                        查看执行过程 →
                      </Button>
                    )}
                  </Space>
                </Panel>
              ))}
            </Collapse>
          )}
        </Spin>
      </Modal>
    </>
  );
};

interface AgentMonitorProps {
  isMobile?: boolean;
}

/** 全局 Agent 监控视图 */
const AgentMonitor: React.FC<AgentMonitorProps> = ({ isMobile = false }) => {
  const agents = useAgentStore((s) => s.agents);
  const loading = useAgentStore((s) => s.loading);
  const fetchAgentStatus = useAgentStore((s) => s.fetchAgentStatus);
  const navigate = useNavigate();

  // 轮询 Agent 状态（每 30s）
  useEffect(() => {
    fetchAgentStatus();
    const interval = setInterval(fetchAgentStatus, 30_000);
    return () => clearInterval(interval);
  }, [fetchAgentStatus]);

  const handleViewTimeline = (agentId: string, sessionId: string) => {
    navigate(`/agents/${agentId}?sessionId=${sessionId}`);
  };

  // 按状态分组展示
  const busyAgents = agents.filter((a) => a.status === 'busy');
  const idleAgents = agents.filter((a) => a.status === 'idle');
  const subagentAgents = agents.filter((a) => a.status === 'subagent');
  const offlineAgents = agents.filter((a) => a.status === 'offline');

  const colSpan = isMobile ? 24 : 8;

  const AgentSection: React.FC<{
    title: string;
    color: string;
    badgeStatus: 'processing' | 'success' | 'warning' | 'default';
    agents: Agent[];
  }> = ({ title, color, badgeStatus, agents: sectionAgents }) =>
    sectionAgents.length === 0 ? null : (
      <div style={{ marginBottom: 24 }}>
        <Space style={{ marginBottom: 12 }}>
          <Badge status={badgeStatus as any} />
          <span style={{ fontWeight: 600, fontSize: 14 }}>
            {title}
            <Tag style={{ marginLeft: 8, background: color, color: '#fff', border: 'none' }}>
              {sectionAgents.length}
            </Tag>
          </span>
        </Space>
        <Row gutter={[12, 12]}>
          {sectionAgents.map((agent) => (
            <Col span={colSpan} key={agent.id}>
              <AgentPanelCard
                agent={agent}
                onViewTimeline={handleViewTimeline}
              />
            </Col>
          ))}
        </Row>
      </div>
    );

  return (
    <Card
      title={
        <Space>
          <RobotOutlined />
          <span>Agent 监控面板</span>
          <Tooltip title="每 30 秒自动刷新">
            <Tag style={{ cursor: 'pointer' }}>自动刷新</Tag>
          </Tooltip>
        </Space>
      }
      extra={
        <Button onClick={fetchAgentStatus} loading={loading} size="small">
          刷新
        </Button>
      }
    >
      <Spin spinning={loading}>
        {agents.length === 0 && !loading ? (
          <Empty description="暂未发现 Agent，请确认 Backend 服务已启动" />
        ) : (
          <>
            <AgentSection
              title="🟢 忙碌中"
              color="#3b82f6"
              badgeStatus="processing"
              agents={busyAgents}
            />
            <AgentSection
              title="🟡 空闲"
              color="#22c55e"
              badgeStatus="success"
              agents={idleAgents}
            />
            <AgentSection
              title="🔵 子代理"
              color="#f59e0b"
              badgeStatus="warning"
              agents={subagentAgents}
            />
            <AgentSection
              title="⚪ 离线"
              color="#94a3b8"
              badgeStatus="default"
              agents={offlineAgents}
            />
          </>
        )}
      </Spin>
    </Card>
  );
};

export default AgentMonitor;
