import assert from 'node:assert/strict';
import test from 'node:test';
import { readPreference, savePreference, subscribePreferences } from '../src/lib/preferences';

test('notify local and cross-tab changes, unsubscribe, and recover after blocked writes', (t) => {
  const events = new EventTarget();
  let blocked = true;
  const data = new Map<string, string>();
  Object.assign(globalThis, {
    window: Object.assign(events, {
      localStorage: {
        getItem(key: string) {
          if (blocked) throw new Error('denied');
          return data.get(key) ?? null;
        },
        setItem(key: string, value: string) {
          if (blocked) throw new Error('denied');
          data.set(key, value);
        },
      },
    }),
  });
  t.after(() => {
    Reflect.deleteProperty(globalThis, 'window');
  });
  const updates: (string | null)[] = [];
  const unsubscribe = subscribePreferences(() => updates.push(readPreference('locale')));
  assert.equal(readPreference('locale'), null);
  savePreference('locale', 'id');
  assert.equal(data.size, 0);
  blocked = false;
  savePreference('locale', 'en');
  assert.equal(data.get('locale'), 'en');
  data.set('locale', 'id');
  events.dispatchEvent(new Event('storage'));
  unsubscribe();
  savePreference('locale', 'en');
  events.dispatchEvent(new Event('storage'));
  assert.deepEqual(updates, ['id', 'en', 'id']);
});
