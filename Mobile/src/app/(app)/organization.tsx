import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { apiGet, apiSend } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { useUser } from '@/lib/session';
import { useAction } from '@/ui/feedback';
import { Button, Group, Info, Row } from '@/ui/kit';
import { Loaded, Page } from '@/ui/page';
import { Field, StateMessage } from '@/ui/primitives';
import { Sheet } from '@/ui/sheet';

interface Organization {
  name: string;
  slug: string;
  isActive: boolean;
  concurrencyToken: string;
}

const path = '/api/v1/organization';

export default function OrganizationScreen(): JSX.Element {
  const { t } = useT();
  const user = useUser();
  const allowed = user.role === 'Admin' && user.adminScope === 'Organization';
  const query = useQuery({ queryKey: ['organization', user.organization.id], queryFn: () => apiGet<Organization>(path), enabled: allowed });
  const [editing, setEditing] = useState<Organization | null>(null);

  if (!allowed) return <StateMessage title={t('Нет доступа')} />;

  return (
    <Page onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <Loaded query={query}>
        {(organization) => (
          <Group>
            <Info label={t('Название')} value={organization.name} />
            <Info label={t('Код')} value={organization.slug} />
            <Info label={t('Статус')} value={t(organization.isActive ? 'Активна' : 'Отключена')} />
            <Row title={t('Изменить название')} onPress={() => setEditing(organization)} />
          </Group>
        )}
      </Loaded>
      {editing ? <OrganizationName organization={editing} onClose={() => setEditing(null)} /> : null}
    </Page>
  );
}

function OrganizationName({ organization, onClose }: { organization: Organization; onClose: () => void }): JSX.Element {
  const { t } = useT();
  const [name, setName] = useState(organization.name);
  const save = useAction(
    () => apiSend<Organization>('PUT', path, { name: name.trim(), concurrencyToken: organization.concurrencyToken }),
    { success: 'Сохранено', onDone: onClose },
  );
  return (
    <Sheet open onClose={save.busy ? () => undefined : onClose} title={t('Изменить название')}>
      <Field label={t('Название организации')} value={name} onChangeText={setName} maxLength={120} />
      <Button label={t('Сохранить')} loading={save.busy} disabled={name.trim().length < 2 || name.trim() === organization.name} onPress={() => save.run()} />
    </Sheet>
  );
}
