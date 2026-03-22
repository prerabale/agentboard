import React, { useEffect, useState } from 'react';
import { Modal, Button, Space } from 'antd';
import type { RegisterSWProps } from 'virtual:pwa-register';

type UpdateSWType = (reloadPage?: boolean) => Promise<void>;

/**
 * PWA Service Worker 更新提示
 * 当有新版本可用时提示用户刷新
 */
const PWAUpdatePrompt: React.FC<{ onSkip?: () => void }> = ({ onSkip }) => {
  const [needRefresh, setNeedRefresh] = useState<{
    updateSW: UpdateSWType;
  } | null>(null);

  useEffect(() => {
    // 动态导入以避免 SSR 问题
    import('virtual:pwa-register').then((mod) => {
      if (!mod) return;

      const updateSW: UpdateSWType = (reloadPage = true) => {
        return mod.registerSW({
          onNeedRefresh: () => {
            setNeedRefresh({ updateSW });
          },
          onOfflineReady: () => {
            console.log('[PWA] App ready to work offline');
          },
          onRegistered: (registration) => {
            console.log('[PWA] SW registered:', registration);
          },
          onRegisterError: (err) => {
            console.warn('[PWA] SW registration error:', err);
          },
        }).updateServiceWorker?.(reloadPage);
      };

      // Auto-update check
      const interval = setInterval(() => {
        updateSW(false);
      }, 60 * 1000); // Check every minute

      return () => clearInterval(interval);
    }).catch(() => {
      // PWA register not available in dev mode
    });
  }, []);

  if (!needRefresh) return null;

  return (
    <Modal
      title="🚀 发现新版本"
      open
      closable={false}
      maskClosable={false}
      onCancel={() => setNeedRefresh(null)}
      footer={
        <Space>
          <Button
            onClick={() => {
              setNeedRefresh(null);
              onSkip?.();
            }}
          >
            稍后
          </Button>
          <Button
            type="primary"
            onClick={() => {
              needRefresh.updateSW(true);
              setNeedRefresh(null);
            }}
          >
            立即更新
          </Button>
        </Space>
      }
    >
      <p>有新的版本可用，刷新页面以获取最新功能。</p>
    </Modal>
  );
};

export default PWAUpdatePrompt;
