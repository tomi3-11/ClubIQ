import styles from "./overview.module.css";

// The two drawings share the same isometric grid, inks and registration marks.
export function OverviewIllustration({ leader = false }: { leader?: boolean }) {
  return (
    <svg viewBox="0 0 440 250" fill="none" aria-hidden="true" className={styles.illustration}
      stroke="var(--line)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
      <defs>
        <pattern id="studio-dots" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="8" cy="8" r="1" fill="var(--paper)" stroke="none" />
        </pattern>
        <path id="spark" d="M0 -13 Q1 -1 11 0 Q1 1 0 13 Q-1 1 -11 0 Q-1 -1 0 -13Z" fill="var(--lime)" stroke="none" />
      </defs>
      <path d="M0 0H440V250H0Z" fill="url(#studio-dots)" opacity=".18" stroke="none" />
      <g stroke="var(--paper)" strokeWidth="1" opacity=".4" strokeDasharray="4 6">
        <path d="m17 161 261-122m-229 74 302 121m-65-129 142 57M166 242l260-121" />
      </g>
      <use href="#spark" x="55" y="75" /><use href="#spark" transform="translate(76 52) scale(.56)" />
      <use href="#spark" x="383" y="181" /><use href="#spark" transform="translate(404 165) scale(.63)" />
      {leader ? <Steps /> : <Laptop />}
    </svg>
  );
}

function Laptop() {
  return <>
    <path d="m61 178 97-55 190 65-94 52Z" fill="var(--line)" stroke="none" opacity=".55" />
    {/* Raised screen and editor window */}
    <g transform="matrix(1 .32 -.18 1 160 12)">
      <rect x="4" y="-3" width="186" height="110" rx="9" fill="var(--shade)" />
      <rect width="186" height="110" rx="9" fill="var(--paper)" />
      <rect x="6" y="6" width="174" height="98" rx="5" fill="var(--line)" />
      <path d="M12 23H173M42 23V98" stroke="var(--shade)" strokeWidth="1.2" />
      <g stroke="none" fill="var(--paper)">
        <circle cx="17" cy="15" r="2.3" fill="var(--lime)" /><circle cx="25" cy="15" r="2.3" /><circle cx="33" cy="15" r="2.3" />
      </g>
      <g strokeWidth="3.5">
        <path d="M16 33h17m-14 8h10m-10 8h14m-17 9h17m-14 8h10M16 83h17" stroke="var(--shade)" />
        <path d="M54 34h22m10 0h9M66 55h37m-19 10h30M54 86h11" stroke="var(--lime)" />
        <path d="M54 44h41m-27 21h8m-9 11h20m17-32h13m-17 32h29" stroke="var(--paper)" />
        <path d="M104 34h36m-28 21h23M122 65h34M74 86h30" stroke="var(--shade)" />
      </g>
    </g>
    {/* Hinged base, keys and trackpad */}
    <path d="m48 171 .5 7q0 4 6 6l170 54q8 3 16-1l83-47q4-2 4-7v-6l-96 48Z" fill="var(--shade)" />
    <path d="m140 120 187 59-88 50q-7 4-14 1L53 176q-9-3 0-8Z" fill="var(--paper)" />
    <g transform="matrix(1 .32 -1 .55 144 125)" strokeWidth="1.5">
      <rect x="5" y="3" width="158" height="47" rx="3" fill="var(--shade)" />
      <path d="M6 14h156M6 26h156M6 38h156M39 39V49m84-10v10" />
      {Array.from({length: 11}, (_, i) => <path key={i} d={`M${18+i*13} 4v10h4v12h4v12`} />)}
      <rect x="52" y="56" width="61" height="25" rx="3" fill="var(--paper)" />
    </g>
    <path d="m306 195 11-6m-23 12 5-3m-20 11 6-3" strokeWidth="3" />
    {/* Floating code tile */}
    <g className={styles.symbol} transform="matrix(1 -.27 0 1 292 78)">
      <rect x="5" y="5" width="80" height="61" rx="10" fill="var(--line)" />
      <rect width="80" height="61" rx="10" fill="var(--lime)" />
      <path d="M25 20 14 30l11 10m30-20 11 10-11 10m-11-26-9 32" strokeWidth="5" />
    </g>
  </>;
}

function Steps() {
  return <>
    <path d="m53 181 195-94 142 70-196 85Z" fill="var(--line)" stroke="none" opacity=".5" />
    <g transform="translate(17 -4)">
      <path d="m44 176 198-92 106 49v14l-198 92-106-49Z" fill="var(--shade)" />
      <path d="m44 176 198-92 106 49-198 92Z" fill="var(--paper)" />
      <path d="M150 225v14" />
      <path d="m184 121 56-26 84 39v-74l-84-39-56 26Z" fill="var(--shade)" />
      <path d="m184 47 56-26 84 39-56 26Z" fill="var(--lime)" />
      <path d="m184 47 84 39v74l-84-39Z" fill="var(--paper)" />
      <path d="m128 147 56-26 84 39v-51l-84-39-56 26Z" fill="var(--shade)" />
      <path d="m128 96 56-26 84 39-56 26Z" fill="var(--lime)" />
      <path d="m128 96 84 39v51l-84-39Z" fill="var(--paper)" />
      <path d="m72 173 56-26 84 39v-28l-84-39-56 26Z" fill="var(--shade)" />
      <path d="m72 145 56-26 84 39-56 26Z" fill="var(--lime)" />
      <path d="m72 145 84 39v28l-84-39Z" fill="var(--paper)" />
      <path d="m156 184 56-26v28l-56 26Zm56-49 56-26v51l-56 26Zm56-49 56-26v74l-56 26Z" fill="var(--shade)" />
      <path d="m122 156 24-11-16-1m16 1-2 8m34-46 24-11-16-1m16 1-2 8" strokeWidth="3.5" />
    </g>
    <ellipse transform="matrix(1 -.26 0 1 255 30)" cx="4" cy="57" rx="20" ry="8" fill="var(--line)" opacity=".32" stroke="none" />
    <g className={styles.symbol} transform="matrix(1 -.26 0 1 255 30)">
      <rect x="-20" y="-11" width="64" height="64" rx="32" fill="var(--line)" />
      <circle cx="6" cy="19" r="31" fill="var(--paper)" />
      <circle cx="6" cy="19" r="26" fill="var(--lime)" strokeWidth="1.2" />
      <path d="m-7 19 9 9 17-18" strokeWidth="6" />
    </g>
  </>;
}
