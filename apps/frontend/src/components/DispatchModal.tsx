import React from 'react';
import { Modal, Select, message } from 'antd';
import type { Task } from '../types';
import { useAgentStore } from '../stores/agentStore';
import { taskApi } from '../services/api';

interface DispatchModalProps {
  task: Task | null;
  open: boolean;
  onClose: () => void;
  onConfirm?: (agentId: string) => void;
  confirmLoading?: boolean;
}

const DispatchModal: React.FC<DispatchModalProps> = ({ 
  task, 
  open, 
  onClose, 
  onConfirm,
  confirmLoading: externalLoading 
}) => {
  const agents = useAgentStore((s) => s.agents);
  const [selectedAgentId, setSelectedAgentId] = React.useState<string | null>(null);
  const [internalLoading, setInternalLoading] = React.useState(false);
  
  const loading = externalLoading ?? internalLoading;

  if (!task) return null;

  const handleDispatch = async () => {
    if (!selectedAgentId) {
      message.warning('请选择一个 Agent');
      return;
    }
    
    // 如果外部提供了 onConfirm，使用外部的回调
    if (onConfirm) {
      await onConfirm(selectedAgentId);
      setSelectedAgentId(null);
      return;
    }
    
    // 否则使用内部默认逻辑（向后兼容）
    setInternalLoading(true);
    try {
      await taskApi.dispatch(task.id, selectedAgentId);
      message.success('任务派发成功');
      setSelectedAgentId(null);
      onClose();
    } catch (error: any) {
      message.error('派发失败：' + (error.message || '未知错误'));
    } finally {
      setInternalLoading(false);
    }
  };

  return (
    <Modal
      title={`派发任务：${task.title}`}
      open={open}
      onOk={handleDispatch}
      onCancel={onClose}
      okText="确认派发"
      cancelText="取消"
      confirmLoading={loading}
    >
      <div style={{ marginBottom: 16 }}>
        <p style={{ fontSize: 13, color: '#666' }}>
          {task.description}
        </p>
      </div>
      <div>
        <label style={{ display: 'block', marginBottom: 8, fontWeight: 500 }}>
          选择 Agent
        </label>
        <Select
          placeholder="请选择"
          style={{ width: '100%' }}
          value={selectedAgentId}
          onChange={setSelectedAgentId}
          options={agents.map((a) => ({
            value: a.id,
            label: (
              <span>
                {a.avatar} {a.name} ({a.role})
              </span>
            ),
          }))}
        />
      </div>
    </Modal>
  );
};

export default DispatchModal;
