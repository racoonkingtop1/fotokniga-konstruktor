/* Подсказки (тултипы): один элемент на страницу. Правила — ЛОГИКА_этап1.md §17.2.
   Разметка: data-tip="текст", необязательно data-key="Ctrl+Z", data-tip-pos="top|bottom".
   Пояснение у поля — кнопка class="tipicon" с тем же data-tip (касание и клик открывают, повтор закрывает). */
(function(root){
"use strict";
const GAP=8,MARGIN=8,SHOW_MS=500,WARM_MS=300,HIDE_MS=120,LONG_MS=500,TOUCH_HIDE_MS=3000;

/* Куда поставить подсказку. r — прямоугольник цели, s — размер подсказки, v — окно; pref — 'top' или 'bottom'.
   Если не помещается с нужной стороны, а с другой больше места — переворачивается; по горизонтали зажимается в окно. */
function placeTip(r,s,v,pref){
 const below=v.h-r.bottom-GAP-MARGIN,above=r.top-GAP-MARGIN;
 let side=pref==="top"?"top":"bottom";
 if(side==="bottom"&&s.h>below&&above>below)side="top";
 else if(side==="top"&&s.h>above&&below>above)side="bottom";
 const top=side==="top"?r.top-GAP-s.h:r.bottom+GAP;
 const left=Math.max(MARGIN,Math.min(r.left+r.width/2-s.w/2,v.w-s.w-MARGIN));
 return {left,top:Math.max(MARGIN,top),side};
}

function init(){
 let tip=null,timer=0,cur=null,last=0,pinned=false,wasOpen=false,swallow=false;
 const target=n=>n&&n.closest?n.closest("[data-tip]"):null;
 const make=()=>{
  tip=document.createElement("div");tip.id="tip";tip.className="tip";tip.setAttribute("role","tooltip");tip.hidden=true;
  tip.addEventListener("pointerenter",()=>clearTimeout(timer));
  tip.addEventListener("pointerleave",()=>{timer=setTimeout(hide,HIDE_MS)});
  document.body.appendChild(tip);
 };
 function show(t){
  if(!tip)make();
  cur=t;tip.textContent=t.getAttribute("data-tip");
  const k=t.getAttribute("data-key");
  if(k){const b=document.createElement("kbd");b.textContent=k;tip.appendChild(b)}
  const th=t.closest("[data-theme]");
  if(th)tip.setAttribute("data-theme",th.getAttribute("data-theme"));else tip.removeAttribute("data-theme");
  tip.hidden=false;
  const p=placeTip(t.getBoundingClientRect(),{w:tip.offsetWidth,h:tip.offsetHeight},{w:document.documentElement.clientWidth,h:window.innerHeight},t.getAttribute("data-tip-pos"));
  tip.style.left=p.left+"px";tip.style.top=p.top+"px";
  t.setAttribute("aria-describedby","tip");
 }
 function hide(){
  clearTimeout(timer);pinned=false;
  if(cur){cur.removeAttribute("aria-describedby");cur=null;last=Date.now()}
  if(tip)tip.hidden=true;
 }
 const later=(t,ms)=>{clearTimeout(timer);timer=setTimeout(()=>show(t),Date.now()-last<WARM_MS?0:ms)};

 document.addEventListener("pointerover",e=>{
  if(e.pointerType!=="mouse")return;
  const t=target(e.target);
  if(t&&t!==cur){hide();later(t,SHOW_MS)}
 });
 document.addEventListener("pointerout",e=>{
  if(e.pointerType!=="mouse")return;
  const t=target(e.target);
  if(!t||pinned||t.contains(e.relatedTarget)||(tip&&tip.contains(e.relatedTarget)))return;
  clearTimeout(timer);timer=setTimeout(hide,HIDE_MS);
 });
 document.addEventListener("focusin",e=>{
  const t=target(e.target);
  if(t&&t.matches(":focus-visible")){hide();show(t)}
 });
 document.addEventListener("focusout",()=>hide());
 document.addEventListener("pointerdown",e=>{
  const t=target(e.target);
  wasOpen=!!t&&t===cur;
  if(e.pointerType==="touch"&&t){
   hide();clearTimeout(timer);
   timer=setTimeout(()=>{show(t);swallow=true;timer=setTimeout(hide,TOUCH_HIDE_MS)},LONG_MS);
  }else hide();
 });
 const cancelTouch=e=>{if(e.pointerType==="touch"&&!cur)clearTimeout(timer)};
 document.addEventListener("pointerup",cancelTouch);
 document.addEventListener("pointercancel",cancelTouch);
 document.addEventListener("contextmenu",e=>{if(swallow||(target(e.target)&&e.pointerType==="touch"))e.preventDefault()});
 document.addEventListener("click",e=>{
  if(swallow){swallow=false;e.preventDefault();e.stopPropagation();return}
  const t=e.target.closest&&e.target.closest(".tipicon");
  if(t&&!wasOpen){hide();show(t);pinned=true}
  wasOpen=false;
 },true);
 document.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&cur){e.stopPropagation();hide()}
 },true);
 window.addEventListener("scroll",hide,true);
 window.addEventListener("resize",hide);
}

const api={placeTip};
if(typeof module==="object"&&module.exports)module.exports=api;
else{root.TipUI=api;document.addEventListener("DOMContentLoaded",init)}
})(typeof window!=="undefined"?window:globalThis);
