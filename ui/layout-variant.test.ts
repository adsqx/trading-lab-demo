import {describe,expect,it} from "bun:test";
import {isEdgeLayout,layoutForViewport,layoutVariantUrl,readLayoutVariant,layoutWidthUrl,readFullWidth,resolveLayout,rememberLayout} from "./layout-variant";
describe("shareable presentation variant",()=>{
 it("defaults to the earlier layout and recognizes exact layout keys",()=>{
   expect(readLayoutVariant("")).toBe("wczesniejszy");
   expect(readLayoutVariant("?uklad=obecny")).toBe("obecny");
   expect(readLayoutVariant("?uklad=nastepny")).toBe("nastepny");
   expect(readLayoutVariant("?uklad=other")).toBe("wczesniejszy");
   expect(readLayoutVariant("?chart=canvas&uklad=wczesniejszy")).toBe("wczesniejszy");
 });
 it("updates layout only, preserving instrument, chart mode and hash",()=>{
   const u=layoutVariantUrl("https://example.test/rynki/ETHUSDT?chart=canvas&uklad=obecny#wykres","wczesniejszy");
   expect(u.pathname+u.search+u.hash).toBe("/rynki/ETHUSDT?chart=canvas&uklad=wczesniejszy#wykres");
 });
});

describe("desktop workspace width",()=>{
 it("defaults to full desktop width and recognizes explicit compact",()=>{
   expect(readFullWidth("")).toBe(true);
   expect(readFullWidth("?szerokosc=marginesy")).toBe(false);
   expect(readFullWidth("?szerokosc=inna")).toBe(true);
   expect(readFullWidth("?szerokosc=pelna")).toBe(true);
 });
 for(const variant of ["obecny","wczesniejszy"] as const)it(`toggles width without changing the ${variant} layout or chart`,()=>{
   const href=`https://example.test/rynki/ETHUSDT?chart=canvas&uklad=${variant}#wykres`;
   const wide=layoutWidthUrl(href,true);
   expect(readFullWidth(wide.search)).toBe(true);
   expect(readLayoutVariant(wide.search)).toBe(variant);
   expect(readFullWidth(layoutVariantUrl(wide.href,variant).search)).toBe(true);
   const compact=layoutWidthUrl(wide.href,false);
   expect(compact.href).toBe(href.replace("#","&szerokosc=marginesy#"));
   expect(readFullWidth(compact.search)).toBe(false);
   expect(layoutWidthUrl(compact.href,true).href).toBe(wide.href);
 });
});

it("keeps the active route, chart, width preference and hash when switching to the third desktop layout",()=>{
 const href="https://example.test/rynki/ETHUSDT?chart=canvas&szerokosc=pelna#wykres";
 const next=layoutVariantUrl(href,"nastepny");
 expect(readLayoutVariant(next.search)).toBe("nastepny");
 expect(next.pathname+next.search+next.hash).toBe("/rynki/ETHUSDT?chart=canvas&szerokosc=pelna&uklad=nastepny#wykres");
 expect(readFullWidth(layoutVariantUrl(next.href,"obecny").search)).toBe(true);
});

it("cards are a fourth shareable layout only on phones",()=>{
 const link=layoutVariantUrl("https://example.test/rynki/ETHUSDT?chart=canvas#wykres","nastepny-z-boksami");
 const value=readLayoutVariant(link.search);
 expect(value).toBe("nastepny-z-boksami");
 expect(layoutForViewport(value,true)).toBe(value);
 expect(layoutForViewport(value,false)).toBe("nastepny");
 expect(isEdgeLayout(value)).toBe(true);
 expect(isEdgeLayout("obecny")).toBe(false);
 expect(link.searchParams.get("chart")).toBe("canvas");
 expect(link.hash).toBe("#wykres");
});

it("stored deliberate selections survive fresh loads and query choices do not rewrite them",()=>{
 const data=new Map<string,string>();
 const storage={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>data.set(key,value)};
 const fresh=resolveLayout("",storage);
 expect(fresh).toEqual({value:"wczesniejszy",fullWidth:true});
 expect(layoutForViewport(fresh.value,true)).toBe("wczesniejszy");
 expect(layoutForViewport(fresh.value,false)).toBe("wczesniejszy");
 rememberLayout(storage,{value:"obecny",fullWidth:false});
 expect(resolveLayout("",storage)).toEqual({value:"obecny",fullWidth:false});
 expect(resolveLayout("?uklad=nastepny&szerokosc=pelna",storage)).toEqual({value:"nastepny",fullWidth:true});
 expect(resolveLayout("?szerokosc=pelna",storage)).toEqual({value:"obecny",fullWidth:true});
 expect(resolveLayout("?uklad=wczesniejszy",storage)).toEqual({value:"wczesniejszy",fullWidth:false});
 expect(resolveLayout("",storage)).toEqual({value:"obecny",fullWidth:false});
});
