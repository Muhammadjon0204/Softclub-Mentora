import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { ScrollText } from 'lucide-react-native';
import { useState } from 'react';

import { listAudit } from '@/api/admin';
import { listUsers } from '@/api/users';
import { AUDIT_ACTION_LABEL, AUDIT_ENTITY_LABEL, auditTone } from '@/features/audit/labels';
import { useT } from '@/lib/i18n';
import { useUser } from '@/lib/session';
import { Badge, Button, Chips, Group, Row, SearchBar } from '@/ui/kit';
import { Loaded, Page } from '@/ui/page';
import { StateMessage } from '@/ui/primitives';

/** What people did in the system; task history lives in «Журнал заданий». */
export default function AuditScreen(): JSX.Element {
  const { t, locale } = useT();
  const me = useUser();
  const [search, setSearch] = useState('');
  const [result, setResult] = useState<'all' | 'success' | 'failed'>('all');
  const users = useQuery({ queryKey: ['users', me.id], queryFn: listUsers });
  const people = new Map((users.data ?? []).map((u) => [u.id, u]));
  const query = useInfiniteQuery({
    queryKey: ['audit', me.id],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => listAudit(pageParam),
    getNextPageParam: (last) => (last.page * last.pageSize < last.totalCount ? last.page + 1 : undefined),
  });

  return (
    <Page onRefresh={() => void query.refetch()} refreshing={query.isRefetching && !query.isFetchingNextPage}>
      <SearchBar value={search} onChange={setSearch} placeholder={t('Поиск')} />
      <Chips value={result} onChange={setResult} options={[
        { value: 'all', label: t('Все') }, { value: 'success', label: t('Успешно') }, { value: 'failed', label: t('Отклонено') },
      ]} />
      <Loaded query={query}>
        {(data) => {
          const needle = search.trim().toLowerCase();
          const items = data.pages.flatMap((p) => p.items).filter((entry) => {
            if (result !== 'all' && (entry.result === 'Success') !== (result === 'success')) return false;
            const actor = people.get(entry.actorId ?? '');
            return [t(AUDIT_ACTION_LABEL[entry.action] ?? entry.action), t(AUDIT_ENTITY_LABEL[entry.entityType] ?? entry.entityType),
              actor?.fullName, actor?.email, entry.failureReason].some((value) => value?.toLowerCase().includes(needle)) || !needle;
          });
          return (
            <>
              {!items.length ? <StateMessage title={t(needle || result !== 'all' ? 'Ничего не найдено' : 'Записей пока нет')} /> : <Group>
                {items.map((e) => {
                  const actor = e.actorType === 'System' ? t('Система') : (people.get(e.actorId ?? '')?.fullName ?? (e.actorId === me.id ? me.fullName : t(e.actorRole === 'Admin' ? 'Администратор' : e.actorRole === 'Lead' ? 'Тимлид' : 'Пользователь')));
                  return (
                    <Row
                      key={e.id}
                      title={t(AUDIT_ACTION_LABEL[e.action] ?? e.action)}
                      subtitle={`${actor} · ${t(AUDIT_ENTITY_LABEL[e.entityType] ?? e.entityType)}\n${new Date(e.occurredAt).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`}
                      icon={ScrollText}
                      iconTone={auditTone(e.action, e.result)}
                      meta={e.result !== 'Success' ? <Badge tone="danger" label={t('Отклонено')} /> : undefined}
                    />
                  );
                })}
              </Group>}
              {query.hasNextPage ? <Button kind="secondary" label={t('Показать ещё')} loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : null}
            </>
          );
        }}
      </Loaded>
    </Page>
  );
}
