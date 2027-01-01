import { Suspense } from 'react';
import { Home } from '@/components/home';

/** The home page (/): the person's organisations, teams and workshops (Home), in the Suspense boundary its use of the query string needs. */
export default function Page() {
  return (
    <Suspense>
      <Home />
    </Suspense>
  );
}
