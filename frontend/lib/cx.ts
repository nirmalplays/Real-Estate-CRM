/**
 * Safe style composition for React Native Web.
 * Drops `false` / `null` / `undefined` so style arrays never contain booleans
 * (avoids "CSSStyleDeclaration indexed property setter" crashes).
 */
import type { StyleProp } from 'react-native';

type Falsy = false | null | undefined;

export function cx(...parts: (StyleProp<any> | Falsy)[]): StyleProp<any> {
  const list = parts.filter(p => p != null && p !== false);
  if (list.length === 0) return undefined;
  if (list.length === 1) return list[0];
  return list;
}
