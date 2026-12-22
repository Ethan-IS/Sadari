import { useNow } from './hooks';
import { clock } from './text';

/** The clock redraws without running the ladder's geometry every second. */
export const Countdown = ({ at }: { at: number }) => {
  const now = useNow(1000);
  return <b className="text-ink tabular-nums">{clock(at - now)}</b>;
};
