import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Text } from 'react-native';

import { changeCrmReport, getCrmReportState, saveCrmReport, type CrmReport, type CrmReportState } from '@/api/crm';
import { useT } from '@/lib/i18n';
import { useColors } from '@/lib/useColors';
import { useAction, useConfirm, useToast } from '@/ui/feedback';
import { Button, Section } from '@/ui/kit';
import { Loaded } from '@/ui/page';
import { Field } from '@/ui/primitives';

import { ReportDetails } from './ReportDetails';

export function ReportEditor({ group, week }: { group: number; week: number }): JSX.Element {
  const { t } = useT();
  const query = useQuery({ queryKey: ['crm', 'report-state', group, week], queryFn: () => getCrmReportState(group, week) });
  return (
    <Section title={t('Отчёт CRM')}>
      <Loaded query={query}>{(state) => <ReportActions state={state} group={group} week={week} />}</Loaded>
    </Section>
  );
}

function ReportActions({ state, group, week }: { state: CrmReportState; group: number; week: number }): JSX.Element {
  const { t } = useT();
  const c = useColors();
  const toast = useToast();
  const create = useAction(async () => {
    const result = await changeCrmReport(group, week, 'create');
    if (result.aiError) toast(t(result.aiError), true);
  });

  if (state.report) {
    return state.report.canEdit
      ? <ReportDraft key={state.report.id} group={group} week={week} report={state.report} aiAvailable={state.aiAvailable} />
      : <ReportDetails report={state.report} />;
  }
  return (
    <>
      <Text style={{ color: c.textMuted, lineHeight: 21 }}>
        {state.blocked ?? state.cannotCreate ?? t('Отчёта за эту неделю ещё нет')}
      </Text>
      {state.canCreate ? <Button label={t('Создать черновик')} loading={create.busy} onPress={() => create.run()} /> : null}
    </>
  );
}

function ReportDraft({ group, week, report, aiAvailable }: { group: number; week: number; report: CrmReport; aiAvailable: boolean }): JSX.Element {
  const { t } = useT();
  const c = useColors();
  const confirm = useConfirm();
  const toast = useToast();
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? report.conclusions;
  const dirty = text !== report.conclusions;

  const save = useAction(async () => {
    const next = await saveCrmReport(group, week, text);
    setDraft(next.report?.conclusions ?? text);
  }, { success: 'Сохранено' });
  const refresh = useAction(() => changeCrmReport(group, week, 'refresh'), { success: 'Цифры обновлены' });
  const redraft = useAction(async () => {
    const next = await changeCrmReport(group, week, 'redraft');
    if (next.aiError) toast(t(next.aiError), true);
    else if (next.report) setDraft(next.report.conclusions);
  });
  const send = useAction(async () => {
    if (dirty) {
      const next = await saveCrmReport(group, week, text);
      setDraft(next.report?.conclusions ?? text);
    }
    await changeCrmReport(group, week, 'send');
  }, { success: 'Отчёт отправлен тимлиду' });

  const busy = save.busy || refresh.busy || redraft.busy || send.busy;
  return (
    <>
      <ReportDetails report={report} showConclusions={false} />
      {report.dataChanged ? (
        <>
          <Text style={{ color: c.warning }}>{t('После отчёта журнал в CRM изменился — цифры в отчёте старые.')}</Text>
          <Button kind="secondary" label={t('Обновить цифры')} disabled={busy} loading={refresh.busy} onPress={() => refresh.run()} />
        </>
      ) : null}
      <Field label={t('Выводы отчёта')} value={text} onChangeText={setDraft} multiline editable={!busy} />
      <Button kind="secondary" label={t('Сохранить')} disabled={!dirty || busy} loading={save.busy} onPress={() => save.run()} />
      {aiAvailable ? <Button kind="secondary" label={t(text.trim() ? 'Переписать с ИИ' : 'Написать с ИИ')} disabled={busy} loading={redraft.busy}
        onPress={() => {
          if (!text.trim()) redraft.run();
          else confirm(t('Переписать с ИИ'), t('ИИ напишет выводы заново — текущий текст будет заменён.'), t('Переписать с ИИ'), () => redraft.run());
        }} /> : null}
      <Button label={t('Отправить тимлиду')} disabled={!text.trim() || busy} loading={send.busy} onPress={() =>
        confirm(t('Отправить тимлиду'), t('Отправить отчёт тимлиду? После отправки его нельзя будет изменить.'), t('Отправить'), () => send.run())} />
    </>
  );
}
