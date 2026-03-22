import React, { useEffect, useState, useCallback } from 'react';
import {
  Row, Col, Card, Spin, Tag, Badge, Tabs, Typography, Space,
  Button, Tooltip, Progress, Empty, Drawer, List
} from 'antd';
import {
  RobotOutlined, MessageOutlined, ClockCircleOutlined,
  GlobalOutlined, DisconnectOutlined,
  ReloadOutlined, CheckCircleFilled
} from '@ant-design/icons';
import axios from 'axios';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import './Dashboard.css';
import { registerDashboardCallbacks } from '../services/dashboardEvents';

dayjs.extend(relativeTime);

const { Title, Text } = Typography;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type AgentStatus = 'available' | 'idle' | 'busy' | 'offline';

interface AgentInfo {
  id: string;
  name: string;
  role: string;
  avatar: string;
  color: string;
  status: AgentStatus;
  emoji: string;
  label: string;
  sessionCount: number;
  activeSessionCount: number;
  lastChannel: string | null;
  updatedAt: number | null;
  sessionKey: string | null;
  currentTask?: string;
  currentTaskId?: string;
}

interface SessionInfo {
  sessionKey: string;
  sessionId: string;
  updatedAt: number;
  status: 'active' | 'idle' | 'archived';
  lastChannel: string;
  originLabel: string;
  sessionFile: string;
  summary?: string;
}

interface DashboardOverview {
  gateway: {
    ok: boolean;
    uptime: number | null;
    connectedClients: number | null;
    channels: Record<string, string> | null;
  };
  agents: AgentInfo[];
  stats: {
    totalSessions: number;
    totalAgents: number;
    activeSessions: number;
    activeChannels: number;
    topChannels: { name: string; count: number }[];
    topAgents: { id: string; sessionCount: number }[];
  };
  lastUpdated: number;
}

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 10000,
});

async function fetchDashboardOverview(): Promise<DashboardOverview> {
  const r = await client.get<{ data: DashboardOverview }>('/dashboard/overview');
  return r.data.data as DashboardOverview;
}

async function fetchAgentSessions(agentId: string): Promise<{ all: SessionInfo[]; active: SessionInfo[]; history: SessionInfo[] }> {
  const r = await client.get<{ data: { all: SessionInfo[]; active: SessionInfo[]; history: SessionInfo[] } }>(
    `/agents/${agentId}/sessions`
  );
  return r.data.data as { all: SessionInfo[]; active: SessionInfo[]; history: SessionInfo[] };
}

// ---------------------------------------------------------------------------
// Formatters
// ---------------------------------------------------------------------------

const STATUS_CONFIG: Record<AgentStatus, { emoji: string; color: string; bgClass: string; tagColor: string }> = {
  available: { emoji: '🟢', color: '#22c55e', bgClass: 'agent-card-available', tagColor: '#22c55e' },
  idle:      { emoji: '🟡', color: '#eab308', bgClass: 'agent-card-idle',     tagColor: '#eab308' },
  busy:      { emoji: '🔵', color: '#3b82f6', bgClass: 'agent-card-busy',     tagColor: '#3b82f6' },
  offline:   { emoji: '⚪', color: '#94a3b8', bgClass: 'agent-card-offline',  tagColor: '#94a3b8' },
};

function formatAge(ts: number | null): string {
  if (!ts) return '无记录';
  return dayjs(ts).fromNow();
}

function formatDuration(startTs: number, endTs?: number): string {
  const end = endTs ?? Date.now();
  const diffMs = end - startTs;
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return '不到1分钟';
  if (min < 60) return `${min}分钟`;
  const hr = Math.floor(min / 60);
  return `${hr}小时${min % 60 > 0 ? (min % 60) + '分钟' : ''}`;
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

/** 4-digit color progress ring */
const MiniRing: React.FC<{ value: number; total: number; color: string; size?: number }> =
  ({ value, total, color, size = 56 }) => {
    const pct = total > 0 ? Math.min((value / total) * 100, 100) : 0;
    return (
      <Progress
        type="circle"
        percent={pct}
        size={size}
        strokeColor={color}
        trailColor="rgba(255,255,255,0.2)"
        format={() => (
          <span style={{ fontSize: 13, fontWeight: 700, color }}>
            {value}
          </span>
        )}
      />
    );
  };

/** System overview metric card */
const MetricCard: React.FC<{
  title: string;
  value: number | string;
  sub?: string;
  icon: React.ReactNode;
  accentColor: string;
  ringValue?: number;
  ringTotal?: number;
  extra?: React.ReactNode;
}> = ({ title, value, sub, icon, accentColor, ringValue, ringTotal, extra }) => (
  <Card className="metric-card" styles={{ body: { padding: '20px 24px' } }}>
    <Space align="start" style={{ width: '100%', justifyContent: 'space-between' }}>
      <div>
        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.6)', marginBottom: 6, fontWeight: 500 }}>
          {title}
        </div>
        <div style={{ fontSize: 32, fontWeight: 800, color: '#fff', lineHeight: 1 }}>
          {value}
        </div>
        {sub && (
          <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)', marginTop: 4 }}>
            {sub}
          </div>
        )}
        {extra}
      </div>
      <div style={{ textAlign: 'center' }}>
        <div style={{ color: accentColor, fontSize: 24, marginBottom: 4 }}>{icon}</div>
        {ringValue !== undefined && ringTotal !== undefined ? (
          <MiniRing value={ringValue} total={ringTotal} color={accentColor} />
        ) : null}
      </div>
    </Space>
  </Card>
);

