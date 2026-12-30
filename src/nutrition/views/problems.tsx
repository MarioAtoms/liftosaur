import type { JSX } from "react";
import { Notice } from "./ui";

export function Problems(props: { problems: string[] }): JSX.Element | null {
  const { problems } = props;
  if (problems.length === 0) {
    return null;
  }
  return (
    <Notice tone="warning">
      <p>
        {problems.length} {problems.length === 1 ? "line is" : "lines are"} skipped.
      </p>
      <ul>
        {problems.slice(0, 5).map((problem) => (
          <li key={problem}>{problem}</li>
        ))}
      </ul>
    </Notice>
  );
}
