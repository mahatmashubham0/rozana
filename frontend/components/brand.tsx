import { Layers3 } from 'lucide-react';
import { platformName } from '@/lib/platform';

export function Brand({ inverse = false }: { inverse?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 text-2xl font-bold tracking-tight">
      <span
        className={
          'grid size-10 place-items-center rounded-xl ' +
          (inverse ? 'bg-[#ccf6cd] text-[#064e46]' : 'bg-primary text-white')
        }
      >
        <Layers3 size={24} />
      </span>
      {platformName}
    </div>
  );
}

export function Tiffin() {
  return (
    <svg
      viewBox="0 0 490 380"
      className="mx-auto w-full max-w-[470px]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="steel">
          <stop stopColor="#83c6ad" />
          <stop offset=".25" stopColor="#d3f2ce" />
          <stop offset=".73" stopColor="#a1d5ae" />
          <stop offset="1" stopColor="#5aa78e" />
        </linearGradient>
        <linearGradient id="bowl">
          <stop stopColor="#f1ae49" />
          <stop offset=".26" stopColor="#ffde88" />
          <stop offset=".82" stopColor="#f8c660" />
          <stop offset="1" stopColor="#e89d3b" />
        </linearGradient>
        <path id="leaf" d="M0 0Q-62 -18 -52 -85Q5 -77 0 0" />
      </defs>
      <circle cx="244" cy="184" r="165" fill="#bdf9cd" opacity=".08" />
      <circle
        cx="244"
        cy="184"
        r="182"
        fill="none"
        stroke="#bdf9cd"
        strokeOpacity=".22"
        strokeDasharray="3 8"
      />
      <ellipse
        cx="245"
        cy="319"
        rx="190"
        ry="24"
        fill="#082e2b"
        opacity=".35"
      />
      <g fill="#55ad81">
        <use href="#leaf" transform="translate(118 315) rotate(-10)" />
        <use
          href="#leaf"
          transform="translate(118 315) rotate(-42) scale(.86)"
        />
        <use
          href="#leaf"
          transform="translate(375 315) rotate(74) scale(1.35)"
        />
      </g>
      <g fill="#9ed998">
        <use
          href="#leaf"
          transform="translate(371 315) rotate(112) scale(.8)"
        />
        <use
          href="#leaf"
          transform="translate(118 315) rotate(21) scale(1.4)"
        />
      </g>
      <g stroke="#083f39" strokeWidth="4" strokeLinejoin="round">
        <path
          d="M188 119V85Q188 58 217 58H271Q300 58 300 85V119"
          fill="none"
          strokeWidth="13"
        />
        <path
          d="M188 119V85Q188 58 217 58H271Q300 58 300 85V119"
          fill="none"
          stroke="#a8debc"
          strokeWidth="7"
        />
        {[0, 1, 2].map((i) => (
          <g key={i} transform={'translate(0 ' + i * 61 + ')'}>
            <path
              d="M123 120H365V165Q365 189 244 189T123 165Z"
              fill={i === 1 ? 'url(#bowl)' : 'url(#steel)'}
            />
            <ellipse cx="244" cy="120" rx="122" ry="23" fill="#c6edbb" />
          </g>
        ))}
        <ellipse cx="244" cy="116" rx="123" ry="27" fill="#e2f5d0" />
        <ellipse cx="244" cy="113" rx="29" ry="8" fill="#36876d" />
        <path
          d="M220 113V102Q244 91 268 102V113Q244 123 220 113Z"
          fill="#37846c"
        />
        <path d="M228 143H260V312Q244 320 228 312Z" fill="#247567" />
        <rect x="221" y="172" width="46" height="46" rx="10" fill="#e4f8d3" />
        <path d="M233 193l8 8 15-16" fill="none" strokeLinecap="round" />
      </g>
      <g fill="#ffdf89">
        <path d="M98 83l5 17 17 5-17 5-5 17-5-17-17-5 17-5z" />
        <path d="M394 145l4 12 12 4-12 4-4 12-4-12-12-4 12-4z" />
        <circle cx="379" cy="74" r="6" />
      </g>
    </svg>
  );
}

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-dvh bg-white lg:grid lg:grid-cols-[46%_54%] lg:p-4">
      <aside className="brand-panel relative hidden flex-col justify-between overflow-hidden rounded-[28px] p-[clamp(32px,4vw,72px)] text-white lg:flex">
        <Brand inverse />
        <div className="relative my-8">
          <Tiffin />
          <h2 className="mt-3 max-w-md text-[clamp(32px,3.3vw,56px)] leading-[1.07] font-semibold tracking-[-.045em]">
            Every meal,
            <br />
            <span className="text-[#cef3bd]">right on schedule.</span>
          </h2>
          <p className="mt-5 max-w-sm text-base leading-7 text-[#d2eae3]">
            One place for tiffin providers and their customers to stay
            connected.
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm text-[#d2eae3]">
          <span className="size-2 rounded-full bg-[#b7edab]" /> Tiffin services
        </div>
      </aside>
      <section className="mx-auto flex w-full max-w-[530px] flex-col justify-center px-6 py-9 sm:px-12 lg:py-14">
        <div className="mb-12 lg:hidden">
          <Brand />
        </div>
        {children}
      </section>
    </main>
  );
}
