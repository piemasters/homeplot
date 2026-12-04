import type { ComponentProps } from 'react';

// Small outline icons, drawn here so nothing is downloaded. Decorative: the text beside them says what they mean.
function Icon({ children, ...props }: ComponentProps<'svg'>) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}>
      {children}
    </svg>
  );
}

export const MapIcon = (p: ComponentProps<'svg'>) => <Icon {...p}><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z" /><path d="M9 4v14M15 6v14" /></Icon>;
export const ListIcon = (p: ComponentProps<'svg'>) => <Icon {...p}><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></Icon>;
export const HomeIcon = (p: ComponentProps<'svg'>) => <Icon {...p}><path d="m3 11 9-8 9 8M5 10v10h14V10" /></Icon>;
export const MoreIcon = (p: ComponentProps<'svg'>) => <Icon {...p}><path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3" /></Icon>;
export const SearchIcon = (p: ComponentProps<'svg'>) => <Icon {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Icon>;
export const LayersIcon = (p: ComponentProps<'svg'>) => <Icon {...p}><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 13 9 5 9-5" /></Icon>;
export const CloseIcon = (p: ComponentProps<'svg'>) => <Icon {...p}><path d="M6 6l12 12M18 6 6 18" /></Icon>;
export const SlidersIcon = (p: ComponentProps<'svg'>) => <Icon {...p}><path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="8" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></Icon>;
export const InfoIcon = (p: ComponentProps<'svg'>) => <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5h.01" /></Icon>;

// Types of home, for the price choices.
export const AllTypesIcon = (p: ComponentProps<'svg'>) => <Icon {...p}><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" /></Icon>;
export const DetachedIcon = (p: ComponentProps<'svg'>) => <Icon {...p}><path d="M3 11 12 4l9 7M5.5 9.5V20h13V9.5M10 20v-5h4v5" /></Icon>;
export const SemiDetachedIcon = (p: ComponentProps<'svg'>) => <Icon {...p}><path d="M2 12l5-5 5 5 5-5 5 5M4 11v9h16v-9M12 12v8M6 20v-4h2v4M16 20v-4h2v4" /></Icon>;
export const TerracedIcon = (p: ComponentProps<'svg'>) => <Icon {...p}><path d="M2 11l3.3-4 3.4 4 3.3-4 3.4 4 3.3-4 3.3 4M3 11v9h18v-9M9 11v9M15 11v9" /></Icon>;
export const FlatsIcon = (p: ComponentProps<'svg'>) => <Icon {...p}><path d="M6 20V4h12v16M4 20h16M9 8h2M13 8h2M9 12h2M13 12h2M10 20v-4h4v4" /></Icon>;
