import type { ColorValue } from "react-native";
import Svg, { Path } from "react-native-svg";
import { withUniwind } from "uniwind";

const ThemedPath = withUniwind(Path);

export function T3Wordmark(props: {
  readonly height: number;
  readonly color?: ColorValue;
  readonly colorClassName?: string;
}) {
  const aspectRatio = 94.3941 / 56.96;
  return (
    <Svg
      accessibilityLabel="T3"
      height={props.height}
      width={props.height * aspectRatio}
      viewBox="15.5309 37 94.3941 56.96"
    >
      <ThemedPath
        d="M35 37H90.5A14 14 0 0 1 104.5 51V70A14 14 0 0 1 90.5 84H52L36 93.96V84H35A14 14 0 0 1 21 70V51A14 14 0 0 1 35 37ZM44 47L39 52L47.2 60.5L39 69L44 74L57 60.5ZM62 67V74H86V67Z"
        color={props.color}
        colorClassName={props.colorClassName}
        fill="currentColor"
      />
    </Svg>
  );
}