/** Top agents ranking bar */
const TopAgentsCard: React.FC<{ topAgents: { id: string; sessionCount: number }[]; agents: AgentInfo[] }> =
  ({ topAgents, agents }) => {
    const max = topAgents[0]?.sessionCount || 1;
    const getName = (id: string) => agents.find(a => a.id === id)?.name ?? id;

    return (
      <Card className="top-agents-card" styles={{ body: { padding: '16px 20px' } }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.7)', marginBottom: 12 }}>
          Top Agents · 活跃排名
        </div>
        {topAgents.length === 0 ? (
          <Empty description="暂无数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        ) : (
          <Space direction="vertical" style={{ width: '100%' }} size={8}>
            {topAgents.map((t, i) => {
              const pct = Math.round((t.sessionCount / max) * 100);
              const agent = agents.find(a => a.id === t.id);
              return (
                <div key={t.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                    <Space size={4}>
                      <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.4)' }}>#{i + 1}</span>
                      <span style={{ fontSize: 12, color: '#fff' }}>{agent?.avatar} {getName(t.id)}</span>
                    </Space>
                    <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)' }}>{t.sessionCount} sessions</span>
                  </div>
                  <Progress
                    percent={pct}
                    showInfo={false}
                    strokeColor={agent?.status === 'offline' ? '#475569' : '#3b82f6'}
                    trailColor="rgba(255,255,255,0.1)"
                    size="small"
                  />
                </div>
              );
            })}
          </Space>
        )}
      </Card>
    );
  };

/** System health card */
const SystemHealthCard: React.FC<{ agents: AgentInfo[] }> = ({ agents }) => {
  const online = agents.filter(a => a.status !== 'offline').length;
  const offline = agents.filter(a => a.status === 'offline').length;
  const total = agents.length;
  const onlinePct = total > 0 ? Math.round((online / total) * 100) : 0;
  const healthColor = onlinePct >= 80 ? '#22c55e' : onlinePct >= 50 ? '#eab308' : '#ef4444';

  return (
    <Card className="health-card" styles={{ body: { padding: '16px 20px' } }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.7)', marginBottom: 12 }}>
        System Health · 系统健康
      </div>
      <Space align="center" style={{ width: '100%', justifyContent: 'space-around' }}>
        <MiniRing value={online} total={total} color={healthColor} size={64} />
        <Space direction="vertical" size={6}>
          <Space size={8}>
            <Badge color="#22c55e" />
            <Text style={{ fontSize: 12, color: 'rgba(255,255,255,0.7)' }}>在线</Text>
            <Text strong style={{ fontSize: 13, color: '#fff' }}>{online}</Text>
          </Space>
          <Space size={8}>
            <Badge color="#94a3b8" />
            <Text style={{ fontSize: 12, color: 'rgba(255,255,255,0.7)' }}>离线</Text>
            <Text strong style={{ fontSize: 13, color: '#fff' }}>{offline}</Text>
          </Space>
          <div style={{ marginTop: 4 }}>
            <Text style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)' }}>在线率</Text>
            <Text strong style={{ fontSize: 13, color: healthColor, marginLeft: 6 }}>{onlinePct}%</Text>
          </div>
        </Space>
      </Space>
    </Card>
  );
};

