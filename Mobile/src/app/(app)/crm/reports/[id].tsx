import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';

import { getCrmReport } from '@/api/crm';
import { ReportDetails } from '@/features/crm/ReportDetails';
import { Loaded, Page } from '@/ui/page';

export default function CrmReportScreen(): JSX.Element {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery({ queryKey: ['crm', 'reports', id], queryFn: () => getCrmReport(id) });
  return (
    <Page onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <Loaded query={query}>{(report) => <ReportDetails report={report} />}</Loaded>
    </Page>
  );
}
