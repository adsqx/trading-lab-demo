import { Show, onCleanup, onMount } from "solid-js";
import { trackRoundedDock, trackDesktopOverflow } from "./rounded-dock";
import type { JSX } from "solid-js";
import { BottomSheet, type BottomSheetOptions } from "./BottomSheet";
import { isEdgeLayout, type LayoutVariant } from "./layout-variant";
import type { WorkspaceRailWidth } from "./workspace-rail";
import type { CardRadius } from "./PanelCard";
import { WorkspaceRouteHeader, type WorkspaceHeadingData } from "./WorkspacePageHeader";

type AppShellProps = {
  theme: "dark" | "light";
  workspaceHeading?:WorkspaceHeadingData;
  fullWidth?: boolean;
  leftRail?: WorkspaceRailWidth;
  uiLayout?: LayoutVariant;
  route?: string;
  view?: string;
  compactHeader?: boolean;
  phone?: boolean;
  class?: string;
  radius?: CardRadius | "large";
  header?: JSX.Element;
  backdrop?: JSX.Element;
  navigation?: JSX.Element;
  sheet?: BottomSheetOptions;
  panelRef?: (panel:HTMLDivElement)=>void;
  onScroll?: (event:Event)=>void;
  children: JSX.Element;
};

/** Shared desktop frame and mobile scrolling panel; no routing or store dependency. */
export function AppShell(props:AppShellProps) {
  let shell!:HTMLDivElement;
  let panel!:HTMLDivElement;
  let frame!:HTMLDivElement;
  let layer!:HTMLDivElement;
  onMount(()=>{
    if(!shell||!panel)return;
    onCleanup(trackRoundedDock(shell,panel));
    if(frame&&layer)onCleanup(trackDesktopOverflow(shell,frame,panel,layer));
  });
  return <div ref={shell}
    class={props.class?"shell "+props.class:"shell"}
    data-route={props.route}
    data-left-rail={props.leftRail}
    data-theme={props.theme}
    data-desktop-width={!props.phone&&props.fullWidth?"full":undefined}
    data-ui-layout={props.uiLayout==="wczesniejszy"?"wczesniejszy":"obecny"}
    data-layout-surface={isEdgeLayout(props.uiLayout)?"edge-to-edge":undefined}
    data-mobile-cards={props.phone&&props.uiLayout==="nastepny-z-boksami"?true:undefined}
    data-mobile={props.view}
    data-header={props.compactHeader?"compact":"expanded"}
    data-shell-radius={props.radius}>
    {props.backdrop}
    {props.header}
    <div class="workspace-page-frame" ref={frame}>
    <div class="desktop-sheet-layer" aria-hidden="true" ref={layer}><div class="desktop-sheet-surface"/></div>
    <div class="desktop-content-window">
    <BottomSheet
      active={props.sheet?.active??false}
      class={props.sheet?.class}
      height={props.sheet?.height}
      radius={props.sheet?.radius}
      label={props.sheet?.label}
      labelledBy={props.sheet?.labelledBy}
      header={props.sheet?.header}
      footer={props.sheet?.footer}
      onDismiss={props.sheet?.onDismiss}
      inlineClass="layout"
      inlineTabIndex={props.phone?0:undefined}
      ref={el=>{panel=el;props.panelRef?.(el);}}
      onScroll={props.onScroll}
      body="custom">
      <Show when={props.workspaceHeading}>{heading=><WorkspaceRouteHeader id={heading().id} title={heading().title} description={heading().description}
        expanded={heading().expanded} referenceDescription={heading().referenceDescription}/>}</Show>
      {props.children}
    </BottomSheet>
    </div>
    </div>
    {props.navigation}
  </div>;
}