/** Single agent card */
const AgentCard: React.FC<{
  agent: AgentInfo;
  onClick: () => void;
}> = ({ agent, onClick }) => {
  const cfg = STATUS_CONFIG[agent.status] ?? STATUS_CONFIG.offline;
  const isOverloaded = agent.activeSessionCount >= 3;

  return (
    <Card
      className={`agent-dash-card ${cfg.bgClass}`}
      hoverable
      onClick={onClick}
      styles={{ body: { padding: '16px', cursor: 'pointer' } }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        {/* Avatar */}
        <span style={{ fontSize: 36 }}>{agent.avatar}</span>

        {/* Info */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Text strong style={{ fontSize: 15, color: '#1e293b' }}>{agent.name}</Text>
            {/* Status badge */}
            <Tag style={{ background: cfg.tagColor, color: '#fff', border: 'none', fontSize: 11, padding: '0 6px' }}>
              {cfg.emoji} {agent.label}
            </Tag>
            {/* Task count badge */}
            {agent.activeSessionCount > 0 && (
              <Tag
                color={isOverloaded ? 'error' : 'processing'}
                style={{ fontSize: 10, padding: '0 4px' }}
              >
                {agent.activeSessionCount} 任务
              </Tag>
            )}
          </div>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
            {agent.role || '—'}
          </div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 6 }}>
            <ClockCircleOutlined style={{ marginRight: 3 }} />
            {formatAge(agent.updatedAt)}
          </div>
        </div>
      </div>
    </Card>
  );
};

/** Session list item */
const SessionItem: React.FC<{
  session: SessionInfo;
  agentId: string;
}> = ({ session, agentId: _agentId }) => {
  const isActive = session.status === 'active';
  const duration = formatDuration(session.updatedAt);

  return (
    <List.Item
      className={`session-item ${isActive ? 'session-active' : 'session-history'}`}
      style={{
        padding: '12px 16px',
        borderRadius: 8,
        marginBottom: 8,
        border: isActive ? '1px solid rgba(59,130,246,0.3)' : '1px solid #e2e8f0',
        background: isActive ? 'rgba(59,130,246,0.08)' : '#f8fafc',
      }}
    >
      <div style={{ width: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <Badge status={isActive ? 'processing' : 'default'} />
          <Text style={{ fontSize: 13, fontWeight: 500 }}>{session.originLabel}</Text>
          {isActive && <Tag color="processing" style={{ fontSize: 10 }}>进行中</Tag>}
          {!isActive && <Tag style={{ fontSize: 10, background: '#e2e8f0', color: '#64748b', border: 'none' }}>历史</Tag>}
          <Text style={{ fontSize: 11, color: '#94a3b8', marginLeft: 'auto' }}>
            {dayjs(session.updatedAt).format('MM-DD HH:mm')}
          </Text>
        </div>
        <div style={{ fontSize: 11, color: '#64748b' }}>
          <Space size={12} wrap>
            <span>🔑 {session.sessionKey || session.sessionId.slice(0, 12)}</span>
            <span>⏱ {duration}</span>
            <span>📡 {session.lastChannel}</span>
          </Space>
        </div>
      </div>
    </List.Item>
  );
};

/** Agent detail drawer */
const AgentDetailDrawer: React.FC<{
  agent: AgentInfo | null;
  open: boolean;
  onClose: () => void;
}> = ({ agent, open, onClose }) => {
  const [sessions, setSessions] = useState<{ all: SessionInfo[]; active: SessionInfo[]; history: SessionInfo[] }>({
    all: [], active: [], history: []
  });
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('all');

  const loadSessions = useCallback(async () => {
    if (!agent) return;
    setLoading(true);
    try {
      const data = await fetchAgentSessions(agent.id);
      setSessions(data);
    } catch {
      setSessions({ all: [], active: [], history: [] });
    } finally {
      setLoading(false);
    }
  }, [agent]);

  useEffect(() => {
    if (open && agent) {
      loadSessions();
    }
  }, [open, agent, loadSessions]);

  if (!agent) return null;

  const cfg = STATUS_CONFIG[agent.status] ?? STATUS_CONFIG.offline;
  const tabSessions = activeTab === 'all' ? sessions.all
    : activeTab === 'active' ? sessions.active
    : sessions.history;

  return (
    <Drawer
      title={
        <Space>
          <span style={{ fontSize: 24 }}>{agent.avatar}</span>
          <div>
            <div style={{ fontWeight: 600 }}>{agent.name}</div>
            <Tag style={{ background: cfg.tagColor, color: '#fff', border: 'none', fontSize: 10, marginTop: 2 }}>
              {cfg.emoji} {agent.label}
            </Tag>
          </div>
        </Space>
      }
      placement="right"
      width={600}
      onClose={onClose}
      open={open}
      extra={
        <Space>
          <Tooltip title="刷新">
            <Button icon={<ReloadOutlined spin={loading} />} onClick={loadSessions} size="small" />
          </Tooltip>
        </Space>
      }
    >
      {/* Agent summary stats */}
      <div style={{ marginBottom: 16 }}>
        <Space size={16} wrap>
          <div>
            <Text type="secondary" style={{ fontSize: 11 }}>当前任务</Text>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{sessions.active.length}</div>
          </div>
          <div>
            <Text type="secondary" style={{ fontSize: 11 }}>总对话数</Text>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{sessions.all.length}</div>
          </div>
          <div>
            <Text type="secondary" style={{ fontSize: 11 }}>历史记录</Text>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{sessions.history.length}</div>
          </div>
          <div>
            <Text type="secondary" style={{ fontSize: 11 }}>最近活跃</Text>
            <div style={{ fontSize: 14, fontWeight: 600 }}>{formatAge(agent.updatedAt)}</div>
          </div>
        </Space>
      </div>

      {/* Tab filter */}
      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          { key: 'all', label: `全部(${sessions.all.length})` },
          { key: 'active', label: `进行中(${sessions.active.length})` },
          { key: 'history', label: `历史(${sessions.history.length})` },
        ]}
        style={{ marginBottom: 8 }}
      />

      {/* Session list */}
      <Spin spinning={loading}>
        {tabSessions.length === 0 ? (
          <Empty
            description="暂无对话记录"
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            style={{ margin: '32px 0' }}
          />
        ) : (
          tabSessions.map(session => (
            <SessionItem key={session.sessionId} session={session} agentId={agent.id} />
          ))
        )}
      </Spin>
    </Drawer>
  );
};

