import { For, onCleanup } from "solid-js";
import { createSolidStore } from "@adsq/solid-signal-store";
import { ChatMaker, MessageField, type ChatController } from "@adsq/chat-maker-solid";
import { Button, Input } from "./controls";
import { explain, prompts } from "./guide";
import "./demo-chat.css";

const intro={id:"welcome",role:"assistant",complete:true,content:"Jak działa wykres, arkusz lub skaner? Wybierz temat albo wpisz pytanie."};

export default function DemoChat() {
  const state=createSolidStore({draft:"",busy:false},"demo-guide");
  const s=state.store;
  let list!:HTMLDivElement, input!:HTMLInputElement, chat!:ChatController;
  let timer:ReturnType<typeof setTimeout>|undefined, turn=0;
  onCleanup(()=>{clearTimeout(timer);state.destroy();});
  function reset(){
    clearTimeout(timer);
    s.$draft.busy=false;
    s.$draft.draft="";
    chat.setMessages([intro]);
    input.focus();
  }
  function ask(value:string) {
    const text=value.trim().slice(0,200);
    if (!text || s.busy()) return;
    s.$draft.draft="";
    s.$draft.busy=true;
    const id=String(++turn);
    if (chat.getMessages().length>=21) chat.setMessages(chat.getMessages().slice(-18));
    chat.feed({id:"q"+id,role:"user",content:text,complete:true});
    const reply=explain(text);
    const chunks=matchMedia("(prefers-reduced-motion: reduce)").matches?[reply]:reply.match(/[\s\S]{1,14}/gu)!;
    let index=0;
    function write() {
      const content=chunks[index++];
      const complete=index===chunks.length;
      const follow=index===1||list.scrollHeight-list.clientHeight-list.scrollTop<35;
      chat.feed({id:"a"+id,role:"assistant",content,complete});
      if (follow) queueMicrotask(()=>{list.scrollTop=list.scrollHeight;});
      if (complete) s.$draft.busy=false;
      else timer=setTimeout(write,36);
    }
    write();
  }
  return <section class="demo-guide" aria-label="Lokalny przewodnik">
    <div class="guide-head"><strong>Przewodnik po rynku</strong>
      <Button type="button" onClick={reset}>Wyczyść</Button></div>
    <div class="guide-thread" role="log" aria-label="Wiadomości" aria-busy={s.busy()} ref={list}>
      <ChatMaker initialMessages={[intro]} controllerRef={api=>{chat=api;}}
        template={row=>row.role==="user"?<span>{row.content}</span>:<MessageField message={row} path="content" class="guide-answer"/>}/>
    </div>
    <div class="guide-prompts"><For each={prompts}>{text=><Button type="button" disabled={s.busy()} onClick={()=>ask(text)}>{text}</Button>}</For></div>
    <form onSubmit={event=>{event.preventDefault();ask(input.value);}}>
      <Input type="text" autocomplete="off" ref={el=>{input=el;}} value={s.draft()} maxLength={200} aria-label="Pytanie do przewodnika" placeholder="Zapytaj np. o spread" onInput={e=>{s.$draft.draft=e.currentTarget.value;}}/>
      <Button type="submit" disabled={!s.draft().trim()||s.busy()}>Wyślij</Button>
    </form>
    <small>Symulacja bez AI. Pytania zostają w tej karcie do odświeżenia strony.</small>
  </section>;
}
