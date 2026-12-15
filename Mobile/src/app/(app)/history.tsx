import { router } from 'expo-router';
import { CheckCircle2, XCircle } from 'lucide-react-native';
import { useState } from 'react';

import { useAssignments } from '@/features/assignments/queries';
import { useT } from '@/lib/i18n';
import { useUser } from '@/lib/session';
import { Chips, Group, Row, SearchBar } from '@/ui/kit';
import { Loaded, Page } from '@/ui/page';
import { StateMessage } from '@/ui/primitives';

export default function HistoryScreen(): JSX.Element {
  const { t, locale } = useT();
  const user = useUser();
  const query = useAssignments();
  const [filter, setFilter] = useState<'all' | 'Approved' | 'Cancelled'>('all');
  const [search, setSearch] = useState('');
  return (
    <Page onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <SearchBar value={search} onChange={setSearch} placeholder={t('Поиск по названию')} />
      <Chips value={filter} onChange={setFilter} options={[
        { value: 'all', label: t('Все') },
        { value: 'Approved', label: t('Принятые') },
        { value: 'Cancelled', label: t('Отменённые') },
      ]} />
      <Loaded query={query}>{(items) => {
        const needle = search.trim().toLowerCase();
        const completed = items.filter((item) => item.assignedToId === user.id && (item.status === 'Approved' || item.status === 'Cancelled'));
        const shown = completed.filter((item) => (filter === 'all' || filter === item.status) && item.title.toLowerCase().includes(needle))
          .sort((a, b) => (b.approvedAt ?? b.cancelledAt ?? '').localeCompare(a.approvedAt ?? a.cancelledAt ?? ''));
        if (!shown.length) return <StateMessage title={t(completed.length ? 'Ничего не найдено' : 'Пока нет завершённых заданий')} />;
        return (
          <Group>
            {shown.map((item) => {
              const approved = item.status === 'Approved';
              const at = item.approvedAt ?? item.cancelledAt;
              return <Row key={item.id} title={item.title} subtitle={at ? new Date(at).toLocaleString(locale) : null}
                icon={approved ? CheckCircle2 : XCircle} iconTone={approved ? 'success' : 'neutral'}
                onPress={() => router.push({ pathname: '/assignment/[id]', params: { id: item.id } })} />;
            })}
          </Group>
        );
      }}</Loaded>
    </Page>
  );
}