// ---------------------------------------------------------------------------
// Main Dashboard Page
// ---------------------------------------------------------------------------

const Dashboard: React.FC = () => {
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState(new Date());
  const [selectedAgent, setSelectedAgent] = useState<AgentInfo | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const loadOverview = useCallback(async () => {
    try {
      const data = await fetchDashboardOverview();
      setOverview(data);
      setLastRefresh(new Date());
    } catch (err) {
      console.error('[Dashboard] Failed to load overview:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  // SSE callbacks — update local state reactively
  const handleAgentUpdate = useCallback((data: { agentId: string; status: AgentStatus; emoji: string; label: string }) => {
    setOverview(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        agents: prev.agents.map(a =>
          a.id === data.agentId
            ? { ...a, status: data.status, emoji: data.emoji, label: data.label }
            : a
        ),
      };
    });
  }, []);

  const handleSessionNew = useCallback((agentId: string, _session: SessionInfo) => {
    setOverview(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        agents: prev.agents.map(a =>
          a.id === agentId
            ? { ...a, activeSessionCount: a.activeSessionCount + 1, sessionCount: a.sessionCount + 1 }
            : a
        ),
        stats: {
          ...prev.stats,
          activeSessions: prev.stats.activeSessions + 1,
          totalSessions: prev.stats.totalSessions + 1,
        },
      };
    });
  }, []);

  const handleSessionEnded = useCallback((agentId: string, _sessionId: string) => {
    setOverview(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        agents: prev.agents.map(a =>
          a.id === agentId && a.activeSessionCount > 0
            ? { ...a, activeSessionCount: a.activeSessionCount - 1 }
            : a
        ),
        stats: {
          ...prev.stats,
          activeSessions: Math.max(0, prev.stats.activeSessions - 1),
        },
      };
    });
  }, []);

  useEffect(() => {
    loadOverview();
    // Register SSE callbacks
    registerDashboardCallbacks(handleAgentUpdate, handleSessionNew, handleSessionEnded);

    // Poll every 30s
    const interval = setInterval(loadOverview, 30_000);
    return () => clearInterval(interval);
  }, [loadOverview, handleAgentUpdate, handleSessionNew, handleSessionEnded]);

  const handleAgentClick = (agent: AgentInfo) => {
    setSelectedAgent(agent);
    setDrawerOpen(true);
  };

  const handleDrawerClose = () => {
    setDrawerOpen(false);
    setSelectedAgent(null);
  };

  const gateway = overview?.gateway;
  const agents = overview?.agents ?? [];
  const stats = overview?.stats;

  return (
    <div className="dashboard-page">
      {/* Page header */}
      <div className="dashboard-header">
        <div>
          <Title level={4} style={{ margin: 0, color: '#fff' }}>
            🤖 全局 Agent 数据看板
          </Title>
          <Text style={{ fontSize: 12, color: 'rgba(255,255,255,0.5)' }}>
            实时 · 每30秒自动刷新 ·{' '}
            {lastRefresh.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </Text>
        </div>
        <Space>
          <Tooltip title="SSE 已接入">
            <div className="sse-indicator">
              <div className="sse-dot connected" />
              <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: 11 }}>实时</span>
            </div>
          </Tooltip>
          <Button
            icon={<ReloadOutlined />}
            onClick={loadOverview}
            loading={loading}
            size="small"
            style={{ background: 'rgba(255,255,255,0.1)', color: '#fff', border: 'none' }}
          >
            刷新
          </Button>
        </Space>
      </div>

      <Spin spinning={loading} tip="加载中...">
        {/* ── System Overview Cards ─────────────────────────────────── */}
        <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
          {/* Sessions */}
          <Col xs={24} sm={12} lg={6}>
            <MetricCard
              title="Sessions · 总对话数"
              value={stats?.totalSessions ?? '—'}
              sub={`进行中 ${stats?.activeSessions ?? 0}`}
              icon={<MessageOutlined />}
              accentColor="#3b82f6"
              ringValue={stats?.activeSessions ?? 0}
              ringTotal={stats?.totalSessions || 1}
            />
          </Col>
          {/* Channels */}
          <Col xs={24} sm={12} lg={6}>
            <MetricCard
              title="Channels · 活跃渠道"
              value={stats?.activeChannels ?? 0}
              sub={gateway?.channels ? Object.keys(gateway.channels).join(' · ') : '—'}
              icon={<GlobalOutlined />}
              accentColor="#8b5cf6"
              extra={
                gateway?.channels ? (
                  <div style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {Object.entries(gateway.channels).map(([k, v]) => (
                      <Tag key={k} style={{ fontSize: 10, background: 'rgba(255,255,255,0.15)', color: '#fff', border: 'none' }}>
                        {k}: {v}
                      </Tag>
                    ))}
                  </div>
                ) : null
              }
            />
          </Col>
          {/* Gateway status */}
          <Col xs={24} sm={12} lg={6}>
            <MetricCard
              title="Gateway · 网关状态"
              value={gateway?.ok ? '🟢 在线' : '⚠️ 离线'}
              sub={gateway?.uptime ? `运行 ${Math.floor((gateway.uptime as number) / 86400)}天` : '—'}
              icon={gateway?.ok ? <CheckCircleFilled /> : <DisconnectOutlined />}
              accentColor={gateway?.ok ? '#22c55e' : '#ef4444'}
              extra={
                gateway?.connectedClients ? (
                  <div style={{ marginTop: 6 }}>
                    <Text style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)' }}>
                      连接数: {gateway.connectedClients}
                    </Text>
                  </div>
                ) : null
              }
            />
          </Col>
          {/* Total Agents */}
          <Col xs={24} sm={12} lg={6}>
            <MetricCard
              title="Agents · 总计"
              value={stats?.totalAgents ?? 0}
              sub={`在线 ${agents.filter(a => a.status !== 'offline').length} · 离线 ${agents.filter(a => a.status === 'offline').length}`}
              icon={<RobotOutlined />}
              accentColor="#06b6d4"
              ringValue={agents.filter(a => a.status !== 'offline').length}
              ringTotal={stats?.totalAgents || 1}
            />
          </Col>
        </Row>

        {/* ── Top Agents + System Health row ─────────────────────────── */}
        <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
          <Col xs={24} lg={14}>
            <TopAgentsCard
              topAgents={stats?.topAgents ?? []}
              agents={agents}
            />
          </Col>
          <Col xs={24} lg={10}>
            <SystemHealthCard agents={agents} />
          </Col>
        </Row>

        {/* ── Agent Grid ─────────────────────────────────────────────── */}
        <div className="agent-grid-section">
          <div className="section-title">
            <RobotOutlined style={{ marginRight: 8 }} />
            Agent 全局视图 · {agents.length} 个 Agent
            <Badge
              count={agents.filter(a => a.status !== 'offline').length}
              style={{ marginLeft: 8, backgroundColor: '#22c55e' }}
              showZero
            />
          </div>

          {agents.length === 0 && !loading ? (
            <Empty description="暂未发现 Agent，请确认 Backend 和 Gateway 已启动" />
          ) : (
            <Row gutter={[12, 12]}>
              {agents.map(agent => (
                <Col xs={24} sm={12} lg={8} xl={6} key={agent.id}>
                  <AgentCard agent={agent} onClick={() => handleAgentClick(agent)} />
                </Col>
              ))}
            </Row>
          )}
        </div>
      </Spin>

      {/* ── Agent Detail Drawer ─────────────────────────────────────── */}
      <AgentDetailDrawer
        agent={selectedAgent}
        open={drawerOpen}
        onClose={handleDrawerClose}
      />
    </div>
  );
};

export default Dashboard;
