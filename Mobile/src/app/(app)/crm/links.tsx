import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { getCrmLinks, linkCrmBranch, linkCrmMentor, type CrmBranchLink, type CrmLinks, type CrmMentorLink } from '@/api/crm';
import { useT } from '@/lib/i18n';
import { useUser } from '@/lib/session';
import { useAction, useConfirm } from '@/ui/feedback';
import { Badge, Button, Chips, Group, Row, SearchBar } from '@/ui/kit';
import { Loaded, Page } from '@/ui/page';
import { StateMessage } from '@/ui/primitives';
import { Select, Sheet } from '@/ui/sheet';

type Selection = { kind: 'mentor'; item: CrmMentorLink } | { kind: 'branch'; item: CrmBranchLink };

export default function CrmLinksScreen(): JSX.Element {
  const { t } = useT();
  const user = useUser();
  const allowed = user.role === 'Admin' && user.adminScope === 'Organization';
  const query = useQuery({ queryKey: ['crm', 'links'], queryFn: getCrmLinks, enabled: allowed });
  const [section, setSection] = useState<'mentor' | 'branch'>('mentor');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Selection | null>(null);

  if (!allowed) return <StateMessage title={t('Нет доступа')} />;
  return (
    <Page onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <Chips value={section} onChange={setSection} options={[{ value: 'mentor', label: t('Менторы') }, { value: 'branch', label: t('Филиалы') }]} />
      <SearchBar value={search} onChange={setSearch} placeholder={t('Поиск')} />
      <Loaded query={query}>
        {(links) => {
          const needle = search.trim().toLowerCase();
          const mentors = section === 'mentor' ? links.mentors.filter((item) => `${item.fullName} ${item.branch ?? ''} ${item.linkedUserName ?? ''}`.toLowerCase().includes(needle)) : [];
          const branches = section === 'branch' ? links.branches.filter((item) => `${item.name} ${item.linkedBranchName ?? ''}`.toLowerCase().includes(needle)) : [];
          return (
            <>
              {mentors.length === 0 && branches.length === 0 ? <StateMessage title={t('Ничего не найдено')} /> : (
                <Group>
                  {mentors.map((item) => <Row key={item.crmMentorId} title={item.fullName} subtitle={item.linkedUserName ?? item.branch}
                    meta={<Badge label={t(item.linkedUserId ? 'Связано' : 'Без связи')} tone={item.linkedUserId ? 'success' : 'neutral'} />}
                    onPress={() => setEditing({ kind: 'mentor', item })} />)}
                  {branches.map((item) => <Row key={item.crmBranchId} title={item.name} subtitle={item.linkedBranchName}
                    meta={<Badge label={t(item.linkedBranchId ? 'Связано' : 'Без связи')} tone={item.linkedBranchId ? 'success' : 'neutral'} />}
                    onPress={() => setEditing({ kind: 'branch', item })} />)}
                </Group>
              )}
              {editing ? <EditLink selection={editing} links={links} onClose={() => setEditing(null)} /> : null}
            </>
          );
        }}
      </Loaded>
    </Page>
  );
}

function EditLink({ selection, links, onClose }: { selection: Selection; links: CrmLinks; onClose: () => void }): JSX.Element {
  const { t } = useT();
  const confirm = useConfirm();
  const current = selection.kind === 'mentor' ? selection.item.linkedUserId : selection.item.linkedBranchId;
  const suggested = selection.kind === 'mentor' ? selection.item.suggestedUserId : selection.item.suggestedBranchId;
  const options = selection.kind === 'mentor'
    ? links.users.filter((user) => user.crmMentorId == null || user.id === current)
      .map((user) => ({ value: user.id, label: user.fullName, hint: user.branch }))
    : links.mentoraBranches.filter((branch) => branch.crmBranchId == null || branch.id === current)
      .map((branch) => ({ value: branch.id, label: branch.name }));
  const initial = options.find((option) => option.value === (current ?? suggested));
  const [value, setValue] = useState(initial?.value ?? null);
  const save = useAction((id: string | null) => selection.kind === 'mentor'
    ? linkCrmMentor(selection.item.crmMentorId, id)
    : linkCrmBranch(selection.item.crmBranchId, id), { success: 'Сохранено', onDone: onClose });
  return (
    <Sheet open onClose={save.busy ? () => undefined : onClose} title={selection.kind === 'mentor' ? selection.item.fullName : selection.item.name}>
      <Select label={t(selection.kind === 'mentor' ? 'Пользователь RAVAND' : 'Филиал RAVAND')} value={value} options={options} onChange={setValue} disabled={save.busy} />
      <Button label={t('Сохранить')} disabled={!value || value === current} loading={save.busy} onPress={() => save.run(value)} />
      {current ? <Button kind="danger" label={t('Убрать связь')} disabled={save.busy} onPress={() =>
        confirm(t('Убрать связь'), t('Связь с RAVAND будет удалена.'), t('Убрать связь'), () => save.run(null), true)} /> : null}
    </Sheet>
  );
}
