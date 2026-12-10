import type { ReactNode, SVGProps } from 'react';

const P: Record<string, ReactNode> = {
  home: <path d="M3 10.6 12 3l9 7.6V19a2 2 0 0 1-2 2h-4.2v-6.2H9.2V21H5a2 2 0 0 1-2-2z" />,
  markets: <><path d="M3 17.5 8.5 12l4 4L21 7" /><path d="M15 7h6v6" /></>,
  wallet: <><rect x="3" y="6" width="18" height="14" rx="3.5" /><path d="M16.5 13h2" /><path d="M5.5 6 15.5 3.2a1.5 1.5 0 0 1 1.9 1.4V6" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4.5 21c.7-4 3.6-6 7.5-6s6.8 2 7.5 6" /></>,
  swap: <><path d="M7 4 3 8l4 4" /><path d="M3 8h14" /><path d="m17 20 4-4-4-4" /><path d="M21 16H7" /></>,
  bolt: <path d="M13 2.5 4.5 13.8H11l-1 7.7 8.5-11.3H12z" />,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></>,
  bell: <><path d="M6 9.5a6 6 0 1 1 12 0c0 4.2 1.5 5.3 2 6.2H4c.5-.9 2-2 2-6.2Z" /><path d="M10 19.5a2.2 2.2 0 0 0 4 0" /></>,
  star: <path d="m12 3.2 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.5 2.9 1.1-6.1L3.2 9.7l6.1-.9z" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  x: <path d="m6 6 12 12M18 6 6 18" />,
  check: <path d="m4.5 12.5 5 5L19.5 7" />,
  chevR: <path d="m9 5 7 7-7 7" />,
  chevL: <path d="m15 5-7 7 7 7" />,
  chevD: <path d="m5 9 7 7 7-7" />,
  up: <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />,
  down: <path d="M12 5v14M5.5 12.5 12 19l6.5-6.5" />,
  send: <><path d="M6 18 18 6" /><path d="M8 6h10v10" /></>,
  grid: <><rect x="4" y="4" width="6.5" height="6.5" rx="2" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="2" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="2" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2" /></>,
  news: <><rect x="4" y="3.5" width="16" height="17" rx="3" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M8 3v4M16 3v4M3.5 10h17" /></>,
  calc: <><rect x="5" y="3" width="14" height="18" rx="3" /><path d="M8.5 7.5h7" /><path d="M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01" strokeWidth="2.4" /></>,
  book: <><path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15.5H6.5A1.5 1.5 0 0 0 5 20z" /><path d="M5 20a1.5 1.5 0 0 0 1.5 1.5H19" /></>,
  shield: <><path d="M12 3 19.5 6v5.5c0 4.7-3 8-7.5 9.5-4.5-1.5-7.5-4.8-7.5-9.500V6z" /><path d="m8.8 12 2.2 2.2 4.2-4.4" /></>,
  lock: <><rect x="5" y="10.5" width="14" height="10" rx="3" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.500" /></>,
  moon: <path d="M20.5 14.5A8.5 8.5 0 1 1 9.500 3.500a6.800 6.800 0 0 0 11 11Z" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.600 2.600 3.800 5.600 3.800 9S14.600 18.400 12 21c-2.600-2.600-3.800-5.600-3.800-9S9.400 5.600 12 3Z" /></>,
  flame: <path d="M12 2.800c.8 3.800 5.200 5.200 5.200 10.200a5.200 5.200 0 0 1-10.400 0c0-2.100 1-3.500 2.100-4.600.1 1.800.8 2.800 1.900 3.200-.5-3.200-.1-6.300 1.200-8.800Z" />,
  trophy: <><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 5.500H4.500c0 3 1.200 4.500 3.500 4.800M16 5.500h3.500c0 3-1.200 4.500-3.500 4.800" /><path d="M12 13v4M8.500 20.500h7M9.500 17h5" /></>,
  target: <><circle cx="12" cy="12" r="8.500" /><circle cx="12" cy="12" r="4.500" /><circle cx="12" cy="12" r="1" fill="currentColor" /></>,
  gift: <><rect x="3.500" y="9" width="17" height="11.500" rx="2.500" /><path d="M3.500 13h17M12 9v11.500" /><path d="M12 9c-1-3-5-4.500-5-2s3 2 5 2Zm0 0c1-3 5-4.500 5-2s-3 2-5 2Z" /></>,
  trash: <><path d="M4.500 7h15M9.500 7V4.500h5V7" /><path d="m6.500 7 .8 12.500a1.500 1.500 0 0 0 1.500 1.400h6.400a1.500 1.500 0 0 0 1.500-1.400L17.500 7" /></>,
  edit: <><path d="M4 20h4l11-11-4-4L4 16z" /><path d="m13.500 6.500 4 4" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5.500M12 7.700v.1" strokeWidth="2.200" /></>,
  sliders: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  eye: <><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12Z" /><circle cx="12" cy="12" r="2.800" /></>,
  eyeOff: <><path d="M4 4l16 16" /><path d="M9.800 5.800A9 9 0 0 1 12 5.500c6 0 9.500 6.500 9.500 6.500a15 15 0 0 1-2.800 3.500M6.300 7.700A15 15 0 0 0 2.500 12S6 18.500 12 18.500c1.400 0 2.700-.4 3.800-.9" /><path d="M10 10a2.800 2.800 0 0 0 4 4" /></>,
  refresh: <><path d="M20 11a8 8 0 0 0-14.500-3.500L4 9" /><path d="M4 4v5h5" /><path d="M4 13a8 8 0 0 0 14.500 3.500L20 15" /><path d="M20 20v-5h-5" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5.500l3.500 2" /></>,
  sparkle: <><path d="m12 3 1.800 5.200L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800z" /><path d="m19 16 .7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" /></>,
  pie: <><path d="M12 3a9 9 0 1 0 9 9h-9z" /><path d="M15 3.500A9 9 0 0 1 20.500 9H15z" /></>,
  layers: <><path d="m12 3 9 5-9 5-9-5z" /><path d="m3 13 9 5 9-5" /></>,
  bank: <><path d="M3 9.500 12 4l9 5.500" /><path d="M5 10.500v7M9.500 10.500v7M14.500 10.500v7M19 10.500v7M3 20h18" /></>,
  share: <><circle cx="6" cy="12" r="2.500" /><circle cx="18" cy="6" r="2.500" /><circle cx="18" cy="18" r="2.500" /><path d="m8.200 10.800 7.600-3.600M8.200 13.200l7.600 3.600" /></>,
  copy: <><rect x="8.500" y="8.500" width="11" height="11" rx="2.500" /><path d="M15.500 8.500V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.500a2 2 0 0 0 2 2h2.500" /></>,
  logout: <><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" /><path d="M16 8l4 4-4 4M20 12H9" /></>,
  dots: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3.200" />,
  ext: <><path d="M14 4h6v6" /><path d="M20 4 10.500 13.500" /><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" /></>,
  candle: <><path d="M7 3v3M7 14v3M17 6v3M17 18v3" /><rect x="4.500" y="6" width="5" height="8" rx="1.200" /><rect x="14.500" y="9" width="5" height="9" rx="1.200" /></>,
  line: <path d="M3 16c3 0 3-8 6-8s3 9 6 9 3-6 6-6" />,
  bag: <><path d="M5 8h14l-1 12.500H6z" /><path d="M9 8V6.500a3 3 0 0 1 6 0V8" /></>,
  rocket: <><path d="M12 15c-3-2-4-6 0-12 4 6 3 10 0 12Z" /><path d="M9 14l-3 1.500L5 19l3.500-1M15 14l3 1.500 1 3.500-3.500-1" /><circle cx="12" cy="9" r="1.200" /></>,
  bookmark: <path d="M6.500 3.500h11v17L12 16.500l-5.500 4z" />,
  history: <><path d="M3.500 12a8.500 8.500 0 1 0 2.600-6.100L3.500 8.500" /><path d="M3.500 4v4.500H8" /><path d="M12 8v4.500l3 1.800" /></>,
  filter: <path d="M4 5h16l-6 7.500V19l-4 1.500v-8z" />,
  wifi: <><path d="M3 9a14 14 0 0 1 18 0M6 12.500a9.500 9.500 0 0 1 12 0M9.200 16a5 5 0 0 1 5.600 0" /><path d="M12 19.500h.01" strokeWidth="3" /></>,
};

export type IconName = keyof typeof P;

export function Icon({ name, size = 22, sw = 1.9, fill = 'none', ...rest }: { name: IconName; size?: number; sw?: number; fill?: string } & Omit<SVGProps<SVGSVGElement>, 'name'>) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {P[name]}
    </svg>
  );
}
