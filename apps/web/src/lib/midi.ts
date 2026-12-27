export const actions = ['toggle', 'play', 'stop', 'previous', 'next'] as const;
export type MidiAction = (typeof actions)[number];
export type Control = { kind: 'note' | 'cc'; channel: number; number: number };
export type Mappings = Partial<Record<MidiAction, Control>>;

function valid(value: unknown): value is Control {
  if (!value || typeof value !== 'object') return false;
  const { kind, channel, number } = value as Partial<Control>;
  return (
    (kind === 'note' || kind === 'cc') &&
    typeof channel === 'number' &&
    Number.isInteger(channel) &&
    channel >= 1 &&
    channel <= 16 &&
    typeof number === 'number' &&
    Number.isInteger(number) &&
    number >= 0 &&
    number <= 127
  );
}

export function mappedAction(mappings: Mappings, control: Control) {
  return actions.find((action) => {
    const entry = mappings[action];
    return (
      entry?.kind === control.kind &&
      entry.channel === control.channel &&
      entry.number === control.number
    );
  });
}

export function parseMappings(raw: string | null): Mappings {
  if (!raw) return {};
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== 'object') return {};
    const mappings: Mappings = {};
    for (const action of actions) {
      const entry = (data as Record<string, unknown>)[action];
      if (entry === undefined) continue;
      // Don't arm ambiguous controls from malformed preferences.
      if (!valid(entry) || mappedAction(mappings, entry)) return {};
      const { kind, channel, number } = entry;
      mappings[action] = { kind, channel, number };
    }
    return mappings;
  } catch {
    return {};
  }
}

// One detector per open port. Consume releases even while transport is blocked.
export function detectPress(held: Set<string>, data: Uint8Array | null) {
  if (data?.length !== 3) return;
  const [status, number, value] = data;
  if (number > 127 || value > 127) return;
  const type = status >> 4;
  if (type !== 8 && type !== 9 && type !== 11) return;
  const channel = (status & 15) + 1;
  const kind = type === 11 ? 'cc' : 'note';
  const key = `${kind}:${channel}:${number}`;
  const down = type === 11 ? value >= 64 : type === 9 && value > 0;
  if (!down) {
    held.delete(key);
    return;
  }
  if (held.has(key)) return;
  held.add(key);
  return { kind, channel, number } as const;
}
