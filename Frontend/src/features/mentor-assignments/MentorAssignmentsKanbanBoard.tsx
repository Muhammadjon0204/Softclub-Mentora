import { DndContext, DragOverlay, PointerSensor, pointerWithin, useDraggable, useDroppable, useSensor } from '@dnd-kit/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Clock3, GripVertical } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { setAssignmentWorkProgress } from '../../api/lead/assignments';
import { getGenericErrorMessage } from '../../api/problemDetails';
import { tr } from '../../shared/i18n/catalog';
import { useToast } from '../../shared/overlays';
import { patchAssignmentListCache } from '../lead/assignments/assignmentAdapter';
import { canMarkWorkProgress, getAssignmentKanbanLane, MENTOR_KANBAN_LANES, mentorKanbanLaneOf, type MentorKanbanLane, type MentorKanbanLaneDef } from '../mentor/assignments/mentorAssignmentKanban';
import { MENTOR_ASSIGNMENT_STATUS_LABEL, MENTOR_STATUS_META, latestSubmission } from '../mentor/assignments/mentorAssignmentPresentation';
import { formatCategoryDateTime, formatRelative } from '../mentor/scope/mentorDateFormat';
import type { MentorAssignmentRecord } from '../mentor/assignments/mentorAssignmentPresentation';
import { mentorAssignmentsListQueryKey } from '../mentor/scope/useScopedMentorAssignments';
import { useMentorScope } from '../mentor/scope/useMentorScope';

const THIN_SCROLLBAR_X = '[&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-line-strong';
const THIN_SCROLLBAR_Y = '[&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-line-strong';

interface MentorAssignmentsKanbanBoardProps {
  assignments: MentorAssignmentRecord[];
  timeZoneId: string;
  selectedId: string | null;
  onOpen: (id: string) => void;
}

interface KanbanCardProps {
  assignment: MentorAssignmentRecord;
  timeZoneId: string;
  selected: boolean;
  onOpen: (id: string) => void;
  busy: boolean;
  onToggle: (assignment: MentorAssignmentRecord) => void;
}

