import { useSyncExternalStore } from 'react';

/** Where the sidebar turns into a drawer. The same as Tailwind's `lg`. */
const QUERY = '(max-width: 1023px)';

const watch = (changed: () => void) => {
  const query = matchMedia(QUERY);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
};

export const useIsMobile = () => useSyncExternalStore(watch, () => matchMedia(QUERY).matches, () => false);
