import { router } from 'expo-router';
import { Clock3, GripVertical } from 'lucide-react-native';
import { useRef, useState, type ComponentRef } from 'react';
import {
  Animated, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View,
  type GestureResponderEvent,
} from 'react-native';

import { Radius, Space } from '@/constants/theme';
import { useT } from '@/lib/i18n';
import { useColors } from '@/lib/useColors';
import { Badge, Group, Row, Section } from '@/ui/kit';
import { StatusPill } from '@/ui/primitives';

import type { Assignment } from './api';
import { isActionable } from './status';
import { useWorkProgress } from './workProgress';

type Lane = 'todo' | 'doing';
const LABELS: Record<Lane, string> = { todo: 'К выполнению', doing: 'В процессе' };
const LANES = ['todo', 'doing'] as const;

interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Drag {
  assignment: Assignment;
  source: Lane;
  origin: Point;
  bounds?: Bounds;
  active: boolean;
}

type Point = { x: number; y: number };

type DragHandlers = {
  start: (assignment: Assignment, source: Lane, position: Point) => void;
  move: (position: Point) => void;
  finish: (position?: Point) => void;
};

const DRAG_THRESHOLD = 7;
const pointOf = ({ nativeEvent: { pageX, pageY } }: GestureResponderEvent): Point => ({ x: pageX, y: pageY });

function laneAt(bounds: Bounds, x: number, y: number): Lane | null {
  const offset = x - bounds.x;
  if (offset < 0 || offset > bounds.width || y < bounds.y || y > bounds.y + bounds.height) return null;
  const middle = bounds.width / 2;
  if (Math.abs(offset - middle) < Space.sm / 2) return null;
  return offset < middle ? 'todo' : 'doing';
}

export function MentorBoard({ items, now, refreshing, onRefresh }: {
  items: Assignment[];
  now: number;
  refreshing: boolean;
  onRefresh: () => void;
}): JSX.Element {
  const { t, locale } = useT();
  const c = useColors();
  const work = useWorkProgress();
  const frame = useRef<ComponentRef<typeof View>>(null);
  const drag = useRef<Drag | null>(null);
  const [position] = useState(() => new Animated.ValueXY());
  const [lifted, setLifted] = useState<{ assignment: Assignment; width: number } | null>(null);
  const [target, setTarget] = useState<Lane | null>(null);
  const pending = work.isPending ? work.variables : undefined;

  const laneOf = (assignment: Assignment): Lane =>
    (pending?.assignment.id === assignment.id ? pending.inProgress : !!assignment.workStartedAt) ? 'doing' : 'todo';
  const active = items.filter((item) => isActionable(item.status)).sort((a, b) => Date.parse(a.currentDueAt) - Date.parse(b.currentDueAt));
  const review = items.filter((item) => item.status === 'Submitted' || item.status === 'InReview');
  const finished = items.filter((item) => item.status === 'Approved' || item.status === 'Cancelled')
    .sort((a, b) => (b.approvedAt ?? b.cancelledAt ?? '').localeCompare(a.approvedAt ?? a.cancelledAt ?? ''))
    .slice(0, 10);

  function change(assignment: Assignment, destination: Lane): void {
    if (!work.isPending && laneOf(assignment) !== destination) {
      work.mutate({ assignment, inProgress: destination === 'doing' });
    }
  }

  const handlers: DragHandlers = {
    start(assignment, source, origin) {
      if (work.isPending) return;
      const next: Drag = { assignment, source, origin, active: false };
      drag.current = next;
      frame.current?.measure((_left, _top, width, height, x, y) => {
        if (drag.current === next && width > 0) next.bounds = { x, y, width, height };
      });
    },
    move(point) {
      const current = drag.current;
      if (!current?.bounds) return;
      const { x, y, width } = current.bounds;
      if (!current.active && Math.hypot(point.x - current.origin.x, point.y - current.origin.y) < DRAG_THRESHOLD) return;

      const cardWidth = (width - Space.sm) / 2 - Space.sm * 2;
      position.setValue({ x: point.x - x - cardWidth / 2, y: point.y - y - 24 });
      const destination = laneAt(current.bounds, point.x, point.y);
      setTarget(destination === current.source ? null : destination);
      if (!current.active) {
        current.active = true;
        setLifted({ assignment: current.assignment, width: cardWidth });
      }
    },
    finish(point) {
      const current = drag.current;
      drag.current = null;
      setTarget(null);
      setLifted(null);
      if (!point || !current) return;
      if (!current.active) {
        if (Math.hypot(point.x - current.origin.x, point.y - current.origin.y) < DRAG_THRESHOLD) {
          change(current.assignment, current.source === 'todo' ? 'doing' : 'todo');
        }
        return;
      }
      if (!current.bounds) return;
      const destination = laneAt(current.bounds, point.x, point.y);
      if (destination && destination !== current.source) change(current.assignment, destination);
    },
  };

  return (
    <ScrollView
      scrollEnabled={!lifted}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} enabled={!lifted} tintColor={c.brand} />}
    >
      <Text style={{ color: c.textSecondary, fontSize: 13, lineHeight: 18 }}>
        {t('Перетащите карточку за ручку или нажмите на неё.')}
      </Text>
      <View ref={frame} collapsable={false} style={styles.board}>
        {LANES.map((lane) => {
          const cards = active.filter((item) => laneOf(item) === lane);
          const highlighted = target === lane;
          return (
            <View key={lane} style={[styles.lane, { backgroundColor: highlighted ? c.brandSoft : c.surfaceMuted, borderColor: highlighted ? c.brand : c.border }]}>
              <View style={styles.laneHeading}>
                <Text style={[styles.heading, { color: lane === 'doing' ? c.brand : c.text }]} accessibilityRole="header">{t(LABELS[lane])}</Text>
                <Text style={{ color: c.textSecondary, fontSize: 12 }}>{cards.length}</Text>
              </View>
              {cards.length === 0 ? (
                <Text style={[styles.empty, { color: c.textMuted }]}>{t(highlighted ? 'Отпустите карточку' : 'Пока пусто')}</Text>
              ) : cards.map((assignment) => (
                <View key={assignment.id} style={{ opacity: lifted?.assignment.id === assignment.id || pending?.assignment.id === assignment.id ? 0.4 : 1 }}>
                  <WorkCard assignment={assignment} now={now} lane={lane} handlers={handlers} disabled={work.isPending}
                    onMove={() => change(assignment, lane === 'todo' ? 'doing' : 'todo')} />
                </View>
              ))}
            </View>
          );
        })}
        {lifted ? (
          <Animated.View pointerEvents="none" importantForAccessibility="no-hide-descendants"
            style={[styles.lifted, { width: lifted.width, backgroundColor: c.surface, borderColor: c.brand, transform: position.getTranslateTransform() }]}>
            <Text style={[styles.cardTitle, { color: c.text }]} numberOfLines={2}>{lifted.assignment.title}</Text>
          </Animated.View>
        ) : null}
      </View>
      {([{ label: 'На проверке', assignments: review }, { label: 'Завершённые', assignments: finished }]).map(({ label, assignments }) =>
        assignments.length ? (
          <Section key={label} title={t(label)}>
            <Group>
              {assignments.map((assignment) => (
                <Row key={assignment.id} title={assignment.title} subtitle={new Date(assignment.approvedAt ?? assignment.cancelledAt ?? assignment.firstSubmittedAt ?? assignment.currentDueAt).toLocaleDateString(locale)}
                  meta={<StatusPill status={assignment.status} />} onPress={() => openAssignment(assignment.id)} />
              ))}
            </Group>
          </Section>
        ) : null,
      )}
    </ScrollView>
  );
}

