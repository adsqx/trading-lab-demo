const paths = {
  sun: "M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  moon: "M20.5 14.3A9 9 0 0 1 9.7 3.5a9 9 0 1 0 10.8 10.8Z",
  home: "M3 4h7v7H3zM14 4h7v4h-7zM3 15h7v5H3zM14 12h7v8h-7z",
  markets: "M5 4v4m0 7v5M3 8h4v7H3zM12 3v2m0 8v4M10 5h4v8h-4zM19 6v5m0 7v3M17 11h4v7h-4z",
  orders: "M6 4v16m-3-4 3 4 3-4M18 20V4m-3 4 3-4 3 4",
  analytics: "M4 20v-6m5 6V9m5 11v-8m5 8V4",
  chat: "M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.5-3A7.5 7.5 0 1 1 20 11.5Z",
  map: "M7 5 3 7v13l5-2 8 2 5-2V5l-5 2-8-2Z M8 5v13m8-11v13"
} as const;
export function NavIcon(props:{name:keyof typeof paths}){
 return <svg class="lab-nav-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d={paths[props.name]}/></svg>;
}
