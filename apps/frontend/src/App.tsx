import React, { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from 'antd';
import Sidebar from './components/Sidebar';
import BreadcrumbNav from './components/Breadcrumb';
import ProjectList from './pages/ProjectList';
import ProjectDetail from './pages/ProjectDetail';
import AgentMonitor from './pages/AgentMonitor';
import AgentSessionDetail from './pages/AgentSessionDetail';
import { createSSEConnection } from './services/sse';
import './App.css';

const { Header, Content } = Layout;

export const MOBILE_BREAKPOINT = 768;

export const useIsMobile = () => {
  const [isMobile, setIsMobile] = useState(window.innerWidth < MOBILE_BREAKPOINT);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return isMobile;
};

const Home: React.FC = () => (
  <div style={{ textAlign: 'center', padding: '50px 0' }}>
    <h1>🦐 可视化任务管理系统</h1>
    <p>管理你的项目和 Agent 任务</p>
  </div>
);

const App: React.FC = () => {
  const isMobile = useIsMobile();

  useEffect(() => {
    // 启动 SSE 连接
    const es = createSSEConnection();
    
    return () => {
      es.close();
    };
  }, []);

  return (
    <BrowserRouter>
      <Layout style={{ minHeight: '100vh' }}>
        <Sidebar isMobile={isMobile} />
        <Layout>
          <Header style={{ background: '#fff', padding: '0 24px', marginLeft: isMobile ? 0 : 200 }}>
            <BreadcrumbNav />
          </Header>
          <Content style={{ padding: isMobile ? 16 : 24, marginLeft: isMobile ? 0 : 200 }}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/projects" element={<ProjectList isMobile={isMobile} />} />
              <Route path="/projects/:projectId" element={<ProjectDetail isMobile={isMobile} />} />
              <Route path="/agents" element={<AgentMonitor isMobile={isMobile} />} />
              <Route path="/agents/:agentId" element={<AgentSessionDetail />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Content>
        </Layout>
      </Layout>
    </BrowserRouter>
  );
};

export default App;
