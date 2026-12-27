import { useCallback, useEffect, useRef, useState } from 'react';

type Status =
  | 'off'
  | 'unsupported'
  | 'requesting'
  | 'denied'
  | 'select'
  | 'opening'
  | 'connected'
  | 'lost'
  | 'failed';

function inputs(access: MIDIAccess) {
  return Array.from(access.inputs.values()).filter((input) => input.state === 'connected');
}

export function useMidiController() {
  const [status, setStatus] = useState<Status>(() =>
    typeof navigator.requestMIDIAccess === 'function' ? 'off' : 'unsupported',
  );
  const [access, setAccess] = useState<MIDIAccess | null>(null);
  const [devices, setDevices] = useState<MIDIInput[]>([]);
  const [input, setInput] = useState<MIDIInput | null>(null);
  const generation = useRef(0);
  const selected = useRef<MIDIInput | null>(null);

  function release() {
    generation.current++;
    const port = selected.current;
    selected.current = null;
    // A removed device may already be closed by the OS.
    if (port) void port.close().catch(() => undefined);
  }

  const disconnect = useCallback(() => {
    release();
    setInput(null);
    setDevices([]);
    setAccess(null);
    setStatus('off');
  }, []);

  useEffect(() => {
    window.addEventListener('pagehide', disconnect);
    return () => {
      window.removeEventListener('pagehide', disconnect);
      release();
    };
  }, [disconnect]);

  useEffect(() => {
    if (!access) return;
    const refresh = () => {
      const available = inputs(access);
      setDevices(available);
      if (selected.current && !available.includes(selected.current)) {
        release();
        setInput(null);
        setStatus('lost');
      }
    };
    access.addEventListener('statechange', refresh);
    return () => access.removeEventListener('statechange', refresh);
  }, [access]);

  async function connect() {
    const request = ++generation.current;
    setStatus('requesting');
    try {
      const granted = await navigator.requestMIDIAccess({ sysex: false });
      if (generation.current !== request) return;
      setAccess(granted);
      setDevices(inputs(granted));
      setStatus('select');
    } catch (error) {
      if (generation.current === request)
        setStatus(
          error instanceof DOMException && ['NotAllowedError', 'SecurityError'].includes(error.name)
            ? 'denied'
            : 'failed',
        );
    }
  }

  async function choose(port: MIDIInput) {
    release();
    setInput(null);
    selected.current = port;
    const request = generation.current;
    setStatus('opening');
    try {
      await port.open();
      if (generation.current !== request) {
        if (selected.current !== port) void port.close().catch(() => undefined);
        return;
      }
      if (port.state !== 'connected') {
        release();
        setStatus('lost');
        return;
      }
      setInput(port);
      setStatus('connected');
    } catch {
      if (generation.current !== request) return;
      release();
      setStatus('failed');
    }
  }

  return { status, devices, input, connect, disconnect, choose, hasAccess: !!access };
}
