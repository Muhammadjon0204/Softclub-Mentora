import { useInfiniteQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { useEffect, useState } from 'react';

import { listJournal, type JournalEntry } from '@/features/journal/api';
import { useT } from '@/lib/i18n';
import { secureStorage } from '@/lib/secureStorage';
import { useUser } from '@/lib/session';
import { getActiveTeam } from '@/lib/team';
import { Badge, Button, Chips, Group, Row } from '@/ui/kit';
import { Loaded, Page } from '@/ui/page';
import { StateMessage } from '@/ui/primitives';

type Category = 'assignments' | 'submissions' | 'feedback' | 'system';
const EVENTS: Record<string, [Category, string]> = {
  Assigned: ['assignments', 'Задание назначено'],
  MarkedOverdue: ['assignments', 'Дедлайн прошёл'],
  SubmissionUploaded: ['submissions', 'Решение отправлено на проверку'],
  LateSubmissionUploaded: ['submissions', 'Решение отправлено с опозданием'],
  ReviewApproved: ['feedback', 'Задание принято'],
  ReviewNeedsRework: ['feedback', 'Возвращено на доработку'],
  Cancelled: ['system', 'Задание отменено'],
};
const eventTypes = Object.keys(EVENTS).join(',');
interface ReadState {
  through: number;
  ids: string[];
}
const empty: ReadState = { through: 0, ids: [] };

export default function InboxScreen(): JSX.Element {
  const { t, locale } = useT();
  const user = useUser();
  const storageKey = `ravand.inbox.${user.id}.${getActiveTeam() ?? 'default'}`;
  const [read, setRead] = useState<ReadState | null>(null);
  const [filter, setFilter] = useState<Category | 'all'>('all');
  const query = useInfiniteQuery({
    queryKey: ['inbox', user.id],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => listJournal(pageParam, eventTypes),
    getNextPageParam: (last) => last.page * last.pageSize < last.totalCount ? last.page + 1 : undefined,
  });

  useEffect(() => {
    let active = true;
    void secureStorage.get(storageKey).then((raw) => raw ? JSON.parse(raw) as ReadState : empty).catch(() => empty).then((value) => {
      if (active) setRead(value);
    });
    return () => { active = false; };
  }, [storageKey]);

  function remember(next: ReadState): void {
    setRead(next);
    void secureStorage.set(storageKey, JSON.stringify(next)).catch(() => undefined);
  }

  function isUnread(entry: JournalEntry): boolean {
    return read !== null && Date.parse(entry.occurredAt) > read.through && !read.ids.includes(entry.id);
  }

  return (
    <Page onRefresh={() => void query.refetch()} refreshing={query.isRefetching && !query.isFetchingNextPage}>
      <Chips value={filter} onChange={setFilter} options={[
        { value: 'all', label: t('Все') },
        { value: 'assignments', label: t('Задания') },
        { value: 'submissions', label: t('Сдачи') },
        { value: 'feedback', label: t('Обратная связь') },
        { value: 'system', label: t('Системные') },
      ]} />
      <Loaded query={query}>
        {({ pages }) => {
          const all = [...new Map(pages.flatMap((page) => page.items)
            .filter((entry) => EVENTS[entry.eventType] && entry.assignee?.id === user.id)
            .map((entry) => [entry.id, entry])).values()];
          const shown = all.filter((entry) => filter === 'all' || EVENTS[entry.eventType][0] === filter);
          return (
            <>
              {all.some(isUnread) ? <Button kind="secondary" label={t('Прочитать всё')} onPress={() =>
                remember({ through: Math.max(0, ...all.map((entry) => Date.parse(entry.occurredAt))), ids: [] })} /> : null}
              {!shown.length ? <StateMessage title={t(all.length ? 'Ничего не найдено' : 'Новых уведомлений нет.')} /> : (
                <Group>
                  {shown.map((entry) => (
                    <Row key={entry.id} icon={Bell} iconTone={isUnread(entry) ? 'brand' : 'neutral'} title={t(EVENTS[entry.eventType][1])}
                      subtitle={`${entry.assignmentTitle} · ${new Date(entry.occurredAt).toLocaleString(locale)}`}
                      meta={isUnread(entry) ? <Badge tone="brand" label={t('Новое')} /> : undefined}
                      onPress={() => {
                        if (read && isUnread(entry)) remember({ ...read, ids: [entry.id, ...read.ids].slice(0, 40) });
                        router.push({ pathname: '/assignment/[id]', params: { id: entry.assignmentId } });
                      }} />
                  ))}
                </Group>
              )}
              {query.hasNextPage ? <Button kind="secondary" label={t('Показать ещё')} loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : null}
            </>
          );
        }}
      </Loaded>
    </Page>
  );
}
