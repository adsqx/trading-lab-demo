import {expect,it} from "bun:test";
import {dockRadius} from "./rounded-dock";
it("retains the rounded edge when the sliding sheet reaches the scrollport",()=>{
 expect([0,267,272,288,304,1024].map(y=>dockRadius(y,304))).toEqual([0,0,0,16,32,32]);
});
