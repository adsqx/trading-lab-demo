import { MobileTopBar, type MobileTopBarProps } from "./MobileTopBar";

/** Alternative paint strategy; the same controls and appearance as the height variant. */
export function MobileTopBarTransform(props:MobileTopBarProps) {
 return <MobileTopBar
  class="mobile-topbar-transform"
  ref={props.ref}
  theme={props.theme}
  layoutControl={props.layoutControl}
  onSearch={props.onSearch}
  onTheme={props.onTheme}/>;
}
