export function Logo() {
  return (
    <div className="flex items-center gap-4">
      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand" aria-hidden>
        <svg width="30" height="30" viewBox="0 0 30 30" fill="white">
          <circle cx="15" cy="5" r="3.4" />
          <circle cx="15" cy="25" r="3.4" />
          <circle cx="5" cy="15" r="3.4" />
          <circle cx="25" cy="15" r="3.4" />
          <path d="M14 7h2v16h-2zM7 14h16v2H7z" />
        </svg>
      </span>
      <span className="text-[1.95rem] font-bold tracking-tight text-ink">
        Move <span className="text-brand">Minds</span>
      </span>
    </div>
  );
}
