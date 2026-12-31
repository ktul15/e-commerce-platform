import { useQuery } from '@tanstack/react-query';
import { Link, Route, Routes } from 'react-router';
import { getHealth } from './health';

function HomePage() {
  const health = useQuery({
    queryKey: ['health'],
    queryFn: getHealth,
    retry: false,
  });
  return (
    <main className="mx-auto max-w-5xl px-6 py-20">
      <p className="text-sm font-semibold uppercase tracking-widest">
        Thoughtful everyday living
      </p>
      <h1 className="mt-5 max-w-3xl font-serif text-5xl leading-tight sm:text-7xl">
        A little more home.
      </h1>
      <p className="mt-6 max-w-xl text-lg leading-relaxed">
        Hearth &amp; Home is taking shape. Our home and lifestyle collection is
        coming soon.
      </p>
      <section
        aria-label="Service status"
        className="mt-12 rounded-xl border border-emerald-900/20 bg-white/60 p-6"
      >
        <h2 className="font-semibold">Store service</h2>
        <p role="status" className="mt-2">
          {health.isPending
            ? 'Connecting…'
            : health.isError
              ? 'Unable to connect to the store service.'
              : 'Connected and ready.'}
        </p>
        {health.isError && (
          <button
            className="mt-4 rounded bg-emerald-900 px-4 py-2 text-white disabled:opacity-50"
            disabled={health.isFetching}
            onClick={() => void health.refetch()}
          >
            {health.isFetching ? 'Reconnecting…' : 'Try again'}
          </button>
        )}
      </section>
      <p className="mt-8 text-sm">
        Portfolio demo in development. No purchases or payments are available.
      </p>
    </main>
  );
}

export function App() {
  return (
    <>
      <header className="border-b border-emerald-900/15 px-6 py-6">
        <nav aria-label="Main navigation" className="mx-auto max-w-5xl">
          <Link to="/" className="font-serif text-2xl font-bold">
            Hearth &amp; Home
          </Link>
        </nav>
      </header>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route
          path="*"
          element={
            <main className="mx-auto max-w-5xl px-6 py-20">
              <h1 className="text-3xl">Page not found</h1>
              <Link to="/" className="mt-6 inline-block underline">
                Return home
              </Link>
            </main>
          }
        />
      </Routes>
    </>
  );
}
