import React, { useState } from 'react';
import { Modal, Descriptions, Tag, Button, message } from 'antd';
import { useTaskStore } from '../stores/taskStore';
import { useAgentStore } from '../stores/agentStore';
import DispatchModal from '../components/DispatchModal';

const priorityLabel = { high: '高', medium: '中', low: '低' };
const statusLabel: Record<string, string> = {
  not_started: '未开始',
  dispatching: '派发中',
  in_progress: '进行中',
  completed: '已完成',
  exception: '异常',
};

interface TaskDetailProps {
  taskId: string | null;
  onClose: () => void;
}

const TaskDetail: React.FC<TaskDetailProps> = ({ taskId, onClose }) => {
  const tasks = useTaskStore((s) => s.tasks);
  const agents = useAgentStore((s) => s.agents);
  const dispatchTask = useTaskStore((s) => s.dispatchTask);
  
  const [showDispatchModal, setShowDispatchModal] = useState(false);
  const [dispatchLoading, setDispatchLoading] = useState(false);

  const task = tasks.find((t) => t.id === taskId);
  if (!task) return null;

  const agent = agents.find((a) => a.id === task.agentId);

  const handleDispatchClick = () => {
    setShowDispatchModal(true);
  };

  const handleConfirmDispatch = async (agentId: string) => {
    setDispatchLoading(true);
    try {
      await dispatchTask(task.id, agentId);
      message.success('任务派发成功');
      setShowDispatchModal(false);
    } catch (error: any) {
      message.error('派发失败：' + (error.message || '未知错误'));
    } finally {
      setDispatchLoading(false);
    }
  };

  return (
    <Modal
      title={`任务详情：${task.title}`}
      open={!!taskId}
      onCancel={onClose}
      footer={[
        <Button key="close" onClick={onClose}>
          关闭
        </Button>,
        task.agentWorkStatus === 'not_started' && (
          <Button key="dispatch" type="primary" onClick={handleDispatchClick}>
            派发任务
          </Button>
        ),
      ]}
      width={600}
    >
      <Descriptions column={2} bordered size="small">
        <Descriptions.Item label="任务ID">{task.id}</Descriptions.Item>
        <Descriptions.Item label="优先级">
          <Tag color={task.priority === 'high' ? 'red' : task.priority === 'medium' ? 'orange' : 'green'}>
            {priorityLabel[task.priority]}
          </Tag>
        </Descriptions.Item>
        <Descriptions.Item label="状态" span={2}>
          <Tag>{statusLabel[task.agentWorkStatus]}</Tag>
        </Descriptions.Item>
        <Descriptions.Item label="负责人">{task.assignee}</Descriptions.Item>
        <Descriptions.Item label="Agent">
          {agent ? (
            <span style={{ color: agent.color }}>
              {agent.avatar} {agent.name}
            </span>
          ) : (
            '未分配'
          )}
        </Descriptions.Item>
        <Descriptions.Item label="描述" span={2}>
          {task.description}
        </Descriptions.Item>
      </Descriptions>
      
      <DispatchModal
        task={task}
        open={showDispatchModal}
        onClose={() => setShowDispatchModal(false)}
        onConfirm={handleConfirmDispatch}
        confirmLoading={dispatchLoading}
      />
    </Modal>
  );
};

export default TaskDetail;
