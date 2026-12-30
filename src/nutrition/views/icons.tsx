import type { JSX, ReactNode } from "react";

interface IIconProps {
  size?: number;
  className?: string;
  filled?: boolean;
}

function Icon(props: IIconProps & { children: ReactNode }): JSX.Element {
  const size = props.size ?? 22;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={props.className}
      aria-hidden="true"
    >
      {props.children}
    </svg>
  );
}

export function IconToday(props: IIconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M4 12h16a8 8 0 0 1-5 7.4V21H9v-1.6A8 8 0 0 1 4 12Z" />
      <path d="M8 8c0-2 2-2 2-4M13 8c0-2 2-2 2-4" />
    </Icon>
  );
}

export function IconRecipes(props: IIconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5v-15Z" />
      <path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3M9 7.5h6M9 11h4" />
    </Icon>
  );
}

export function IconCart(props: IIconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M3 4h2.2l2.3 11h10.3L20 7.5H6" />
      <circle cx="9" cy="19" r="1.3" />
      <circle cx="16.5" cy="19" r="1.3" />
    </Icon>
  );
}

export function IconReport(props: IIconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M4 20h16M7 16v-4M12 16V6M17 16v-7" />
    </Icon>
  );
}

export function IconMore(props: IIconProps): JSX.Element {
  return (
    <Icon {...props}>
      <circle cx="5.5" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="18.5" cy="12" r="1" />
    </Icon>
  );
}

export function IconTag(props: IIconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M6 8.5a6 6 0 0 1 0 7M10 6a10 10 0 0 1 0 12M14 3.5a14 14 0 0 1 0 17" />
    </Icon>
  );
}

export function IconStar(props: IIconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path
        d="m12 4 2.4 5 5.5.7-4 3.8 1 5.5L12 16.3 7.1 19l1-5.5-4-3.8 5.5-.7L12 4Z"
        fill={props.filled ? "currentColor" : "none"}
      />
    </Icon>
  );
}

export function IconPlus(props: IIconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M12 5v14M5 12h14" />
    </Icon>
  );
}

export function IconLeft(props: IIconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="m14.5 5-7 7 7 7" />
    </Icon>
  );
}

export function IconRight(props: IIconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="m9.5 5 7 7-7 7" />
    </Icon>
  );
}

export function IconCross(props: IIconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Icon>
  );
}

export function IconSwapArrows(props: IIconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5" />
    </Icon>
  );
}

export function IconSearch(props: IIconProps): JSX.Element {
  return (
    <Icon {...props}>
      <circle cx="11" cy="11" r="6" />
      <path d="m15.5 15.5 4.5 4.5" />
    </Icon>
  );
}

export function IconCheck(props: IIconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </Icon>
  );
}

export function IconDumbbell(props: IIconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M3 12h1.5M19.5 12H21M9 12h6M4.5 9v6M7 7v10M17 7v10M19.5 9v6M7 12h2M15 12h2" />
    </Icon>
  );
}

export function IconBarcode(props: IIconProps): JSX.Element {
  return (
    <Icon {...props}>
      <path d="M4 6v12M7 6v12M10.5 6v12M13 6v12M16.5 6v12M20 6v12" />
    </Icon>
  );
}
