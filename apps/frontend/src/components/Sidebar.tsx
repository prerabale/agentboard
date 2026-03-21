import React, { useState } from 'react';
import { Layout, Menu, Button } from 'antd';
import { HomeOutlined, ProjectOutlined, RobotOutlined, MenuUnfoldOutlined, MenuFoldOutlined } from '@ant-design/icons';
import { useNavigate, useLocation } from 'react-router-dom';

const { Sider } = Layout;

interface SidebarProps {
  isMobile?: boolean;
}

const Sidebar: React.FC<SidebarProps> = ({ isMobile = false }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(isMobile);

  const selectedKey = location.pathname;

  const items = [
    { key: '/', icon: <HomeOutlined />, label: '首页' },
    { key: '/projects', icon: <ProjectOutlined />, label: '项目列表' },
    { key: '/agents', icon: <RobotOutlined />, label: 'Agent 监控' },
  ];

  const handleMenuClick = ({ key }: { key: string }) => {
    navigate(key);
    if (isMobile) {
      setCollapsed(true);
    }
  };

  return (
    <>
      {/* Mobile hamburger menu button */}
      {collapsed && (
        <Button
          type="text"
          icon={<MenuUnfoldOutlined />}
          onClick={() => setCollapsed(false)}
          className="mobile-menu-btn"
          style={{ fontSize: 20 }}
        />
      )}
      
      <Sider
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        trigger={null}
        breakpoint="lg"
        collapsedWidth={0}
        width={200}
        style={{
          background: '#fff',
          position: isMobile ? 'fixed' : 'relative',
          height: isMobile ? '100vh' : 'auto',
          zIndex: isMobile ? 1000 : 1,
          left: 0,
          top: 0,
        }}
        className="app-sidebar"
      >
        <div style={{ padding: '16px', fontSize: '16px', fontWeight: 'bold', textAlign: 'center' }}>
          {!collapsed && '🦐 任务可视化'}
          {collapsed && <MenuFoldOutlined onClick={() => setCollapsed(false)} style={{ cursor: 'pointer' }} />}
        </div>
        <Menu
          mode="inline"
          selectedKeys={[selectedKey]}
          style={{ height: '100%', borderRight: 0 }}
          items={items}
          onClick={handleMenuClick}
        />
      </Sider>

      {/* Mobile overlay backdrop */}
      {isMobile && !collapsed && (
        <div
          className="sidebar-backdrop"
          onClick={() => setCollapsed(true)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.45)',
            zIndex: 999,
          }}
        />
      )}
    </>
  );
};

export default Sidebar;
