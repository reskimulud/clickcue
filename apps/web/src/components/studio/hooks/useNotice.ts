import { useEffect, useState } from 'react';

type Notice = { kind: 'ok' | 'err'; text: string } | null;
export function useNotice() {
  const [notice, setNotice] = useState<Notice>(null);
  function notify(text: string, kind: 'ok' | 'err' = 'ok') {
    setNotice({ kind, text });
  }

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), notice.kind === 'err' ? 8000 : 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  return { notice, notify, setNotice };
}
