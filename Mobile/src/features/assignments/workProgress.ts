import { useMutation, useQueryClient } from '@tanstack/react-query';

import { setWorkProgress } from '@/api/assignments';
import { useT } from '@/lib/i18n';
import { useUser } from '@/lib/session';
import { useToast } from '@/ui/feedback';

import type { Assignment } from './api';

export function useWorkProgress() {
  const { t } = useT();
  const user = useUser();
  const toast = useToast();
  const client = useQueryClient();

  return useMutation({
    mutationFn: ({ assignment, inProgress }: { assignment: Assignment; inProgress: boolean }) => setWorkProgress(assignment, inProgress),
    onError: (error) => toast(t(error.message), true),
    onSettled: (_, __, { assignment }) => Promise.all([
      client.invalidateQueries({ queryKey: ['assignments', user.id] }),
      client.invalidateQueries({ queryKey: ['assignment', assignment.id] }),
    ]),
  });
}
