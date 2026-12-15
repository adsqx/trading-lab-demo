import {expect, test} from "bun:test";
import {ChatEngine} from "@adsq/chat-maker-core";
import {explain,prompts} from "./guide";

test("local guide: literal prompts and streamed Markdown do not merge neighboring roles",()=>{
 const engine=new ChatEngine();
 const text="<b>spread</b>";
 const answer=explain(text);
 engine.feed({id:"q",role:"user",content:text,complete:true});
 for(const value of answer) engine.feed({id:"a",role:"assistant",content:value});
 engine.feed({id:"a",role:"assistant",complete:true});
 expect(engine.getMessages()).toMatchObject([
  {role:"user",content:text},{role:"assistant",content:answer,complete:true}
 ]);
 expect(answer).not.toContain("<b>");
 expect(new Set(prompts.map(explain)).size).toBe(3);
 expect(explain("xyz")).toContain("lokalny słownik");
});
