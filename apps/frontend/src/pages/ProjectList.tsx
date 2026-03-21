import React, { useEffect } from 'react';
import { Table, Tag, Button, Card, Spin } from 'antd';
import { useNavigate } from 'react-router-dom';
import { useProjectStore } from '../stores/projectStore';
import type { Project } from '../types';

interface ProjectListProps {
  isMobile?: boolean;
}

const ProjectList: React.FC<ProjectListProps> = ({ isMobile = false }) => {
  const navigate = useNavigate();
  const projects = useProjectStore((s) => s.projects);
  const loading = useProjectStore((s) => s.loading);
  const fetchProjects = useProjectStore((s) => s.fetchProjects);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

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
    <Card title={isMobile ? undefined : "项目列表"} style={{ marginBottom: isMobile ? 0 : undefined }}>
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
  );
};

export default ProjectList;