function KanbanCard({ assignment: a, timeZoneId, selected, onOpen, busy, onToggle }: KanbanCardProps): JSX.Element {
  const latest = latestSubmission(a);
  const statusMeta = MENTOR_STATUS_META[a.status];
  const cancelled = a.status === 'Cancelled';
  const movable = canMarkWorkProgress(a) && !!a.concurrencyToken;
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({ id: a.id, disabled: !movable || busy });
  const action = a.workStartedAt != null ? tr('Вернуть к выполнению') : tr('Начать работу');

  return (
    <div ref={setNodeRef}
      className={`relative rounded-control border bg-surface shadow-surface transition-colors hover:border-line-strong ${
        selected ? 'border-brand bg-brand-soft' : 'border-line'
      } ${cancelled || isDragging ? 'opacity-60' : ''}`}
    >
      {movable ? (
        <button {...attributes} {...listeners} type="button" disabled={busy} aria-label={action} title={action}
          onClick={() => { onToggle(a); }}
          className="absolute right-1.5 top-1.5 flex h-10 w-10 touch-none cursor-grab items-center justify-center rounded-control text-ink-muted hover:bg-surface-hover active:cursor-grabbing">
          <GripVertical size={17} aria-hidden="true" />
        </button>
      ) : null}
      <button type="button" onClick={() => { onOpen(a.id); }}
        className="flex w-full flex-col gap-2.5 rounded-control p-3.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
        <span className={`line-clamp-2 text-[13px] font-semibold leading-[18px] text-ink ${movable ? 'pr-9' : ''}`} title={a.title}>
          {a.title}
        </span>

        {latest?.isLate === true ? (
          <span className="inline-flex w-fit items-center rounded-full bg-danger-soft px-1.5 py-0.5 text-[10px] font-medium text-danger">
            Сдано с опозданием
          </span>
        ) : null}

        <span className="w-full space-y-1.5 border-t border-divider pt-2">
          <span className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex min-w-0 items-center gap-1 truncate text-[11px] tabular-nums ${a.status === 'Overdue' ? 'font-semibold text-danger' : 'text-ink-muted'}`}
              title={formatCategoryDateTime(a.currentDueAt, timeZoneId)}
            >
              <Clock3 className="h-3 w-3 shrink-0" aria-hidden="true" />
              {formatRelative(a.currentDueAt).label}
            </span>
            {latest !== undefined ? (
              <span className="shrink-0 rounded-full bg-surface-muted px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums text-ink-secondary">
                v{latest.versionNumber}
              </span>
            ) : null}
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`h-[6px] w-[6px] shrink-0 rounded-full ${statusMeta.dot}`} />
            <span className={`truncate text-[11.5px] font-medium ${statusMeta.text}`}>{MENTOR_ASSIGNMENT_STATUS_LABEL[a.status]}</span>
          </span>
        </span>
      </button>
    </div>
  );
}

export function MentorAssignmentsKanbanBoard({ assignments, timeZoneId, selectedId, onOpen }: MentorAssignmentsKanbanBoardProps): JSX.Element {
  const [dragged, setDragged] = useState<MentorAssignmentRecord | null>(null);
  const sensor = useSensor(PointerSensor, { activationConstraint: { distance: 6 } });
  const queryClient = useQueryClient();
  const toast = useToast();
  const scope = useMentorScope();
  const listKey = mentorAssignmentsListQueryKey(scope.organizationId, scope.mentorId);
  const mutation = useMutation({
    mutationFn: ({ assignment, inProgress, token }: { assignment: MentorAssignmentRecord; inProgress: boolean; token: string }) =>
      setAssignmentWorkProgress(assignment.id, inProgress, token),
    onSuccess: (updated) => { patchAssignmentListCache(queryClient, listKey, updated); },
    onError: (error: unknown) => { toast.error(getGenericErrorMessage(error)); },
    onSettled: () => queryClient.invalidateQueries({ queryKey: listKey }),
  });
  const pending = mutation.isPending ? mutation.variables : undefined;
  const byLane = new Map<MentorKanbanLane, MentorAssignmentRecord[]>(MENTOR_KANBAN_LANES.map((lane) => [lane.id, []]));
  for (const a of assignments) {
    const lane = pending?.assignment.id === a.id
      ? pending.inProgress ? 'doing' : getAssignmentKanbanLane(a)
      : mentorKanbanLaneOf(a);
    byLane.get(lane)?.push(a);
  }

  function move(assignment: MentorAssignmentRecord, inProgress: boolean): void {
    if (!mutation.isPending && assignment.concurrencyToken && canMarkWorkProgress(assignment)
      && (assignment.workStartedAt != null) !== inProgress) {
      mutation.mutate({ assignment, inProgress, token: assignment.concurrencyToken });
    }
  }

  const target = dragged ? mentorKanbanLaneOf(dragged) === 'doing' ? getAssignmentKanbanLane(dragged) : 'doing' : null;

  return (
    <DndContext sensors={[sensor]} collisionDetection={pointerWithin}
      onDragStart={({ active }) => { setDragged(assignments.find((a) => a.id === active.id) ?? null); }}
      onDragCancel={() => { setDragged(null); }}
      onDragEnd={({ over }) => {
        if (dragged && over?.id === target) move(dragged, target === 'doing');
        setDragged(null);
      }}>
      <div className={`flex gap-4 overflow-x-auto pb-3 ${THIN_SCROLLBAR_X}`}>
        {MENTOR_KANBAN_LANES.map((lane) => (
          <KanbanLane key={lane.id} lane={lane} count={byLane.get(lane.id)?.length ?? 0} enabled={target === lane.id}>
            {(byLane.get(lane.id) ?? []).map((a) => (
              <KanbanCard key={a.id} assignment={a} timeZoneId={timeZoneId} selected={a.id === selectedId} onOpen={onOpen}
                busy={mutation.isPending} onToggle={(item) => { move(item, item.workStartedAt == null); }} />
            ))}
          </KanbanLane>
        ))}
      </div>
      <DragOverlay>
        {dragged ? <div className="w-[240px] rounded-control border border-brand bg-surface p-3.5 text-[13px] font-semibold text-ink shadow-surface-hover">{dragged.title}</div> : null}
      </DragOverlay>
    </DndContext>
  );
}

function KanbanLane({ lane, count, enabled, children }: { lane: MentorKanbanLaneDef; count: number; enabled: boolean; children: ReactNode }): JSX.Element {
  const { setNodeRef, isOver } = useDroppable({ id: lane.id, disabled: !enabled });
  return (
    <div ref={setNodeRef} className={`flex w-[260px] shrink-0 flex-col rounded-panel border bg-app-subtle ${isOver ? 'border-brand bg-brand-soft' : enabled ? 'border-dashed border-brand' : 'border-line'}`}>
      <div className="flex shrink-0 items-center justify-between gap-2 rounded-t-panel border-b border-line px-3.5 py-3">
        <span className="flex min-w-0 items-center gap-2">
          <span aria-hidden="true" className={`h-[7px] w-[7px] shrink-0 rounded-full ${lane.dot}`} />
          <span className="truncate text-[12.5px] font-semibold text-ink">{lane.title}</span>
        </span>
        <span className="shrink-0 rounded-full bg-surface px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-ink-muted">
          {count}
        </span>
      </div>

      <div className={`flex-1 space-y-2 overflow-y-auto p-2.5 max-h-[70vh] ${THIN_SCROLLBAR_Y}`}>
        {count === 0 ? (
          <p className="px-1.5 py-4 text-center text-[11.5px] text-ink-disabled">Нет заданий</p>
        ) : children}
      </div>
    </div>
  );
}
