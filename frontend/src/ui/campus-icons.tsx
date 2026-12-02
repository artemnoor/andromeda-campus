import type { SVGProps } from "react";

type IconProps = Omit<SVGProps<SVGSVGElement>, "children"> & { size?: number };

function icon(outline: string, solid?: string) {
  return function CampusIcon({ size = 24, ...props }: IconProps) {
    return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinejoin="miter" aria-hidden="true" focusable="false" {...props}>
      {outline && <path d={outline} />}
      {solid && <path d={solid} fill="currentColor" stroke="none" />}
    </svg>;
  };
}

export const Bookmark = icon("M7 3.5h10l2 2v15l-7-4.5-7 4.5v-15z");
export const Search = icon("M4.5 10a5.5 5.5 0 1 1 11 0 5.5 5.5 0 0 1-11 0ZM14 14l6 6");
export const SlidersHorizontal = icon("M3 7h8m4 0h6M11 4v6M3 17h3m4 0h11m-11-3v6");
export const X = icon("M6 6l12 12M18 6 6 18");
export const ArrowUpRight = icon("M6 18 18 6M8 6h10v10");
export const ArrowDown = icon("M12 3.5v16M5.5 13 12 19.5l6.5-6.5");
export const ArrowLeft = icon("M21 12H4m7-7-7 7 7 7");
export const ArrowRight = icon("M3 12h17m-7-7 7 7-7 7");
export const CalendarDays = icon("M3.5 6h17v14h-17zM3.5 10h17M8 3v5m8-5v5", "M7 13h3v3H7zm7 0h3v3h-3z");
export const List = icon("M8 6h12M8 12h12M8 18h12", "M3 5h2v2H3zm0 6h2v2H3zm0 6h2v2H3z");
export const ChevronLeft = icon("M15 4.5 7.5 12l7.5 7.5");
export const ChevronRight = icon("M9 4.5 16.5 12 9 19.5");
export const MapPin = icon("M12 21 6.5 13a6.6 6.6 0 1 1 11 0z", "M12 7.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z");
export const Play = icon("", "M7 4v16l13-8z");
export const Pause = icon("", "M6 4h4v16H6zm8 0h4v16h-4z");
