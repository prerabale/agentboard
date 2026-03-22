import React, { useEffect, useState } from 'react';
import { Table, Tag, Button, Card, Spin, Modal, Form, Input, message } from 'antd';
import { useNavigate } from 'react-router-dom';
import { useProjectStore } from '../stores/projectStore';
import { projectApi } from '../services/api';
import type { Project } from '../types';

interface ProjectListProps {
  isMobile?: boolean;
}

const ProjectList: React.FC<ProjectListProps> = ({ isMobile = false }) => {
  const navigate = useNavigate();
  const projects = useProjectStore((s) => s.projects);
  const loading = useProjectStore((s) => s.loading);
  const fetchProjects = useProjectStore((s) => s.fetchProjects);

  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form] = Form.useForm();

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  const handleCreate = async (values: { name: string; description?: string }) => {
    setSubmitting(true);
    try {
      await projectApi.create({ name: values.name });
      message.success('项目创建成功');
      setModalOpen(false);
      form.resetFields();
      fetchProjects();
    } catch {
      message.error('创建项目失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  const columns = [
    { title: '项目名', dataIndex: 'name', key: 'name' },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (s: Project['status']) => (
        <Tag color={s === 'active' ? 'green' : 'default'}>
          {s === 'active' ? '进行中' : '已归档'}
        </Tag>
      ),
    },
    { title: '创建时间', dataIndex: 'createdAt', key: 'createdAt', render: (t: string) => new Date(t).toLocaleString() },
    {
      title: '操作',
      key: 'action',
      render: (_: unknown, record: Project) => (
        <Button type="link" onClick={() => navigate(`/projects/${record.id}`)}>
          查看详情
        </Button>
      ),
    },
  ];

  return (
    <>
      <Card
        title={isMobile ? undefined : "项目列表"}
        extra={
          <Button type="primary" onClick={() => setModalOpen(true)}>
            新建项目
          </Button>
        }
        style={{ marginBottom: isMobile ? 0 : undefined }}
      >
        <Spin spinning={loading}>
          {isMobile ? (
            <div>
              {projects.map((project) => (
                <Card
                  key={project.id}
                  size="small"
                  hoverable
                  style={{ marginBottom: 12 }}
                  onClick={() => navigate(`/projects/${project.id}`)}
                  title={project.name}
                >
                  <div style={{ marginBottom: 8 }}>
                    <Tag color={project.status === 'active' ? 'green' : 'default'}>
                      {project.status === 'active' ? '进行中' : '已归档'}
                    </Tag>
                  </div>
                  <div style={{ fontSize: 12, color: '#666' }}>
                    创建时间: {new Date(project.createdAt).toLocaleDateString()}
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <Table dataSource={projects} columns={columns} rowKey="id" />
          )}
        </Spin>
      </Card>

      <Modal
        title="新建项目"
        open={modalOpen}
        onCancel={() => {
          setModalOpen(false);
          form.resetFields();
        }}
        footer={null}
        destroyOnClose
      >
        <Form form={form} layout="vertical" onFinish={handleCreate} style={{ marginTop: 16 }}>
          <Form.Item
            name="name"
            label="项目名称"
            rules={[{ required: true, message: '请输入项目名称' }]}
          >
            <Input placeholder="请输入项目名称" maxLength={100} />
          </Form.Item>
          <Form.Item
            name="description"
            label="项目描述"
          >
            <Input.TextArea placeholder="请输入项目描述（可选）" rows={3} maxLength={500} />
          </Form.Item>
          <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
            <Button onClick={() => { setModalOpen(false); form.resetFields(); }} style={{ marginRight: 8 }}>
              取消
            </Button>
            <Button type="primary" htmlType="submit" loading={submitting}>
              创建
            </Button>
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
};

export default ProjectList;
