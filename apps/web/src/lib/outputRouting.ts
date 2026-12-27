export type Output = 'stereo' | 'left' | 'right';

// Keep the stereo path intact. Each mono leg uses Web Audio's speakers
// downmix (mono unchanged, stereo averaged) before the discrete merger.
export function connectOutput(input: AudioNode, master: AudioNode, initial: Output = 'stereo') {
  const ctx = input.context;
  const merger = ctx.createChannelMerger(2);
  const stereo = ctx.createGain();
  const left = ctx.createGain();
  const right = ctx.createGain();
  const paths = { stereo, left, right };
  for (const [name, node] of Object.entries(paths)) {
    node.gain.value = Number(name === initial);
    if (name !== 'stereo') {
      node.channelCount = 1;
      node.channelCountMode = 'explicit';
    }
    input.connect(node);
  }
  stereo.connect(master);
  left.connect(merger, 0, 0);
  right.connect(merger, 0, 1);
  merger.connect(master);

  let current = initial;
  return (next: Output = 'stereo') => {
    if (next === current) return;
    current = next;
    // Crossfade at constant summed gain, including rapid changes mid-ramp.
    const now = ctx.currentTime;
    for (const [name, { gain }] of Object.entries(paths)) {
      const value = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(value, now);
      gain.linearRampToValueAtTime(Number(name === next), now + 0.012);
    }
  };
}
