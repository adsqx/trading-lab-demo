import type { JSX } from "solid-js";
import { BottomSheet, type BottomSheetOptions } from "./BottomSheet";
import { isEdgeLayout, type LayoutVariant } from "./layout-variant";
import type { WorkspaceRailWidth } from "./workspace-rail";
import type { CardRadius } from "./PanelCard";
import { WorkspaceRouteHeader, type WorkspaceHeadingData } from "./WorkspacePageHeader";

type AppShellProps = {
  theme: "dark" | "light";
  workspaceHeading: WorkspaceHeadingData;
  fullWidth?: boolean;
  leftRail?: WorkspaceRailWidth;
  uiLayout?: LayoutVariant;
  route?: string;
  view?: string;
  compactHeader?: boolean;
  phone?: boolean;
  class?: string;
  radius?: CardRadius | "large";
  header: JSX.Element;
  left: JSX.Element;
  context: JSX.Element;
  contextLabel: string;
  hasContext?: boolean;
  mobileContext?: boolean;
  navigation: JSX.Element;
  sheet?: BottomSheetOptions;
  panelRef?: (panel:HTMLDivElement)=>void;
  scrollRef?: (viewport:HTMLDivElement)=>void;
  onScroll?: (event:Event)=>void;
  children: JSX.Element;
};

function WorkspaceContextRail(props:{label:string;visible?:boolean;onPhone?:boolean;children:JSX.Element}) {
  return <aside class="right workspace-context" data-mobile-visible={props.onPhone||undefined}
    aria-label={props.label} hidden={!props.visible}>{props.children}</aside>;
}

/** Mount layout, heading and chrome once; only widget children and route data change. */
export function AppShell(props:AppShellProps) {
  return <div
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
    {props.header}
    <div class="workspace-page-frame">
      <BottomSheet
        active={props.sheet?.active??false}
        class={props.sheet?.class}
        height={props.sheet?.height}
        radius={props.sheet?.radius}
        labelledBy={props.workspaceHeading.id}
        footer={props.sheet?.footer}
        onDismiss={props.sheet?.onDismiss}
        inlineClass="layout workspace-panel"
        ref={props.panelRef}
        body="custom">
        <div class="workspace-frame-lip" aria-hidden="true"><span/></div>
        {props.left}
        <div class="workspace-scroll" tabindex={props.phone?0:undefined} role={props.phone?"region":undefined} aria-label={props.phone?"Obszar roboczy Trading Lab":undefined} ref={props.scrollRef} onScroll={props.onScroll}>
          <div class="workspace-grid" data-context={props.hasContext||undefined}>
            <WorkspaceRouteHeader
              id={props.workspaceHeading.id} title={props.workspaceHeading.title}
              eyebrow={props.workspaceHeading.eyebrow}
              description={props.workspaceHeading.description}
              class={props.workspaceHeading.class}
              details={props.workspaceHeading.details}
              action={props.workspaceHeading.action}/>
            <main class="content workspace-main" aria-labelledby={props.workspaceHeading.id}>{props.children}</main>
            <WorkspaceContextRail label={props.contextLabel} visible={props.hasContext} onPhone={props.mobileContext}>{props.context}</WorkspaceContextRail>
          </div>
        </div>
      </BottomSheet>
    </div>
    {props.navigation}
  </div>;
}
