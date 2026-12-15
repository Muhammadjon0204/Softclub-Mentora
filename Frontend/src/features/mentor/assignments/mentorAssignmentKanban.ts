import { getAssignmentKanbanLane } from '../../lead/assignments/leadAssignmentKanban';
import type { KanbanLaneId } from '../../lead/assignments/leadAssignmentKanban';
import type { LeadAssignmentRecord } from '../../../mocks/ui-preview/leadAssignments.preview';

export type { KanbanLaneId };
export { getAssignmentKanbanLane };

export interface MentorKanbanLaneDef {
  id: MentorKanbanLane;
  title: string;
  dot: string;
}

export type MentorKanbanLane = KanbanLaneId | 'doing';

export const MENTOR_KANBAN_LANES: MentorKanbanLaneDef[] = [
  { id: 'assigned', title: 'Назначено', dot: 'bg-info' },
  { id: 'doing', title: 'В процессе', dot: 'bg-brand' },
  { id: 'review', title: 'На проверке', dot: 'bg-brand' },
  { id: 'rework', title: 'На доработке', dot: 'bg-warning' },
  { id: 'overdue', title: 'Просрочено', dot: 'bg-danger' },
  { id: 'done', title: 'Завершено', dot: 'bg-success' },
];

export function canMarkWorkProgress(assignment: LeadAssignmentRecord): boolean {
  return assignment.status === 'Assigned' || assignment.status === 'NeedsRework' || assignment.status === 'Overdue';
}

export function mentorKanbanLaneOf(assignment: LeadAssignmentRecord): MentorKanbanLane {
  return assignment.workStartedAt != null && canMarkWorkProgress(assignment) ? 'doing' : getAssignmentKanbanLane(assignment);
}
