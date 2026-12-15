import * as DocumentPicker from 'expo-document-picker';
import { FileUp, Paperclip, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { submitWork } from '@/api/assignments';
import { Radius, Space } from '@/constants/theme';
import { useT } from '@/lib/i18n';
import { useColors } from '@/lib/useColors';
import { useAction, useToast } from '@/ui/feedback';
import { Button, Card } from '@/ui/kit';
import { Field } from '@/ui/primitives';

/** The executor hands in the work: a file, a comment, or both. */
export function SubmitPanel({ assignmentId }: { assignmentId: string }): JSX.Element {
  const c = useColors();
  const { t } = useT();
  const toast = useToast();
  const [file, setFile] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [comment, setComment] = useState('');
  const [picking, setPicking] = useState(false);
  const send = useAction(() => submitWork(assignmentId, file, comment), {
    success: 'Работа отправлена на проверку',
    onDone: () => {
      setFile(null);
      setComment('');
    },
  });

  async function pick(): Promise<void> {
    setPicking(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/octet-stream'],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const next = result.assets[0];
      if (!/\.(pdf|pptx)$/i.test(next.name)) {
        toast(t('Допустимые форматы: PDF и PPTX'), true);
        return;
      }
      if (next.size != null && next.size > 50 * 1024 * 1024) {
        toast(t('Файл должен быть не больше 50 МБ'), true);
        return;
      }
      setFile(next);
    } catch {
      toast(t('Не удалось открыть файл'), true);
    } finally {
      setPicking(false);
    }
  }

  return (
    <Card style={{ gap: Space.md }}>
      <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>{t('Сдать работу')}</Text>
      {file ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Space.sm, backgroundColor: c.surfaceMuted, borderRadius: Radius.md, padding: Space.md }}>
          <Paperclip size={18} color={c.textSecondary} />
          <Text style={{ flex: 1, color: c.text }} numberOfLines={1}>{file.name}</Text>
          <Pressable onPress={() => setFile(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Убрать файл')}>
            <X size={18} color={c.textMuted} />
          </Pressable>
        </View>
      ) : (
        <Button kind="secondary" icon={FileUp} label={t('Выбрать файл')} loading={picking} disabled={send.busy} onPress={() => void pick()} />
      )}
      <Field label={t('Комментарий')} value={comment} onChangeText={setComment} multiline maxLength={2000} placeholder={t('Что сделано')} />
      <Button label={t('Отправить на проверку')} onPress={() => send.run()} loading={send.busy} disabled={picking || (!file && comment.trim().length === 0)} />
    </Card>
  );
}
