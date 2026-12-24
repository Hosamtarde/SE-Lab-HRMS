import { useLocation } from 'react-router-dom';

export function Where() {
  const location = useLocation();
  const notice = (location.state as { notice?: string } | null)?.notice;
  return (
    <p>
      {`At ${location.pathname}`}
      {notice ? ` with ${notice}` : ''}
    </p>
  );
}
