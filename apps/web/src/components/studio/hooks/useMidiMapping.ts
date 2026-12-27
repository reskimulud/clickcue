import { useEffectEvent, useLayoutEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  detectPress,
  mappedAction,
  parseMappings,
  type Control,
  type Mappings,
  type MidiAction,
} from '@/lib/midi';
import { readPreference, savePreference } from '@/lib/preferences';
import type { Playback } from './usePlayback';
import { editingText } from './useEditorShortcuts';

export function useMidiMapping(input: MIDIInput, playback: Playback, sectionCount: number) {
  const key = 'clickcue.midi.v1.' + input.id;
  const [mappings, setMappings] = useState(() => parseMappings(readPreference(key)));
  const [learning, setLearning] = useState<MidiAction | null>(null);
  const [conflict, setConflict] = useState<MidiAction | null>(null);

  function learn(action: MidiAction | null) {
    setConflict(null);
    setLearning(action);
  }

  function save(next: Mappings) {
    learn(null);
    setMappings(next);
    savePreference(key, JSON.stringify(next));
  }

  function clear(action: MidiAction) {
    const next = { ...mappings };
    delete next[action];
    save(next);
  }

  const press = useEffectEvent((control: Control) => {
    const target = document.activeElement;
    if (
      document.hidden ||
      document.querySelector('dialog[open],[aria-modal="true"]') ||
      (target instanceof HTMLElement &&
        !target.matches('input[type=checkbox]') &&
        editingText(target))
    )
      return;
    const action = mappedAction(mappings, control);
    if (learning) {
      if (action && action !== learning) setConflict(action);
      else save({ ...mappings, [learning]: control });
      return;
    }
    if (!action) return;
    const { playing, liveSection, stopPlayback, startPlayback, goToSection } = playback;
    if (action === 'stop' || (action === 'toggle' && playing)) stopPlayback();
    else if (action === 'play' || action === 'toggle') {
      if (!playing) void startPlayback(liveSection);
    } else {
      const index = liveSection + (action === 'next' ? 1 : -1);
      if (index >= 0 && index < sectionCount) goToSection(index);
    }
  });

  useLayoutEffect(() => {
    const held = new Set<string>();
    function message(event: MIDIMessageEvent) {
      if (input.state !== 'connected' || input.connection !== 'open') return;
      const control = detectPress(held, event.data);
      // A burst may contain Learn followed by another press or Play then Stop.
      if (control) flushSync(() => press(control));
    }
    input.addEventListener('midimessage', message);
    return () => input.removeEventListener('midimessage', message);
  }, [input]);

  return { mappings, learning, conflict, learn, clear, reset: () => save({}) };
}
