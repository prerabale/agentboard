import React from 'react';
import { Timeline, Card, Typography, Collapse } from 'antd';
import type { Turn } from '../types';

const { Text, Paragraph } = Typography;

interface TurnTimelineProps {
  turns: Turn[];
}

const TurnTimeline: React.FC<TurnTimelineProps> = ({ turns }) => {
  return (
    <Card title="执行过程（Turn by Turn）" size="small">
      <Timeline
        items={turns.map((turn) => ({
          color: 'blue',
          children: (
            <div key={turn.num}>
              <Text strong style={{ fontSize: 14 }}>
                #{turn.num} {turn.label}
              </Text>
              <Paragraph
                type="secondary"
                style={{ fontSize: 12, marginTop: 4, marginBottom: 8 }}
              >
                {turn.thinking}
              </Paragraph>
              {turn.tools.length > 0 && (
                <Collapse
                  size="small"
                  ghost
                  items={turn.tools.map((tool, i) => ({
                    key: i,
                    label: (
                      <Text code style={{ fontSize: 11 }}>
                        {tool.name}
                      </Text>
                    ),
                    children: (
                      <>
                        <div style={{ marginBottom: 4 }}>
                          <Text type="secondary" style={{ fontSize: 11 }}>
                            参数:
                          </Text>{' '}
                          <Text code style={{ fontSize: 11 }}>
                            {tool.args}
                          </Text>
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 11 }}>
                            结果:
                          </Text>{' '}
                          <Text style={{ fontSize: 11 }}>{tool.result}</Text>
                        </div>
                      </>
                    ),
                  }))}
                />
              )}
              <Text type="secondary" style={{ fontSize: 10 }}>
                {new Date(turn.timestamp).toLocaleTimeString()}
              </Text>
            </div>
          ),
        }))}
      />
    </Card>
  );
};

export default TurnTimeline;
