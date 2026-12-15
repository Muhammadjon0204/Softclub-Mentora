import { useLocalSearchParams } from 'expo-router';

import { ReportEditor } from '@/features/crm/ReportEditor';
import { useT } from '@/lib/i18n';
import { Page } from '@/ui/page';
import { StateMessage } from '@/ui/primitives';

export default function CrmWeekReportScreen(): JSX.Element {
  const { t } = useT();
  const { group, week } = useLocalSearchParams<{ group: string; week: string }>();
  const groupId = Number(group);
  const weekNumber = Number(week);
  return (
    <Page>
      {Number.isSafeInteger(groupId) && groupId > 0 && Number.isSafeInteger(weekNumber) && weekNumber > 0
        ? <ReportEditor group={groupId} week={weekNumber} />
        : <StateMessage title={t('Отчёт недоступен')} />}
    </Page>
  );
}
