import type { QueryClient } from '@tanstack/react-query';

import type { AssignmentDto, PagedResult, TaskEventDto } from '../../../api/lead/assignments';
import type { ReviewDto } from '../../../api/lead/reviews';
import type { SubmissionDto } from '../../../api/lead/submissions';
import type {
  LeadAssignmentRecord,
  LeadAssignmentSource,
  LeadAssignmentStatus,
  LeadReviewRecord,
  LeadSubmissionRecord,
  LeadTaskEventRecord,
} from '../../../mocks/ui-preview/leadAssignments.preview';

/**
 * DTO -> legacy-shaped UI record mapping, the same "map to the shape components already expect"
 * approach `useBranchesQuery.ts`'s `toBranchDetails()`/`useCategoriesQuery.ts`'s `toCategoryDetails()`
 * already established for Branches/Categories. Every `features/lead*`/`features/mentor*` component
 * keeps reading `LeadAssignmentRecord`/`MentorAssignmentRecord` exactly as before — only what produces
 * that shape changes, from a static preview-store array to these functions over real `AssignmentDto`/
 * `SubmissionDto`/`ReviewDto`/`TaskEventDto` responses.
 */

function toMs(iso: string | null): number | null {
  if (iso === null) return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

function toMsRequired(iso: string): number {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

/**
 * `AssignmentDto` has no `allowLateSubmission` field — it's a Category-level setting
 * (`Category.AllowLateSubmission`) never embedded on the assignment, and Categories is out of scope
 * for this pass (see `docs/PHASE_0_INTEGRATION_AUDIT.md` constraints). Defaulted permissive (`true`,
 * matching the overwhelming majority of the old fixture data) so `canSubmit()`'s Overdue-status gate
 * doesn't spuriously hide the (already out-of-scope, SB1-blocked) submission form for most real
 * Overdue assignments. Logged as a new gap in `docs/INTEGRATION_UI_ISSUES.md`.
 */
const ALLOW_LATE_SUBMISSION_DEFAULT = true;

/**
 * Splices a just-returned `AssignmentDto` straight into a cached assignment list, instead of the
 * caller invalidating the list and waiting for a full refetch (`GET /assignments?pageSize=100`) to see
 * its own write. Every mutation already gets the authoritative updated row back from the server — this
 * is not a guess, just not throwing that response away. A no-op if the list isn't cached (not yet
 * fetched) or the row isn't in it (e.g. a different Lead's category page is cached from a previous
 * session) — `setQueryData`'s updater returning the same reference changes nothing.
 */
export function patchAssignmentListCache(
  queryClient: QueryClient,
  listQueryKey: readonly unknown[],
  updated: AssignmentDto,
): void {
  queryClient.setQueryData<PagedResult<AssignmentDto>>(listQueryKey, (prev) => {
    if (prev === undefined) return prev;
    const index = prev.items.findIndex((item) => item.id === updated.id);
    if (index === -1) return prev;
    const items = [...prev.items];
    items[index] = updated;
    return { ...prev, items };
  });
}

/** Base assignment fields only — `submissions`/`events` are populated separately (see `useSubmissions.ts`/history merging in the scope hooks), never eagerly for every row in a list. */
export function toAssignmentRecord(dto: AssignmentDto): LeadAssignmentRecord {
  return {
    id: dto.id,
    categoryId: dto.categoryId,
    title: dto.title,
    description: dto.description ?? '',
    status: dto.status as LeadAssignmentStatus,
    source: dto.source as LeadAssignmentSource,
    mentorId: dto.assignedToId,
    assignedById: dto.assignedById,
    topicAssignmentId: dto.topicAssignmentId,
    initialDueAt: toMsRequired(dto.initialDueAt),
    currentDueAt: toMsRequired(dto.currentDueAt),
    assignedAt: toMs(dto.assignedAt),
    workStartedAt: toMs(dto.workStartedAt ?? null),
    firstSubmittedAt: toMs(dto.firstSubmittedAt),
    reviewStartedAt: toMs(dto.reviewStartedAt),
    approvedAt: toMs(dto.approvedAt),
    overdueAt: toMs(dto.overdueAt),
    cancelledAt: toMs(dto.cancelledAt),
    cancelReason: dto.cancelReason,
    allowLateSubmission: ALLOW_LATE_SUBMISSION_DEFAULT,
    submissions: [],
    events: [],
    concurrencyToken: dto.concurrencyToken,
    assignedByRole: dto.assignedByRole ?? null,
    canManage: dto.canManage,
  };
}

/**
 * One `SubmissionDto` = one submission version = at most one file (Phase 1E contract map, Open
 * Question #2 — "resolved": multi-file submissions in the old UI model become multiple submission
 * versions in the real one, which SB2's list already naturally gives). Wrapping the single real file in
 * a one-element `files` array keeps every existing `.files.map(...)` render call site unchanged; an
 * empty array is a comment-only submission (2026-09-28) — not every task produces a file (e.g. "call
 * the parents"), mirrored from `dto.fileExtension`/`dto.originalFileName`/`dto.fileSizeBytes` being
 * `null` together.
 *
 * `comment` now comes straight from the real `SubmissionDto.comment` field (added 2026-09-28) instead
 * of the old hardcoded `null` placeholder from before SB1 carried one.
 *
 * A `null` field is checked with `== null` (not `=== null`), not just style: the API's global
 * `JsonSerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull`
 * (`Program.cs`) drops a null property from the response body entirely rather than sending it as
 * `null` — so `dto.fileExtension` on a comment-only submission arrives as `undefined`, not `null`, and
 * an `=== null` check let it fall through to `.replace()` and crash the whole tree (2026-09-28 prod
 * incident: white screen for both Lead and Mentor right after a comment-only submission).
 */
export function toSubmissionRecord(dto: SubmissionDto, review: LeadReviewRecord | null): LeadSubmissionRecord {
  return {
    id: dto.id,
    versionNumber: dto.versionNumber,
    submittedAt: toMsRequired(dto.submittedAt),
    isLate: dto.isLate,
    comment: dto.comment ?? null,
    files:
      dto.fileExtension == null
        ? []
        : [
            {
              id: dto.id,
              name: dto.originalFileName ?? '',
              extension: dto.fileExtension.replace(/^\./, '').toLowerCase() as 'pdf' | 'pptx',
              sizeLabel: formatFileSizeLabel(dto.fileSizeBytes ?? 0),
            },
          ],
    review,
  };
}

function formatFileSizeLabel(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} МБ`;
}

/**
 * `ReviewDto.reviewerId` is a raw, unmasked Guid the frontend must never surface as an identity
 * (Phase 1E contract map, Open Question #3 — resolved). `reviewerLabel` is computed by the caller
 * based on who's looking: a Lead viewing their own category's reviews already knows it was their own
 * decision (their own name, or a fixed "Вы" label); a Mentor gets a generic role label
 * ("Руководитель направления") since they cannot resolve `GET /users` to a name at all.
 */
export function toReviewRecord(dto: ReviewDto, reviewerLabel: string): LeadReviewRecord {
  return {
    id: dto.id,
    decision: dto.decision as 'Approved' | 'NeedsRework',
    comment: dto.comment,
    reworkDueAt: toMs(dto.reworkDueAt),
    createdAt: toMsRequired(dto.createdAt),
    reviewerName: reviewerLabel,
  };
}

/**
 * `TaskEventDto.eventType` -> `LeadTaskEventRecord.kind`. The 12 real `TaskEventKind` values match the
 * frontend union by name exactly (Phase 1E contract map, FSM section), so the cast below is a
 * verified-safe rename, not an unchecked assumption.
 *
 * `detail` is always `undefined`: the real `TaskEventDto` carries no free-text detail field (no
 * reassignment target name, no "Версия N" caption, no repeated cancel reason) — those were preview-only
 * embellishments. The assignment's own fields already carry the load-bearing versions of this
 * information (`cancelReason` on the assignment itself, submission `versionNumber` in the submissions
 * list), so nothing is lost, only the inline event-timeline caption. Logged in
 * `docs/INTEGRATION_UI_ISSUES.md`.
 */
export function toTaskEventRecord(dto: TaskEventDto, actorName: string): LeadTaskEventRecord {
  return {
    id: dto.id,
    kind: dto.eventType as LeadTaskEventRecord['kind'],
    occurredAt: toMsRequired(dto.occurredAt),
    actorName,
    detail: dto.reason ?? undefined,
  };
}
