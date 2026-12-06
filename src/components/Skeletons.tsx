import React from 'react';

export const AuthBootstrapSkeleton: React.FC = () => (
  <div
    className="min-h-screen bg-coffee-dark flex items-center justify-center p-6"
    role="status"
    aria-label="Loading application"
  >
    <div className="w-full max-w-md space-y-4">
      <div className="w-16 h-16 rounded-2xl bg-coffee-medium/80 border border-coffee-light/40 animate-pulse mx-auto" />
      <div className="h-5 w-40 bg-coffee-medium/80 rounded-lg animate-pulse mx-auto" />
      <div className="h-3 w-56 bg-coffee-medium/50 rounded-lg animate-pulse mx-auto" />
    </div>
  </div>
);

export const RouteSkeleton: React.FC = () => (
  <div
    className="min-h-screen bg-coffee-dark/90 p-4 md:p-8"
    role="status"
    aria-label="Loading page"
  >
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between h-16 px-4 rounded-2xl bg-coffee-medium/60 border border-coffee-light/30">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-coffee-light/40 animate-pulse" />
          <div className="h-5 w-28 rounded-lg bg-coffee-light/40 animate-pulse" />
        </div>
        <div className="flex items-center gap-3">
          <div className="h-9 w-24 rounded-xl bg-coffee-light/30 animate-pulse" />
          <div className="h-9 w-9 rounded-full bg-coffee-light/40 animate-pulse" />
        </div>
      </div>

      <div className="h-44 rounded-3xl bg-coffee-medium/50 border border-coffee-light/30 p-6 flex flex-col justify-between">
        <div className="space-y-3">
          <div className="h-7 w-2/3 max-w-md rounded-xl bg-coffee-light/40 animate-pulse" />
          <div className="h-4 w-1/2 max-w-sm rounded-lg bg-coffee-light/30 animate-pulse" />
        </div>
        <div className="h-12 w-full max-w-xl rounded-2xl bg-coffee-dark/60 border border-coffee-light/20 animate-pulse" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-3xl bg-coffee-medium/50 border border-coffee-light/30 overflow-hidden"
          >
            <div className="h-44 w-full bg-coffee-light/25 animate-pulse" />
            <div className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="h-5 w-3/5 rounded-lg bg-coffee-light/40 animate-pulse" />
                <div className="h-5 w-14 rounded-lg bg-sky-blue/25 animate-pulse" />
              </div>
              <div className="h-3.5 w-full rounded bg-coffee-light/25 animate-pulse" />
              <div className="h-3.5 w-4/5 rounded bg-coffee-light/20 animate-pulse" />
              <div className="pt-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-coffee-light/35 animate-pulse" />
                  <div className="h-4 w-24 rounded bg-coffee-light/30 animate-pulse" />
                </div>
                <div className="h-9 w-24 rounded-xl bg-coffee-light/35 animate-pulse" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

export const MarketplaceGridSkeleton: React.FC<{ count?: number }> = ({ count = 6 }) => (
  <div
    className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
    role="status"
    aria-label="Loading services"
  >
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="rounded-3xl bg-coffee-medium/60 border border-coffee-light/30 overflow-hidden"
      >
        <div className="h-48 w-full bg-coffee-light/25 animate-pulse" />
        <div className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="h-5 w-2/3 rounded-lg bg-coffee-light/40 animate-pulse" />
            <div className="h-5 w-16 rounded-lg bg-sky-blue/25 animate-pulse" />
          </div>
          <div className="h-3.5 w-full rounded bg-coffee-light/25 animate-pulse" />
          <div className="h-3.5 w-3/4 rounded bg-coffee-light/20 animate-pulse" />
          <div className="pt-3 border-t border-coffee-light/20 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-coffee-light/35 animate-pulse" />
              <div className="space-y-1.5">
                <div className="h-3.5 w-24 rounded bg-coffee-light/35 animate-pulse" />
                <div className="h-3 w-16 rounded bg-coffee-light/20 animate-pulse" />
              </div>
            </div>
            <div className="h-9 w-24 rounded-xl bg-coffee-light/35 animate-pulse" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

export const DashboardSkeleton: React.FC = () => (
  <div className="space-y-6" role="status" aria-label="Loading dashboard">
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div
          key={idx}
          className="p-5 rounded-2xl bg-coffee-medium/60 border border-coffee-light/30 space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="h-4 w-24 rounded bg-coffee-light/30 animate-pulse" />
            <div className="w-9 h-9 rounded-xl bg-coffee-light/25 animate-pulse" />
          </div>
          <div className="h-8 w-20 rounded-lg bg-coffee-light/45 animate-pulse" />
          <div className="h-3 w-32 rounded bg-coffee-light/20 animate-pulse" />
        </div>
      ))}
    </div>
    <div className="rounded-3xl bg-coffee-medium/60 border border-coffee-light/30 p-6 space-y-4">
      <div className="h-6 w-48 rounded-lg bg-coffee-light/40 animate-pulse" />
      {Array.from({ length: 4 }).map((_, idx) => (
        <div
          key={idx}
          className="h-20 rounded-2xl bg-coffee-dark/50 border border-coffee-light/20 animate-pulse"
        />
      ))}
    </div>
  </div>
);

