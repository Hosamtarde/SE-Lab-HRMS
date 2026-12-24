import { cn } from '../../lib/cn';

interface WorkdayRibbonProps {
  checkIn: string;
  checkOut: string | null;
  now: Date;
}

const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

export function WorkdayRibbon({ checkIn, checkOut, now }: WorkdayRibbonProps) {
  const current = now.getHours() * 60 + now.getMinutes();
  const startMinutes = toMinutes(checkIn);
  const endMinutes = checkOut ? toMinutes(checkOut) : Math.max(current, startMinutes);
  const from = Math.min(8 * 60, Math.floor(startMinutes / 60) * 60);
  const to = Math.max(16 * 60, Math.ceil(endMinutes / 60) * 60);
  const span = to - from;
  const pos = (minutes: number) => ((minutes - from) / span) * 100;
  const fillStart = pos(startMinutes);
  const fillEnd = pos(endMinutes);
  const hours = Array.from({ length: span / 60 + 1 }, (_, index) => from / 60 + index);
  const label = checkOut
    ? `Worked from ${checkIn.slice(0, 5)} to ${checkOut.slice(0, 5)}`
    : `Working since ${checkIn.slice(0, 5)}`;

  return (
    <div className="w-full">
      <div className="relative" role="img" aria-label={label}>
        <div className="relative h-3 overflow-hidden rounded-full bg-ink-100">
          <div
            className="absolute inset-y-0 rounded-full bg-brand-600 transition-[width] duration-200"
            style={{ left: `${fillStart}%`, width: `${Math.max(0, fillEnd - fillStart)}%` }}
          />
          {!checkOut && (
            <div
              className="absolute inset-y-0 bg-[repeating-linear-gradient(135deg,var(--color-brand-200)_0_3px,transparent_3px_7px)] opacity-70"
              style={{ left: `${fillEnd}%`, width: `${100 - fillEnd}%` }}
            />
          )}
        </div>
        {!checkOut && (
          <span
            className="absolute top-1/2 size-4 -translate-y-1/2 rounded-full bg-white ring-2 ring-brand-700"
            style={{ left: `calc(${fillEnd}% - 8px)` }}
            aria-hidden="true"
          />
        )}
      </div>
      <div className="relative mt-1 h-4" aria-hidden="true">
        {hours.map((hour) => (
          <span
            key={hour}
            className={cn(
              'tabular absolute -translate-x-1/2 text-xs text-ink-500',
              hour === hours[0] && 'translate-x-0',
              hour === hours[hours.length - 1] && '-translate-x-full',
            )}
            style={{ left: `${((hour * 60 - from) / span) * 100}%` }}
          >
            {hour}
          </span>
        ))}
      </div>
    </div>
  );
}
