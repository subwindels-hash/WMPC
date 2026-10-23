import React, { useCallback } from "react";
import { MobileFooter } from "./MobileFooter";
import { openPath } from "../../navigation/linkRouter";

/**
 * Drops the shared mobile footer into a screen that already has a `navigation`
 * prop: it wires the footer's WMPC paths through the app's one path router, so
 * every screen resolves footer links exactly like an in-app deep link.
 */
export function ScreenFooter({
  navigation,
  onBackToTop,
  style,
  flush,
}: {
  navigation: Parameters<typeof openPath>[0];
  onBackToTop?: () => void;
  style?: object;
  /** Sit flush against the icon bar below (see MobileFooter). */
  flush?: boolean;
}) {
  const onOpen = useCallback(
    (path: string) => openPath(navigation, path),
    [navigation],
  );
  return (
    <MobileFooter
      onOpen={onOpen}
      onBackToTop={onBackToTop}
      style={style}
      flush={flush}
    />
  );
}

export default ScreenFooter;
