import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { FileText } from 'lucide-react-native';
import { useState } from 'react';

import { listCrmReports } from '@/api/crm';
import { useT } from '@/lib/i18n';
import { Badge, Group, Row, SearchBar } from '@/ui/kit';
import { Loaded, Page } from '@/ui/page';
import { StateMessage } from '@/ui/primitives';

export default function CrmReportsScreen(): JSX.Element {
  const { t } = useT();
  const [search, setSearch] = useState('');
  const query = useQuery({ queryKey: ['crm', 'reports'], queryFn: listCrmReports });
  return (
    <Page onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <SearchBar value={search} onChange={setSearch} placeholder={t('Группа, курс или ментор')} />
      <Loaded query={query}>
        {(items) => {
          const needle = search.trim().toLowerCase();
          const shown = items.filter(({ groupName, courseName, authorName }) => `${groupName} ${courseName} ${authorName}`.toLowerCase().includes(needle));
          if (shown.length === 0) return <StateMessage title={t(items.length ? 'Ничего не найдено' : 'Отчётов пока нет')} />;
          return (
            <Group>
              {shown.map((report) => (
                <Row key={report.id} title={report.groupName} subtitle={`${report.periodLabel} · ${report.authorName}`} icon={FileText}
                  meta={<Badge tone={report.status === 'Sent' ? 'success' : 'neutral'} label={t(report.status === 'Sent' ? 'Отправлен' : 'Черновик')} />}
                  onPress={() => router.push({ pathname: '/crm/reports/[id]', params: { id: report.id } })} />
              ))}
            </Group>
          );
        }}
      </Loaded>
    </Page>
  );
}
