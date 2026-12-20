import React, { useMemo } from 'react';
import { browserRuntimeHeaders } from '../../lib/supabaseRuntimeContext';
import type { PilotWeek } from '../../data/pilotDashboardContent';
import {
  formatWeekUnlockStatus,
  getUnlockedWeek,
  resolvePilotStartDate,
  resolveWeekStatus,
} from '../../lib/pilotWeekUnlock';
import { readActivePilotProgram } from '../../config/activePilotProgram';
import { readActivePortalRole } from '../../config/portalContext';
import { trackWeeklyModuleDownloaded } from '../../lib/analytics';
import PilotStatusPill from './PilotStatusPill';

type PilotWeekCardProps = {
  week: PilotWeek;
};

export default function PilotWeekCard({ week }: PilotWeekCardProps) {
  const activeProgram = readActivePilotProgram();
  const pilotStartDate = resolvePilotStartDate(activeProgram);
  const unlockedWeek = getUnlockedWeek(pilotStartDate);

  const status = useMemo(
    () => resolveWeekStatus(week.week, pilotStartDate),
    [week.week, pilotStartDate],
  );

  const isLocked = status === 'locked';
  const unlockLabel = formatWeekUnlockStatus(week.week, pilotStartDate);
  const pillTone =
    status === 'available' ? 'available' : week.status === 'complete' ? 'complete' : 'locked';
  const pillLabel = isLocked ? unlockLabel : status === 'available' ? 'Available now' : 'Complete';
  const shouldDownloadKit = week.kitHref.startsWith('/downloads/');

  return (
    <article className={`pilot-dash-weekCard${isLocked ? ' pilot-dash-weekCard--locked' : ''}`}>
      <div className="pilot-dash-weekHead">
        <div>
          <p className="pilot-dash-weekNum">Week {week.week}</p>
          <h3 className="pilot-dash-weekTitle">{week.title}</h3>
          <p className="pilot-dash-weekSel">SEL Focus: {week.selFocus}</p>
        </div>
        <PilotStatusPill status={pillLabel} tone={pillTone} showLock={isLocked} />
      </div>

      {isLocked && week.week === unlockedWeek + 1 ? (
        <p className="pilot-dash-weekUnlockHint">{unlockLabel}</p>
      ) : null}

      {isLocked ? (
        <span className="pilot-dash-cta pilot-dash-cta--disabled pilot-weekCta">{week.kitCta}</span>
      ) : (
        <a
          href={week.kitHref}
          download={shouldDownloadKit ? '' : undefined}
          className="pilot-dash-cta pilot-weekCta"
          onClick={(event) => {
            trackWeeklyModuleDownloaded({
              week: week.week,
              title: week.title,
              role: readActivePortalRole() ?? 'facilitator',
            });
            if (week.kitHref.startsWith('/downloads/') || week.kitHref === '#') return;
            event.preventDefault();
            void fetch('/.netlify/functions/academy-protected-asset', {
              method: 'POST',
              credentials: 'include',
              headers: {
                'Content-Type': 'application/json',
                ...browserRuntimeHeaders(),
              },
              body: JSON.stringify({ weekNumber: week.week, path: week.kitHref }),
            })
              .then((response) => response.json())
              .then((payload) => {
                if (payload?.signedUrl) window.open(payload.signedUrl, '_blank', 'noopener,noreferrer');
              })
              .catch(() => undefined);
          }}
        >
          {week.kitCta}
        </a>
      )}
    </article>
  );
}
