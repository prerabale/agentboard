import { create } from 'zustand';
import { taskApi } from '../services/api';
import type { Task, KanbanColumn } from '../types';

const defaultColumns: KanbanColumn[] = [
  { id: 'todo', title: '待处理', tasks: [] },
  { id: 'in_progress', title: '进行中', tasks: [] },
  { id: 'done', title: '已完成', tasks: [] },
];

// 将 tasks 分配到各列
const buildColumns = (tasks: Task[]): KanbanColumn[] => {
  return defaultColumns.map((col) => ({
    ...col,
    tasks: tasks.filter((t) => t.column === col.id),
  }));
};

interface TaskState {
  tasks: Task[];
  columns: KanbanColumn[];
  selectedTaskId: string | null;
  loading: boolean;
  error: string | null;
  setSelectedTask: (id: string | null) => void;
  fetchTasks: (reqId: string) => Promise<void>;
  createTask: (data: Partial<Task>) => Promise<void>;
  updateTask: (id: string, data: Partial<Task>) => void;
  moveTask: (taskId: string, columnId: string, order?: number) => Promise<void>;
  updateTaskStatus: (taskId: string, status: Task['agentWorkStatus']) => void;
  dispatchTask: (taskId: string, agentId: string) => Promise<void>;
}

export const useTaskStore = create<TaskState>((set, get) => ({
  tasks: [],
  columns: defaultColumns,
  selectedTaskId: null,
  loading: false,
  error: null,
  
  setSelectedTask: (id) => set({ selectedTaskId: id }),
  
  fetchTasks: async (reqId) => {
    set({ loading: true });
    try {
      const tasks = await taskApi.list(reqId);
      set({ tasks, columns: buildColumns(tasks), loading: false });
    } catch (error: any) {
      console.error('Failed to fetch tasks:', error);
      set({ loading: false, error: error.message });
    }
  },
  
  createTask: async (data) => {
    try {
      // 将 column（前端看板列 id）映射为 columnId（API 字段）
      const apiData = {
        ...data,
        columnId: (data as any).columnId ?? data.column ?? undefined,
      };
      const newTask = await taskApi.create(apiData);
      // 回填 column 字段用于前端看板展示
      const taskWithColumn: Task = {
        ...newTask,
        column: (data as any).column ?? data.columnId ?? 'todo',
      };
      const tasks = [...get().tasks, taskWithColumn];
      set({ tasks, columns: buildColumns(tasks) });
    } catch (error: any) {
      console.error('Failed to create task:', error);
      throw error;
    }
  },
  
  updateTask: (id, data) => {
    set((state) => {
      const tasks = state.tasks.map((t) =>
        t.id === id ? { ...t, ...data } : t
      );
      return { tasks, columns: buildColumns(tasks) };
    });
  },
  
  moveTask: async (taskId, columnId, order = 0) => {
    try {
      await taskApi.move(taskId, columnId, order);
      set((state) => {
        const tasks = state.tasks.map((t) =>
          t.id === taskId ? { ...t, column: columnId } : t
        );
        return { tasks, columns: buildColumns(tasks) };
      });
    } catch (error: any) {
      console.error('Failed to move task:', error);
      throw error;
    }
  },
  
  updateTaskStatus: (taskId, status) => {
    set((state) => {
      const tasks = state.tasks.map((t) =>
        t.id === taskId ? { ...t, agentWorkStatus: status } : t
      );
      return { tasks, columns: buildColumns(tasks) };
    });
  },
  
  dispatchTask: async (taskId, agentId) => {
    set({ loading: true });
    try {
      await taskApi.dispatch(taskId, agentId);
      
      // 更新为「派发中」
      set((state) => ({
        tasks: state.tasks.map((t) =>
          t.id === taskId ? { ...t, agentWorkStatus: 'dispatching' as const } : t
        ),
      }));
      
      // 模拟：2秒后变为「进行中」
      setTimeout(() => {
        set((state) => ({
          tasks: state.tasks.map((t) =>
            t.id === taskId ? { ...t, agentWorkStatus: 'in_progress' as const } : t
          ),
        }));
      }, 2000);
      
      set({ loading: false });
    } catch (error: any) {
      set({ loading: false, error: error.message });
      throw error;
    }
  },
}));
