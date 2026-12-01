export type Priority = 'low' | 'medium' | 'high';

export interface Todo {
  id: string;
  title: string;
  completed: boolean;
  priority: Priority;
  createdAt: string;
}

export function isValidPriority(value: unknown): value is Priority {
  return value === 'low' || value === 'medium' || value === 'high';
}