export const AdminTableSkeleton: React.FC = () => (
  <div className="min-h-screen bg-coffee-dark p-6 md:p-10 space-y-6" role="status" aria-label="Loading admin panel">
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-8 w-56 rounded-xl bg-coffee-light/40 animate-pulse" />
          <div className="h-4 w-72 rounded bg-coffee-light/25 animate-pulse" />
        </div>
        <div className="h-10 w-36 rounded-xl bg-coffee-light/35 animate-pulse" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="h-28 rounded-2xl bg-coffee-medium/60 border border-coffee-light/30 animate-pulse" />
        ))}
      </div>
      <div className="rounded-3xl bg-coffee-medium/60 border border-coffee-light/30 p-6 space-y-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="h-16 rounded-2xl bg-coffee-dark/50 border border-coffee-light/20 animate-pulse" />
        ))}
      </div>
    </div>
  </div>
);

export const MessagesSkeleton: React.FC = () => (
  <div className="p-4 space-y-3" role="status" aria-label="Loading messages">
    {Array.from({ length: 5 }).map((_, idx) => (
      <div
        key={idx}
        className={`flex ${idx % 2 === 0 ? 'justify-start' : 'justify-end'}`}
      >
        <div className="w-2/3 max-w-xs h-16 rounded-2xl bg-coffee-light/25 animate-pulse" />
      </div>
    ))}
  </div>
);

export const ReviewsSkeleton: React.FC = () => (
  <div className="space-y-3" role="status" aria-label="Loading reviews">
    {Array.from({ length: 3 }).map((_, idx) => (
      <div
        key={idx}
        className="p-4 rounded-2xl bg-coffee-dark/60 border border-coffee-light/25 space-y-2.5"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-coffee-light/35 animate-pulse" />
            <div className="h-4 w-28 rounded bg-coffee-light/35 animate-pulse" />
          </div>
          <div className="h-4 w-20 rounded bg-amber-500/25 animate-pulse" />
        </div>
        <div className="h-3.5 w-full rounded bg-coffee-light/20 animate-pulse" />
        <div className="h-3.5 w-3/4 rounded bg-coffee-light/15 animate-pulse" />
      </div>
    ))}
  </div>
);

export const SearchDropdownSkeleton: React.FC = () => (
  <div className="p-4 space-y-3" role="status" aria-label="Searching">
    <div className="h-3.5 w-32 rounded bg-coffee-light/30 animate-pulse" />
    {Array.from({ length: 3 }).map((_, idx) => (
      <div
        key={idx}
        className="flex items-center gap-3 p-3 rounded-xl bg-coffee-dark/50 border border-coffee-light/20"
      >
        <div className="w-10 h-10 rounded-lg bg-coffee-light/30 animate-pulse shrink-0" />
        <div className="flex-1 space-y-1.5">
          <div className="h-4 w-2/3 rounded bg-coffee-light/35 animate-pulse" />
          <div className="h-3 w-1/2 rounded bg-coffee-light/20 animate-pulse" />
        </div>
      </div>
    ))}
  </div>
);
