import { Link } from 'react-router-dom';
import logoUrl from '../../assets/logo.svg';
import { cn } from '../../lib/cn';

// The BestHR logo as a link, used on the landing and login pages.
export function Logo({ to = '/', className }: { to?: string; className?: string }) {
  return (
    <Link to={to} className={cn('flex shrink-0 items-center rounded-control', className)}>
      <img src={logoUrl} alt="BestHR" width={128} height={36} className="h-9 w-auto" />
    </Link>
  );
}
