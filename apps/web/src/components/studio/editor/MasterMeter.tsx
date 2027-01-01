import type { RefObject } from 'react';
import type { PlaybackEngine } from '@/lib/audio';
import type { Translate } from '../types';
import LevelMeter from './LevelMeter';

export default function MasterMeter({
  engineRef,
  active,
  tt,
}: {
  engineRef: RefObject<PlaybackEngine | null>;
  active: boolean;
  tt: Translate;
}) {
  return (
    <div className="master-meter" aria-label={tt('aria.master-level')}>
      <div className="master-head">{tt('arrange.master-db')}</div>
      <div className="master-body">
        <LevelMeter engineRef={engineRef} source="master" active={active} vertical />
        <div className="master-scale" aria-hidden="true">
          <span>0</span>
          <span>−12</span>
          <span>−24</span>
          <span>−48</span>
          <span>−60</span>
        </div>
      </div>
    </div>
  );
}
