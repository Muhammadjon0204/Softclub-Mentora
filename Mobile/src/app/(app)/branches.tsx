import { useQuery } from '@tanstack/react-query';
import { Building2, Plus } from 'lucide-react-native';
import { useState } from 'react';

import { listUsers } from '@/api/users';
import { listCategories } from '@/api/categories';
import { useT } from '@/lib/i18n';
import { useUser } from '@/lib/session';
import { apiGet, apiSend, type Paged } from '@/lib/api';
import { useAction, useConfirm } from '@/ui/feedback';
import { Badge, Button, Fab, Group, Info, Row } from '@/ui/kit';
import { Loaded, Page } from '@/ui/page';
import { Field, StateMessage } from '@/ui/primitives';
import { Sheet } from '@/ui/sheet';

interface BranchDetails {
  id: string;
  name: string;
  code: string;
  address?: string | null;
  timeZoneId: string;
  isHeadOffice: boolean;
  isActive: boolean;
  concurrencyToken: string;
}

export default function BranchesScreen(): JSX.Element {
  const { t } = useT();
  const me = useUser();
  const confirm = useConfirm();
  const allowed = me.role === 'Admin' && me.adminScope === 'Organization';
  const query = useQuery({ queryKey: ['branches', 'details'], queryFn: () => apiGet<Paged<BranchDetails>>('/api/v1/branches?pageSize=100'), enabled: allowed });
  const users = useQuery({ queryKey: ['users', me.id], queryFn: listUsers, enabled: allowed });
  const categories = useQuery({ queryKey: ['categories', me.id], queryFn: listCategories, enabled: allowed });
  const [selected, setSelected] = useState<BranchDetails | null>(null);
  const [form, setForm] = useState<'create' | BranchDetails | null>(null);
  const toggle = useAction(
    (branch: BranchDetails) =>
      apiSend('POST', `/api/v1/branches/${branch.id}/${branch.isActive ? 'deactivate' : 'activate'}`, {
        concurrencyToken: branch.concurrencyToken,
        ...(branch.isActive ? { confirmActiveUsers: true } : {}),
      }, branch.id),
    { success: 'Сохранено', onDone: () => setSelected(null) },
  );
  const count = (branchId: string, role?: string) => (users.data ?? []).filter((u) => u.branchId === branchId && u.isActive && (!role || u.role === role)).length;

  if (!allowed) return <StateMessage title={t('Нет доступа')} />;

  return (
    <Page onRefresh={() => void query.refetch()} refreshing={query.isRefetching}
      floating={<Fab icon={Plus} label={t('Создать филиал')} onPress={() => setForm('create')} />}>
      <Loaded query={query}>
        {(page) => (
          <Group>
            {page.items.map((b) => (
              <Row
                key={b.id}
                title={b.name}
                subtitle={`${t('Пользователи')}: ${count(b.id)} · ${t('Направления')}: ${(categories.data ?? []).filter((x) => x.branchId === b.id && x.isActive).length}`}
                icon={Building2}
                iconTone={b.isActive ? 'brand' : 'neutral'}
                meta={b.isHeadOffice ? <Badge tone="brand" label={t('Головной офис')} /> : b.isActive ? undefined : <Badge label={t('Отключён')} />}
                onPress={() => setSelected(b)}
              />
            ))}
          </Group>
        )}
      </Loaded>
      {selected ? (
        <Sheet open onClose={() => setSelected(null)} title={selected.name}>
          <Group>
            <Info label={t('Код')} value={selected.code} />
            {selected.address ? <Info label={t('Адрес')} value={selected.address} /> : null}
            <Info label={t('Часовой пояс')} value={selected.timeZoneId} />
            <Info label={t('Тимлиды')} value={String(count(selected.id, 'Lead'))} />
            <Info label={t('Менторы')} value={String(count(selected.id, 'Mentor'))} />
          </Group>
          <Button kind="secondary" label={t('Редактировать филиал')} onPress={() => {
            setForm(selected);
            setSelected(null);
          }} />
          {!selected.isHeadOffice ? (
            <Button
              kind={selected.isActive ? 'danger' : 'primary'}
              label={t(selected.isActive ? 'Отключить филиал' : 'Включить филиал')}
              loading={toggle.busy}
              onPress={() =>
                selected.isActive
                  ? confirm(t('Отключить филиал?'), t('Его сотрудники не смогут работать, пока вы не включите его снова.'), t('Отключить'), () => toggle.run(selected), true)
                  : toggle.run(selected)
              }
            />
          ) : null}
        </Sheet>
      ) : null}
      {form !== null ? <BranchForm branch={form === 'create' ? null : form} onClose={() => setForm(null)} /> : null}
    </Page>
  );
}

function BranchForm({ branch, onClose }: { branch: BranchDetails | null; onClose: () => void }): JSX.Element {
  const { t } = useT();
  const [name, setName] = useState(branch?.name ?? '');
  const [code, setCode] = useState(branch?.code ?? '');
  const [address, setAddress] = useState(branch?.address ?? '');
  const [timeZone, setTimeZone] = useState(branch?.timeZoneId ?? 'Asia/Dushanbe');
  const validCode = /^[a-z0-9-]{2,20}$/i.test(code.trim());
  const save = useAction(() => {
    const fields = { name: name.trim(), code: code.trim().toUpperCase(), address: address.trim() || null, timeZoneId: timeZone.trim() };
    return branch
      ? apiSend<BranchDetails>('PUT', `/api/v1/branches/${branch.id}`, { ...fields, code: branch.code, concurrencyToken: branch.concurrencyToken }, branch.id)
      : apiSend<BranchDetails>('POST', '/api/v1/branches', fields);
  }, { success: 'Сохранено', onDone: onClose });

  return (
    <Sheet open onClose={save.busy ? () => undefined : onClose} title={t(branch ? 'Редактировать филиал' : 'Создать филиал')}>
      <Field label={t('Название')} value={name} onChangeText={setName} maxLength={120} />
      {branch ? <Info label={t('Код')} value={branch.code} /> : (
        <Field label={t('Код')} value={code} onChangeText={setCode} maxLength={20} autoCapitalize="characters" autoCorrect={false}
          error={code.length > 0 && !validCode ? t('Только латинские буквы, цифры и дефис') : undefined} />
      )}
      <Field label={t('Адрес')} value={address} onChangeText={setAddress} maxLength={250} />
      <Field label={t('Часовой пояс')} value={timeZone} onChangeText={setTimeZone} autoCapitalize="none" autoCorrect={false} />
      <Button label={t('Сохранить')} loading={save.busy} disabled={name.trim().length < 2 || (!branch && !validCode) || !timeZone.trim()} onPress={() => save.run()} />
    </Sheet>
  );
}
