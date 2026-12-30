import type { JSX } from "react";
import { Path } from "../primitives/svg";
import { IconSvg } from "./iconSvg";
import { Tailwind_semantic } from "../../utils/tailwindConfig";

interface IProps {
  color?: string;
  size?: number;
}

export function IconNutrition(props: IProps): JSX.Element {
  const size = props.size ?? 22;
  const color = props.color ?? Tailwind_semantic().icon.neutral;
  return (
    <IconSvg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 12h16a8 8 0 0 1-5 7.4V21H9v-1.6A8 8 0 0 1 4 12ZM8 8c0-2 2-2 2-4M13 8c0-2 2-2 2-4"
        stroke={color}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </IconSvg>
  );
}
