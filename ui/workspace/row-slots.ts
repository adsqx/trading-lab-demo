import { batch, createMemo, createSignal, untrack, type Accessor, type Setter } from "solid-js";
interface RowSlot { index:Accessor<number>; set:Setter<number> }
/** For this stateless market row only. Retained instruments keep their link;
 * evicted rows donate a DOM slot to new indices instead of rebuilding SVG/labels.
 * The controller includes a focused instrument in next until focus moves away. */
export function marketSlots(indexes: () => readonly number[]) {
 let old = new Map<number,RowSlot>();
 return createMemo(() => {
  const next=indexes();
  return untrack(()=>batch(()=>{
    const needed=new Set(next);
    const spare:RowSlot[]=[];
    for(const [i,s] of old) if(!needed.has(i)) spare.push(s);
    let free=0;
    const map=new Map<number,RowSlot>();
    const live=next.map(i=>{
      let slot=old.get(i);
      if(!slot){
        // Donate left-to-right: an entirely new window must not reverse all DOM nodes.
        slot=spare[free++];
        if(slot)slot.set(i);
        else{const [index,set]=createSignal(i);slot={index,set};}
      }
      map.set(i,slot);
      return slot;
    });
    old=map;
    return live;
  }));
 });
}
