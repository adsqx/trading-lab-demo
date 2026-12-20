import { expect,test } from "@playwright/test";

const gradients: Record<string,string> = {
  orbit:"linear-gradient(125deg, rgb(254, 249, 195) 0%, rgb(254, 240, 138) 43%, rgb(229, 231, 235) 100%)",
  grid:"linear-gradient(143deg, rgb(248, 246, 223) 0%, rgb(229, 231, 235) 54%, rgb(209, 213, 219) 100%)",
  wave:"linear-gradient(122deg, rgb(229, 231, 235) 0%, rgb(240, 239, 220) 47%, rgb(254, 249, 195) 100%)",
  rings:"linear-gradient(124deg, rgb(238, 242, 233) 0%, rgb(229, 231, 235) 50%, rgb(209, 213, 219) 100%)",
};
const workflowGradients: Record<string,string> = {markets:gradients.grid!,analytics:gradients.wave!,orders:gradients.orbit!};

test("lower marketplace cards match the matte palette with accessible labels and neutral news bodies",async({page,isMobile})=>{
  const targets = isMobile?[320,390]:[1440];
  const luminance=(rgb:number[])=>rgb
    .map(v=>v/255).map(v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4))
    .reduce((l,v,i)=>l+v*[.2126,.7152,.0722][i]!,0);
  const channel=(color:string)=>color.match(/\d+/g)!.slice(0,3).map(Number);
  const contrast=(a:string,b:string)=>{
    const x=luminance(channel(a)),y=luminance(channel(b));
    return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
  };
  await page.route(/https?:\/\//,route=>new URL(route.request().url()).hostname==="127.0.0.1" &&
    route.request().method()==="GET" ? route.continue() : route.abort());
  for(const width of targets){
    await page.setViewportSize({width,height:900});
    await page.goto("/");
    const shell=page.locator(".shell");
    for(const theme of ["dark","light"]){
      if(await shell.getAttribute("data-theme")!==theme)
        await page.locator(isMobile?".mobile-topbar":".topbar").getByRole("button",{name:"Przełącz motyw"}).click();
      await expect(shell).toHaveAttribute("data-theme",theme);
      const cards=await page.locator(".dashboard-insights .insight, .workflow-fan .workflow-card").evaluateAll(elements=>elements.map(node=>{
        const el=node as HTMLElement;
        const rail=el.closest<HTMLElement>("[data-rail]")?.dataset.rail;
        const base=getComputedStyle(el);
        const artwork=rail==="news"?getComputedStyle(el,"::after"):base;
        const cap=el.querySelector(".insight-cap");
        return {rail,motif:el.dataset.motif,workflow:el.dataset.workflow,background:base.backgroundImage,
          fill:artwork.backgroundImage.replace(/, none$/,""),text:rail==="news"&&cap?getComputedStyle(cap).color:base.color};
      }));
      expect(cards.filter(c=>c.rail==="ring").map(c=>c.motif)).toEqual(["orbit","grid","wave","rings"]);
      expect(cards.filter(c=>c.rail==="news")).toHaveLength(4);
      expect(cards.filter(c=>c.rail==="discover").length).toBeGreaterThan(0);
      expect(cards.filter(c=>c.workflow)).toHaveLength(3);
      for(const card of cards){
        expect(card.fill,JSON.stringify(card)).toBe(card.workflow?workflowGradients[card.workflow]:gradients[card.motif!]);
        if(card.rail==="news")expect(card.background).toBe("none");
        const stops=[...card.fill.matchAll(/rgb\(\d+, \d+, \d+\)/g)];
        expect(stops).toHaveLength(3);
        for(const [color] of stops)expect(contrast(card.text,color)).toBeGreaterThanOrEqual(4.5);
      }
    }
  }
});
