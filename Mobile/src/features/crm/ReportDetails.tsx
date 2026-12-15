import { Download } from 'lucide-react-native';
import { Text } from 'react-native';

import { getCrmReportPdf, type CrmReport } from '@/api/crm';
import { exportFile } from '@/lib/exportFile';
import { useT } from '@/lib/i18n';
import { useColors } from '@/lib/useColors';
import { useAction } from '@/ui/feedback';
import { Badge, Button, Group, Info, Section, Stats } from '@/ui/kit';

export function ReportDetails({ report, showConclusions = true }: { report: CrmReport; showConclusions?: boolean }): JSX.Element {
  const { t } = useT();
  const c = useColors();
  const exportPdf = useAction(async () => {
    const response = await getCrmReportPdf(report.id);
    await exportFile(`ravand-report-${report.id}.pdf`, 'application/pdf', await response.arrayBuffer(), t('Скачать PDF'));
  });
  const { summary } = report.period;
  const previous = report.previousPeriod?.summary;
  function score(value?: number | null, suffix = ''): string {
    return value == null ? '—' : `${Math.round(value * 10) / 10}${suffix}`;
  }
  return (
    <>
      <Group>
        <Info label={t('Группа')} value={report.groupName} />
        <Info label={t('Период')} value={report.periodLabel} />
        <Info label={t('Автор')} value={report.authorName} />
      </Group>
      <Badge label={t(report.status === 'Sent' ? 'Отправлен' : 'Черновик')} tone={report.status === 'Sent' ? 'success' : 'neutral'} />
      <Stats items={[
        { label: t('Средний балл'), value: score(summary.averageTotal), hint: previous ? `${t('Было')}: ${score(previous.averageTotal)}` : undefined },
        { label: t('Посещаемость'), value: score(summary.attendanceRate, '%'), hint: previous ? `${t('Было')}: ${score(previous.attendanceRate, '%')}` : undefined },
        { label: t('Хорошо'), value: summary.passed, tone: 'success' },
        { label: t('Зона риска'), value: summary.risk, tone: 'danger' },
      ]} />
      {showConclusions ? (
        <Section title={t('Выводы отчёта')}>
          <Text selectable style={{ color: c.text, fontSize: 15, lineHeight: 23 }}>{report.conclusions.trim() || t('Выводов нет.')}</Text>
        </Section>
      ) : null}
      <Button kind="secondary" label={t('Скачать PDF')} icon={Download} loading={exportPdf.busy} onPress={() => exportPdf.run()} />
    </>
  );
}
