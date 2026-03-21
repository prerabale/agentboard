import React, { useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Col, Row, Typography, Select } from 'antd';
import TaskCard from './TaskCard';
import type { KanbanColumn as KanbanColumnType } from '../types';

const { Title } = Typography;

interface KanbanColumnProps {
  column: KanbanColumnType;
  isMobile?: boolean;
}

const KanbanColumn: React.FC<KanbanColumnProps> = ({ column, isMobile }) => {
  const { setNodeRef } = useDroppable({ id: column.id });

  return (
    <Col span={isMobile ? 24 : 8} style={{ minHeight: 400, marginBottom: isMobile ? 16 : 0 }}>
      <div
        ref={setNodeRef}
        style={{
          background: '#f5f5f5',
          borderRadius: 8,
          padding: 12,
          minHeight: 400,
        }}
      >
        <Title level={5} style={{ textAlign: 'center', marginBottom: 16 }}>
          {column.title}
          <span style={{ color: '#999', fontWeight: 'normal', marginLeft: 8 }}>
            ({column.tasks.length})
          </span>
        </Title>
        <SortableContext items={column.tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {column.tasks.map((task) => (
            <TaskCard key={task.id} task={task} isMobile={isMobile} />
          ))}
        </SortableContext>
      </div>
    </Col>
  );
};

interface KanbanBoardProps {
  columns: KanbanColumnType[];
  isMobile?: boolean;
}

const KanbanBoard: React.FC<KanbanBoardProps> = ({ columns, isMobile = false }) => {
  const [currentColumnIndex, setCurrentColumnIndex] = useState(0);

  if (isMobile) {
    const currentColumn = columns[currentColumnIndex];
    return (
      <div className="kanban-mobile">
        <Select
          value={currentColumnIndex}
          onChange={setCurrentColumnIndex}
          options={columns.map((col, idx) => ({ value: idx, label: `${col.title} (${col.tasks.length})` }))}
          style={{ width: '100%', marginBottom: 16 }}
          size="large"
        />
        <Row gutter={16}>
          <KanbanColumn key={currentColumn.id} column={currentColumn} isMobile />
        </Row>
      </div>
    );
  }

  return (
    <Row gutter={16} className="kanban-board">
      {columns.map((col) => (
        <KanbanColumn key={col.id} column={col} />
      ))}
    </Row>
  );
};

export default KanbanBoard;
