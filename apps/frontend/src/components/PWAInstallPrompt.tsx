import React from 'react';
import { Button, Card, Modal } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import { usePWAInstall } from '../hooks/usePWA';

const PWAInstallPrompt: React.FC = () => {
  const { isInstallable, isInstalled, install } = usePWAInstall();

  if (isInstalled) return null;

  const showInstallModal = () => {
    Modal.confirm({
      title: '安装应用到桌面',
      content: '点击"安装"将可视化任务管理系统添加到您的桌面，打开即用，无需重复访问。',
      okText: '安装',
      cancelText: '稍后',
      onOk: install,
      icon: <DownloadOutlined style={{ color: '#3b82f6' }} />,
    });
  };

  if (!isInstallable) return null;

  return (
    <div
      style={{
        position: 'fixed',
        bottom: 24,
        right: 24,
        zIndex: 1000,
      }}
    >
      <Card
        size="small"
        style={{ boxShadow: '0 4px 12px rgba(0,0,0,0.15)' }}
        bodyStyle={{ padding: 12 }}
      >
        <div style={{ fontSize: 13, marginBottom: 8, fontWeight: 500 }}>
          📦 安装应用到桌面
        </div>
        <Button
          type="primary"
          size="small"
          icon={<DownloadOutlined />}
          onClick={showInstallModal}
        >
          安装
        </Button>
      </Card>
    </div>
  );
};

export default PWAInstallPrompt;
