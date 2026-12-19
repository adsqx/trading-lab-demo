export function LabMark(props: { size?: number }) {
  return <svg class="lab-mark" width={props.size ?? 30} height={props.size ?? 30}
    viewBox="0 0 30 30" fill="none" aria-hidden="true">
    <rect x="1" y="1" width="28" height="28" rx="9" fill="currentColor"/>
    <path d="M9 10.5h8m-4 0v9m5-4v4h3" stroke="var(--lab-mark-cutout,#fff)" stroke-width="2"
      stroke-linecap="round" stroke-linejoin="round"/>
  </svg>;
}

export function Wordmark() {
  return <><LabMark/><span class="lab-wordmark">Trading{" "}<span>Lab</span></span></>;
}
