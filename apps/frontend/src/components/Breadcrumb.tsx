import React from 'react';
import { Breadcrumb } from 'antd';
import { Link, useLocation } from 'react-router-dom';

const BreadcrumbNav: React.FC = () => {
  const location = useLocation();
  const paths = location.pathname.split('/').filter(Boolean);

  const items = [
    { title: <Link to="/">首页</Link> },
    ...paths.map((p) => ({
      title: p === 'projects' ? '项目列表' : p === 'agents' ? 'Agent 监控' : p,
    })),
  ];

  return <Breadcrumb style={{ margin: '16px 0' }} items={items} />;
};

export default BreadcrumbNav;
