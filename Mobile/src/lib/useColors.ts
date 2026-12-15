import { useSyncExternalStore } from 'react';
import { Platform, useColorScheme } from 'react-native';

import { Colors, type Palette } from '@/constants/theme';
import { secureStorage } from '@/lib/secureStorage';

export type Appearance = 'system' | 'light' | 'dark';
const APPEARANCE_KEY = 'ravand.appearance';
let appearance: Appearance = 'system';
const listeners = new Set<() => void>();

function publish(next: Appearance): void {
  if (next === appearance) return;
  appearance = next;
  listeners.forEach((listener) => listener());
}

let changed = false;
void secureStorage.get(APPEARANCE_KEY).then((saved) => {
  if (!changed && (saved === 'light' || saved === 'dark')) publish(saved);
}).catch(() => undefined);

export function setAppearance(next: Appearance): void {
  changed = true;
  publish(next);
  void secureStorage.set(APPEARANCE_KEY, next).catch(() => undefined);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAppearance(): Appearance {
  return useSyncExternalStore(subscribe, () => appearance, () => appearance);
}

export function useAppColorScheme(): 'light' | 'dark' {
  const system = useColorScheme();
  const preference = useAppearance();
  return preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;
}

export function useColors(): Palette {
  return Colors[useAppColorScheme()];
}

/** On web (the development preview) native tabs render as a bar over the top of the screen. */
export const WEB_TAB_BAR_INSET = Platform.OS === 'web' ? 56 : 0;
