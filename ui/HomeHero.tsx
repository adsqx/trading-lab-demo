import type { JSX } from "solid-js";

export function HomeHero(props:{children:JSX.Element}) {
 return <div class="markets-scene home-hero">
   <div class="home-hero-original">{props.children}</div>
 </div>;
}