function openAssignment(id: string): void {
  router.push({ pathname: '/assignment/[id]', params: { id } });
}

function WorkCard({ assignment, now, lane, handlers, disabled, onMove }: {
  assignment: Assignment;
  now: number;
  lane: Lane;
  handlers: DragHandlers;
  disabled: boolean;
  onMove: () => void;
}): JSX.Element {
  const c = useColors();
  const { t, locale } = useT();
  const due = new Date(assignment.currentDueAt);
  const overdue = assignment.status === 'Overdue' || due.getTime() < now;
  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
      <Pressable style={styles.cardBody} onPress={() => openAssignment(assignment.id)} accessibilityRole="button">
        <Text style={[styles.cardTitle, { color: c.text }]} numberOfLines={3}>{assignment.title}</Text>
        <View style={styles.due}>
          <Clock3 size={13} color={overdue ? c.danger : c.textMuted} />
          <Text style={{ color: overdue ? c.danger : c.textSecondary, fontSize: 12 }}>
            {due.toLocaleDateString(locale, { day: 'numeric', month: 'short' })}
          </Text>
        </View>
        {assignment.status === 'NeedsRework' || (assignment.status === 'Overdue' && assignment.firstSubmittedAt) ? (
          <Badge tone="warning" label={t('На доработке')} />
        ) : null}
        {overdue ? <Badge tone="danger" label={t('Просрочено')} /> : null}
      </Pressable>
      <DragHandle assignment={assignment} lane={lane} handlers={handlers} disabled={disabled} onMove={onMove} />
    </View>
  );
}

function DragHandle({ assignment, lane, handlers, disabled, onMove }: {
  assignment: Assignment;
  lane: Lane;
  handlers: DragHandlers;
  disabled: boolean;
  onMove: () => void;
}): JSX.Element {
  const { t } = useT();
  const c = useColors();

  return (
    <View style={styles.handle} accessible accessibilityRole="button"
      onStartShouldSetResponder={() => !disabled}
      onResponderGrant={(event) => handlers.start(assignment, lane, pointOf(event))}
      onResponderMove={(event) => handlers.move(pointOf(event))}
      onResponderRelease={(event) => handlers.finish(pointOf(event))}
      onResponderTerminate={() => handlers.finish()}
      onResponderTerminationRequest={() => false}
      accessibilityLabel={t(lane === 'todo' ? 'Начать работу' : 'Вернуть к выполнению')}
      accessibilityState={{ disabled }}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={({ nativeEvent }) => { if (nativeEvent.actionName === 'activate' && !disabled) onMove(); }}>
      <GripVertical size={19} color={c.textMuted} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: Space.lg, gap: Space.md, paddingBottom: Space.xxl },
  board: { flexDirection: 'row', gap: Space.sm },
  lane: { flex: 1, gap: Space.sm, minHeight: 180, padding: Space.sm, borderWidth: 1, borderRadius: Radius.lg },
  laneHeading: { flexDirection: 'row', alignItems: 'baseline', gap: Space.xs, paddingBottom: Space.xs },
  heading: { flex: 1, fontSize: 14, fontWeight: '700' },
  empty: { fontSize: 13, paddingVertical: Space.md },
  card: { borderWidth: 1, borderRadius: Radius.md },
  cardBody: { padding: Space.sm, paddingBottom: 0, gap: Space.xs, alignItems: 'flex-start' },
  cardTitle: { fontSize: 14, fontWeight: '600', lineHeight: 19 },
  due: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  handle: { width: 48, height: 48, alignSelf: 'flex-end', alignItems: 'center', justifyContent: 'center' },
  lifted: { position: 'absolute', top: 0, left: 0, zIndex: 2, elevation: 5, borderWidth: 1, padding: Space.md, borderRadius: Radius.md },
});
