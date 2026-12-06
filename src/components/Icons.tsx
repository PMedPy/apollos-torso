/** Icons der Menüleiste. Der Torso entspricht dem App-Icon (docs/icon-belvedere-torso.svg). */

const common = {
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

export const HomeIcon = () => (
  <svg {...common}>
    <path d="M4 11.5 12 5l8 6.5" />
    <path d="M6.5 10v9h11v-9" />
  </svg>
)

/** Belvedere: stilisierter Torso (gleiche Form wie das App-Icon) */
export const BelvedereIcon = () => (
  <svg width={24} height={24} viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth={30} strokeLinejoin="round" aria-hidden>
    <path d="M168 66 C216 46 314 50 362 76 C392 92 398 140 384 182 C372 214 350 236 346 268 C344 296 356 318 340 338 C312 352 238 352 206 340 C186 330 190 300 196 276 C202 248 176 224 156 196 C132 164 124 92 168 66 Z" />
    <path d="M226 304 C180 306 104 314 70 330 C46 342 46 380 70 388 C112 400 196 392 240 376" />
    <path d="M300 350 C340 354 372 362 388 372 C400 384 396 404 380 414 C356 426 300 420 268 404" />
    <path d="M118 440 L392 440" />
  </svg>
)

export const SettingsIcon = () => (
  <svg {...common}>
    <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
    <circle cx="16" cy="7" r="2" />
    <circle cx="10" cy="17" r="2" />
  </svg>
)

export const PlusIcon = () => (
  <svg {...common} strokeWidth={2.4}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)
