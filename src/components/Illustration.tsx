const art = {
  bulb: (
    <>
      <path stroke="#fff" strokeWidth="3.2" d="M14 36 6 37M20 20l-7-5M36 12l-2-8M55 13l4-7M69 26l8-3M68 44l7 3M18 51l-6 5"/>
      <g transform="rotate(10 42 40)">
        <path fill="#ffb32f" d="M33 59C33 50 20 48 20 32a22 22 0 1 1 44 0c0 15-13 18-13 27Z"/>
        <path fill="#ffde59" stroke="none" d="M34 57C34 48 22 46 22 32a20 20 0 0 1 30-17c11 18 2 27-11 42Z"/>
        <path stroke="#fff9c7" strokeWidth="4" d="M28 30q2-9 10-11"/>
        <path fill="none" strokeWidth="2.2" d="m40 57-5-22 7 6 7-6-5 22"/>
        <path fill="#e8ecff" d="M33 57h18v8q-1 7-9 7t-9-7Z"/>
        <path d="m33 63 18-2m-16 7 14-2"/>
      </g>
      <path fill="#fff" stroke="none" d="m65 53 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"/>
    </>
  ),
  chat: (
    <>
      <path fill="#a78afc" d="M52 28q25-2 25 18 0 10-8 15l3 11-15-7c-16 2-26-6-26-18Z"/>
      <path fill="#c6adff" d="M31 10C15 10 5 18 5 31q0 11 11 17l-4 13 16-9c18 2 31-6 31-21 0-13-12-21-28-21Z"/>
      <path stroke="#fff" strokeWidth="3.4" d="M13 27q2-7 11-10"/>
      <g fill="#242440" stroke="none">
        <circle cx="20" cy="32" r="3"/><circle cx="32" cy="32" r="3"/><circle cx="44" cy="32" r="3"/>
      </g>
      <path d="m62 16 5-8m1 14 9-3M6 55l-3 4"/>
    </>
  ),
  puzzle: (
    <g transform="rotate(-13 42 40)">
      <path fill="#ffac59" d="M16 20h17C22-1 60-1 49 20h17v16C88 25 88 63 66 52v16H49c11-21-27-21-16 0H16V52C-5 63-5 25 16 36Z"/>
      <path d="M24 26h16M11 41q-4 0-4 5M22 57v4" stroke="#fff1c6" strokeWidth="4"/>
      <path d="m8 15-5-4m14 0-2-7m51 7 4-5m0 12 7-1"/>
    </g>
  ),
  plane: (
    <>
      <path fill="#99ebc9" d="M5 32 77 7 53 68 35 50 22 61l1-20Z"/>
      <path fill="#42c594" d="M23 41 77 7 32 46l-10 15Z"/>
      <path fill="#25a87a" d="m22 61 10-15 5 5Z"/>
      <path d="m16 32 20-7m18 32 7-19" stroke="#eafff4" strokeWidth="3"/>
      <path strokeDasharray="5 6" fill="none" d="M3 71q9 4 18-6M4 53l10-7"/>
      <path d="M30 12 27 5m12 7 4-7M69 55l6-2"/>
    </>
  ),
  aim: (
    <>
      <circle cx="37" cy="43" r="31" fill="#87bbff"/>
      <circle cx="37" cy="43" r="22" fill="#fff"/>
      <circle cx="37" cy="43" r="12" fill="#75a6ff"/>
      <path fill="#ffce54" d="m57 23 1-10L71 3l-1 11 10 1-12 10Z"/>
      <path d="M37 43 70 14M9 15l-4-5m12 1-1-7m55 59 6 3m-11 4 3 5"/>
    </>
  ),
};

export function Illustration({ name }: { name: string }) {
  if (!Object.prototype.hasOwnProperty.call(art, name)) return null;
  return (
    <svg className="illustration" viewBox="0 0 84 80" fill="none" stroke="#252442"
      strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {art[name as keyof typeof art]}
    </svg>
  );
}
