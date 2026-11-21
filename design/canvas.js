/* Холст дизайн-системы: строит макеты всех экранов из компонентов components.css.
   Данные профиля (корешки, размеры) — из ../profile/formats.json, чтобы цифры на холсте не расходились с логикой. */
(function(){
"use strict";

/* ---------- значки ---------- */
const P=window.ICONS;
const ic=n=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
/* подсказки: тексты только из tips.js, показывает tooltip.js */
const TP=window.TIPS;
const tip=(k,pos='')=>{const t=TP[k];if(!t)throw new Error('нет подсказки: '+k);return ` data-tip="${t[0]}"${t[1]?` data-key="${t[1]}"`:''}${pos?` data-tip-pos="${pos}"`:''}`};
const btn=(n,k,cls='',pos='',tour='',off='')=>`<button class="btn icon ghost ${cls}"${tour?` data-tour="${tour}"`:''}${off?' aria-disabled="true"':''} aria-label="${TP[k][0]}"${tip(k,pos)}>${ic(n)}</button>`;
const help=(k,pos='')=>`<button class="tipicon" aria-label="${TP[k][0]}"${tip(k,pos)}>${ic('q')}</button>`;
const lblh=(text,k,tag='span class="lbl"')=>`<span class="lblh"><${tag}>${text}</${tag.split(' ')[0]}>${help(k)}</span>`;

/* ---------- геометрия ---------- */
/* Пять форматов Фабрики (Логика §3.1). Значения из profile/formats.json:
   sw×sh — разворот, мм; bx/by — вылет; rx/ry — линия риска разворота; ch — высота обложки; base — база ширины обложки;
   fx/fy — загиб обложки (fx2/fy2 — при корешке от 20 мм); crx/cry — линия риска обложки; bc — штрихкод, мм слева (по высоте 18…35 мм от низа);
   trim — номинальная страница, мм (нужна листалке) */
const FM={
 '30x20':{l:'30×20',sw:608,sh:203,bx:3,by:3,rx:5.7,ry:5.7,ch:240,cp:2835,base:654,fx:20.5,fy:18.5,crx:23.1,cry:21.2,bc:[38,80],trim:[300,200]},
 '30x30':{l:'30×30',sw:600,sh:305,bx:3,by:4,rx:5.7,ry:6.7,ch:330,cp:3898,base:648,fx:21.5,fy:13.5,crx:24.1,cry:16.2,bc:[40,81],trim:[300,300]},
 '25x25':{l:'25×25',sw:500,sh:254,bx:3,by:3.5,rx:5.7,ry:6.2,ch:290,cp:3425,base:544,fx:19.5,fy:18.5,crx:21.6,cry:21.2,bc:[27,77],trim:[250,250]},
 '21x30':{l:'21×30',sw:416,sh:296,bx:3,by:3,rx:5.7,ry:5.7,ch:330,cp:3898,base:456,fx:18,fy:17,crx:20.7,cry:19.6,bc:[23,65],trim:[210,300]},
 '20x20':{l:'20×20',sw:400,sh:203,bx:3,by:3,rx:5.7,ry:5.7,ch:240,cp:2835,base:446,fx:20,fy:19,fx2:18,fy2:17,crx:22.6,cry:21.7,bc:[27,69],trim:[200,200]}
};
let CUR,SW,SH,BX,BY,SAFEX,SAFEY;
const setFmt=id=>{CUR=FM[id];SW=CUR.sw;SH=CUR.sh;BX=CUR.bx;BY=CUR.by;SAFEX=CUR.rx+3;SAFEY=CUR.ry+3};
setFmt('30x20');
const withFmt=(id,fn)=>{const prev=Object.keys(FM).find(k=>FM[k]===CUR);setFmt(id);try{return fn()}finally{setFmt(prev)}};
const pc=(W,H)=>(x,y,w,h)=>`left:${x/W*100}%;top:${y/H*100}%;width:${w/W*100}%;height:${h/H*100}%`;
const ps=(x,y,w,h)=>pc(SW,SH)(x,y,w,h);
const LAYOUTS={
 full:{t:'Одна на разворот',r:[[0,0,1,1]]},
 two:{t:'Два, по страницам',r:[[0,0,.5,1],[.5,0,.5,1]]},
 three:{t:'Три',r:[[0,0,.5,1],[.5,0,.5,.5],[.5,.5,.5,.5]]},
 four:{t:'Четыре',r:[[0,0,.5,.5],[.5,0,.5,.5],[0,.5,.5,.5],[.5,.5,.5,.5]]},
 six:{t:'Шесть',r:[[0,0,1/6,1],[1/6,0,1/6,1],[2/6,0,1/6,1],[.5,0,.5,.5],[.5,.5,.25,.5],[.75,.5,.25,.5]]},
 mix:{t:'Одно и три',r:[[0,0,.5,1],[.5,0,.25,.5],[.75,0,.25,.5],[.5,.5,.5,.5]]}
};
/* ячейки в мм разворота: поля m от линии реза, зазор g (половина от каждой соседней), край у реза уходит на вылет */
function rects(key,g=1,m=0,gu=g){
 const TW=SW-2*BX,TH=SH-2*BY;
 return LAYOUTS[key].r.map(([fx,fy,fw,fh])=>{
  let x0=BX+fx*TW,y0=BY+fy*TH,x1=BX+(fx+fw)*TW,y1=BY+(fy+fh)*TH;
  const gx0=Math.abs(fx-.5)<1e-6?gu:g,gx1=Math.abs(fx+fw-.5)<1e-6?gu:g;   /* край на сгибе — зазор у сгиба */
  x0+=fx<1e-6?(m?m:-BX):gx0/2; y0+=fy<1e-6?(m?m:-BY):g/2;
  x1-=fx+fw>1-1e-6?(m?m:-BX):gx1/2; y1-=fy+fh>1-1e-6?(m?m:-BY):g/2;
  return [x0,y0,x1-x0,y1-y0];
 });
}
/* содержимое ячеек: число = номер заглушки фото 1..8, 'e' пусто, 'm' не найдено */
function cells(key,items,o={}){
 return rects(key,o.gap??1,o.margin??0,o.gutter??o.gap??1).map((r,i)=>{
  const it=items[i]??'e',st=ps(...r);
  const sel=o.sel===i?' sel':'',hv=o.hover===i?' hover':'';
  if(it==='e')return `<div class="cell empty${sel}${hv}" style="${st}">${o.mini?'':`<span>${ic('plus')}Перетащите фото или нажмите</span>`}</div>`;
  if(it==='l')return `<div class="cell loading${sel}" style="${st}"${o.mini?'':tip('cell-loading')}>${o.mini?'':`${ic('cloud')}<span>Загружается…</span>`}</div>`;
  if(it==='m')return `<div class="cell missing${sel}" style="${st}">${o.mini?'':'<div>'+ic('q')+'<br>Фото не найдено<br>IMG_'+(4030+i)+'.jpg<br><u>Указать папку</u></div>'}</div>`;
  const q=o.q&&o.q[i]?`<span class="q ${o.q[i][0]}"${tip(o.q[i][2]||'q-'+o.q[i][0])}>${o.q[i][1]}</span>`:'';
  return `<div class="cell${sel}${hv}" style="${st};background-image:var(--ph-${it})">${o.mini?'':q}</div>`;
 }).join('');
}
function txt(x,y,w,h,text,font,mm,cls='',extra=''){
 return `<div class="txt ${cls}" style="${ps(x,y,w,h)};font-family:'${font}',serif;font-size:${mm/SW*100}cqw;${extra}">${text}</div>`;
}
function spreadGuides(mode){
 if(!mode)return '';
 let h=`<div class="g fold"></div>`;
 if(mode==='all')h+=`<div class="g trim" style="${ps(BX,BY,SW-2*BX,SH-2*BY)}"></div><div class="g safe" style="${ps(SAFEX,SAFEY,SW-2*SAFEX,SH-2*SAFEY)}"></div><div class="g foldband" style="${ps(SW/2-10,0,20,SH)}"></div>`;
 else h+=`<div class="g trim" style="${ps(BX,BY,SW-2*BX,SH-2*BY)}"></div>`;
 return h;
}
function spread({layout='three',items=[1,2,3],bg='#fff',guides='min',sel,hover,q,gap,gutter,margin,extra='',style='',mini=false}={}){
 return `<div class="spread" style="--spread-bg:${bg};--spread-ar:${SW}/${SH};${style}">${cells(layout,items,{sel,hover,q,gap,gutter,margin,mini})}${mini?'':spreadGuides(guides)}${extra}</div>`;
}
function pill(leftPct,topPct,below=false){
 return `<div class="pillbar" style="left:${leftPct}%;top:${topPct}%;transform:translate(-50%,${below?'12px':'calc(-100% - 8px)'})" role="toolbar" aria-label="Действия с фото">
 ${btn('crop','crop','pill','top')}${btn('rotate','rotate','pill','top')}${btn('swap','swap','pill','top')}${btn('text','caption','pill','top')}<span class="sepv"></span>${btn('trash','clear','pill danger','top')}<button class="btn ok pill icon" aria-label="${TP.deselect[0]}"${tip('deselect','top')}>${ic('check')}</button></div>`;
}

/* ---------- обложка ---------- */
function cover({S=12,tpl='zar',guides=true,warnSpine=true,fmt,missing=false,fitIn=false}={}){
 const F=fmt?FM[fmt]:CUR,W=F.base+S,H=F.ch,k=H/240,Y=v=>v*k,p=pc(W,H),cx=W/2,sx0=cx-S/2,sx1=cx+S/2,fw=W-sx1;
 const big=S>=20&&F.fx2!==undefined,fl=big?F.fx2:F.fx,ft=big?F.fy2:F.fy,sx=F.crx+3,sy=F.cry+3;
 const kx=(sx0-fl)/(327-20.5),bx=x=>fl+(x-20.5)*kx,bw=w=>w*kx;   /* элементы задней стороны растут и сжимаются вместе с её шириной */
 const fs=mm=>`${mm/W*100}cqw`;
 let bg='#EFE6D4',inner='';
 const rdy=tpl==='ready';
 const spineTxt=(color,font,mm,text)=>S>=10?`<div class="txt" style="${p(sx0,0,S,H)};writing-mode:vertical-rl;color:${color};font-family:'${font}';font-size:${fs(mm)};letter-spacing:.08em">${text}</div>`
   :(warnSpine?`<div class="txt warn" style="${p(sx0,0,S,H)};writing-mode:vertical-rl;color:${color};font-family:'${font}';font-size:${fs(mm*.8)}">${text}</div>`:'');
 if(rdy){
  bg='#FFFFFF';inner=missing?`<div class="cell missing" style="${p(0,0,W,H)}"><div>${ic('q')}<br>Фото не найдено<br>obl_gotovaya.jpg<br><u>Указать папку</u></div></div>`:(fitIn?`<div class="cell" style="${p((W-H*7/3)/2,0,H*7/3,H)};background-image:var(--ph-5)"></div>`:`<div class="cell" style="${p(0,0,W,H)};background-image:var(--ph-5)"></div>`);
  if(fitIn)bg='#EFE6D4';
 }else if(tpl==='zar'){
  inner=`<div class="cell" style="${p(sx1,0,fw,H)};background-image:var(--ph-1)"></div>
  <div class="cell" style="${p(sx0,0,S,H)};background:#5B2D14"></div>
  <div class="cell" style="${p(bx(60),Y(150),bw(120),Y(70))};background-image:var(--ph-2)"></div>
  ${txt2(p(sx1+30,Y(150),fw-60,Y(60)),'Осенний Зарайск','Cormorant Garamond',fs(22),'#fff')}
  <div class="txt" style="${p(bx(190),Y(185),bw(110),Y(12))};font-family:'Jost';font-size:${fs(7)};color:#5B2D14">Фотограф Диана</div>
  ${spineTxt('#F5E3CF','Jost',6,'Осенний Зарайск · 2026')}`;
 }else if(tpl==='pano'){
  bg='#7A4A22';inner=`<div class="cell" style="${p(0,0,W,H)};background-image:var(--ph-8)"></div><div class="cell" style="${p(sx0,0,S,H)};background:rgba(43,32,24,.55)"></div>
  ${txt2(p(sx1+30,Y(40),fw-60,Y(50)),'Осенний Зарайск','Playfair Display',fs(20),'#fff')}${spineTxt('#fff','Montserrat',5.5,'ОСЕННИЙ ЗАРАЙСК 2026')}`;
 }else if(tpl==='photo'){
  bg='#2F3E2E';inner=`<div class="cell" style="${p(sx1+40,Y(40),fw-80,H-Y(100))};background-image:var(--ph-3)"></div>
  ${txt2(p(sx1+40,H-Y(52),fw-80,Y(30)),'Осенний Зарайск','Lora',fs(13),'#F2E8D8')}${spineTxt('#F2E8D8','Lora',6,'Осенний Зарайск · 2026')}
  <div class="txt" style="${p(bx(40),Y(200),bw(150),Y(14))};color:#F2E8D8;font-family:'Lora';font-size:${fs(6)}">Фотограф Диана</div>`;
 }else{
  bg='#F5F0E6';inner=`${txt2(p(sx1+30,Y(70),fw-60,Y(90)),'Осенний<br>Зарайск','Playfair Display',fs(28),'#2B2018')}
  <div class="txt" style="${p(sx1+30,Y(165),fw-60,Y(14))};font-family:'Jost';font-size:${fs(7)};color:#8A4A28;letter-spacing:.3em">2026</div>
  ${txt2(p(bx(60),Y(90),sx0-bx(60)-bw(40),Y(60)),'«Сентябрь пах яблоками и дымом»','Marck Script',fs(11),'#2B2018')}${spineTxt('#2B2018','Playfair Display',6,'Осенний Зарайск · 2026')}`;
 }
 let g='';
 if(guides){
  g=`<div class="g flap" style="${p(0,0,fl,H)}"></div><div class="g flap" style="${p(W-fl,0,fl,H)}"></div><div class="g flap" style="${p(fl,0,W-2*fl,ft)}"></div><div class="g flap" style="${p(fl,H-ft,W-2*fl,ft)}"></div>
  <div class="g safe" style="${p(sx,sy,W-2*sx,H-2*sy)}"></div>
  <div class="g page" style="${p(fl,ft,sx0-fl,H-2*ft)}"></div><div class="g page" style="${p(sx1,ft,W-fl-sx1,H-2*ft)}"></div>
  <div class="g spine" style="${p(sx0,0,S,H)}"></div>
  <div class="tag i z" style="left:${(fl+sx0)/2/W*100}%;top:${(ft+1)/H*100}%;transform:translateX(-50%)">Задняя сторона</div><div class="tag i z" style="left:${(sx1+W-fl)/2/W*100}%;top:${(ft+1)/H*100}%;transform:translateX(-50%)">Передняя сторона</div>
  <div class="g vline" style="left:${sx0/W*100}%"></div><div class="g vline" style="left:${sx1/W*100}%"></div>
  <div class="g vsafe" style="left:${(sx0+2)/W*100}%"></div><div class="g vsafe" style="left:${(sx1-2)/W*100}%"></div>
  <div class="g barcode" style="${p(F.bc[0],H-35,F.bc[1]-F.bc[0],17)}"></div>
  <div class="tag w" style="left:${F.bc[0]/W*100}%;top:${(H-44)/H*100}%"${tip('barcode','top')}>Штрихкод Фабрики</div>
  <div class="tag i" style="left:${(cx)/W*100}%;top:${.8/H*100}%;transform:translateX(-50%)">корешок ${S} мм</div>
  ${S<10&&warnSpine&&!rdy?`<div class="tag" style="left:${cx/W*100}%;top:45%;transform:translateX(-50%)">Текст на корешке не поместится: ${S} мм меньше 10</div>`:''}`;
 }
 return `<div class="spread" style="--spread-bg:${bg};aspect-ratio:${W}/${H}">${inner}${g}</div>`;
}
function txt2(style,text,font,size,color){return `<div class="txt" style="${style};font-family:'${font}',serif;font-size:${size};color:${color}">${text}</div>`}

/* ---------- блоки приложения ---------- */
const HOME_TXT={folder:'Сохранено в папку «Зарайск» · 14:20',browser:'Есть в браузере, в файл не сохранено',cloud:'Сохранено в Яндекс.Диск «Зарайск» · 14:20',download:'Сохранено в браузере · 14:20'};
const VER='1.5';
function topbar({title='Осенний Зарайск 2026',fmt='30×20 · корешок 12 мм',save,home='folder',state,access=false,act,checks=3,narrow=false,bad=false,only=false}={}){
 /* дом проекта (ЛОГИКА §51.1): folder | browser | cloud | download (Firefox/Safari); состояние: ok | busy | dirty | access | cloud | err */
 let text=save??HOME_TXT[home];
 if(!state)state=/не сохранено/i.test(text)?'dirty':text.includes('Ошибка')?'err':'ok';
 const stTip=home==='cloud'&&state!=='cloud'&&state!=='err'?{ok:'save-state-yd',busy:'save-state-yd',dirty:'save-state-yd-dirty',access:'save-state-yd-off',conflict:'save-state-yd-conflict',queue:'save-state-cloud'}[state]:{ok:home==='folder'?'save-state-folder':'save-state',busy:'save-state',dirty:'save-state-file',access:'save-state-access',cloud:'save-state-cloud',err:'save-state-err',conflict:'save-state-yd-conflict'}[state];
 const cls=state==='ok'||state==='busy'?'':state==='err'?' bad':' warn';
 const dot=state!=='ok'&&state!=='busy';   /* §55.2: есть несохранённое — кружок на «Сохранить» */
 const quick=`save-quick-${home}`;
 const chk=`<button class="btn" data-tour="checks" aria-label="${TP.checks[0]}"${tip('checks')}>${ic(checks?'warn':'check')}${checks?`<span class="badge${bad?' bad':''}">${checks}</span>`:''}</button>`;
 if(narrow)return `<header class="topbar">${btn('projects','hub-home')}<div class="title"><span class="pen" aria-hidden="true">${ic('pencil')}</span><input class="name" value="${title}" aria-label="Название книги"${tip('book-title')}></div><span class="sp"></span>${btn('undo','undo')}${btn('redo','redo')}${chk}<button class="btn icon ghost${dot?' has-dot':''}" data-tour="save" aria-label="${TP[quick][0]}${dot?', есть несохранённые изменения':''}"${tip(quick)}>${ic('save')}${dot?'<span class="udot" aria-hidden="true"></span>':''}</button><button class="btn icon primary" data-tour="print" aria-label="${TP['save-as'][0]}"${tip('save-as')}>${ic('print')}</button></header>`;
 return `<header class="topbar">${btn('projects','hub-home')}<div class="title"><span class="pen" aria-hidden="true">${ic('pencil')}</span><input class="name" value="${title}" aria-label="Название книги"${tip('book-title')}></div>
 <span class="fmt" tabindex="0"${tip('spine')}>${fmt}</span><span class="savestate${cls}" role="status" tabindex="0"${tip(stTip)}>${text}${access?(act==='connect'?`<button class="btn"${tip('storage-connect')}>Подключить</button>`:act==='retry'?`<button class="btn"${tip('yd-retry')}>Повторить</button>`:act==='resolve'?`<button class="btn"${tip('yd-resolve')}>Разобраться</button>`:act==='send'?`<button class="btn"${tip('yd-send')}>Отправить сейчас</button>`:act==='recreate'?`<button class="btn"${tip('yd-recreate')}>Создать заново</button>`:`<button class="btn"${tip('return-access')}>Вернуть доступ</button>`):''}</span><span class="sp"></span>
 ${btn('undo','undo')}${btn('redo','redo')}
 ${chk}
 <button class="btn" data-tour="flip" aria-label="${TP.flip[0]}"${tip('flip')}>${ic('flip')}</button>
 ${btn('settings','settings','','','settings')}${only?'':btn('expand','only-on')}
 <span class="split"><button class="btn${dot?' has-dot':''}" data-tour="save"${dot?' aria-label="Сохранить, есть несохранённые изменения"':''}${tip(quick)}>${ic('save')}Сохранить${dot?'<span class="udot" aria-hidden="true"></span>':''}</button><button class="btn" aria-label="${TP['save-more'][0]}"${tip('save-more')}>${ic('chev')}</button></span><span class="split"><button class="btn primary" data-tour="print"${tip('save-as')}>${ic('print')}Печать и экспорт</button><button class="btn primary" aria-label="${TP['save-as-more'][0]}"${tip('save-as-more')}>${ic('chev')}</button></span></header>`;
}
function photoItems({n=12,used=[0,1,2,4,5,7,8],bad=[],miss=[],long=false,ser=[]}){
 let h='';
 for(let i=0;i<n;i++){
  const nm=long?`Зарайск_кремль_осенний_вечер_Диана_оригинал_IMG_${4021+i}_финал.jpg`:`IMG_${4021+i}.jpg`;
  const nmTip=long?` data-tip="${nm}"`:'';   /* полное имя — подсказкой, и только когда оно обрезано */
  if(bad.includes(i))h+=`<button class="ph bad"${tip('ph-bad')}><span class="img">${ic('warn')}</span><span class="nm"${nmTip}>${nm}</span></button>`;
  else if(miss.includes(i))h+=`<button class="ph"${tip('ph-missing')}><span class="img" style="background:var(--surface-2);display:grid;place-items:center;color:var(--text-muted)">${ic('q')}</span><span class="nm"${nmTip}>${nm}</span></button>`;
  else{const u=used.includes(i);const g=ser.find(a=>a.includes(i));h+=`<button class="ph${u?' used':''}${g?' ser':''}"><span class="img" style="background-image:var(--ph-${i%8+1})">${g&&g[0]===i?`<span class="ser-tag"${tip('ph-series')}>Серия: ${g.length}</span>`:''}${u?`<span class="mark"${tip('ph-used')}>${ic('check')}${(i%3)+1}</span>`:''}</span>${u?`<span class="find" role="button" tabindex="0" aria-label="${TP['ph-find'][0]}"${tip('ph-find')}>${ic('search')}</span>`:''}<span class="nm"${nmTip}>${nm}</span></button>`}
 }
 return h;
}
/* полоса загрузки фото из облака (ЛОГИКА §51.16): run | stop | net | auth */
function loadbar({i=12,n=41,st='run'}={}){
 const T={run:`Загружаю из Яндекс.Диска: ${i} из ${n}`,stop:`Загрузка остановлена: ${i} из ${n}`,net:`Нет сети: загружено ${i} из ${n}`,auth:`Вход истёк: загружено ${i} из ${n}`,server:`Яндекс.Диск не отвечает: загружено ${i} из ${n}`,dl:`Яндекс.Диск не отдал фото. Загружено ${i} из ${n}`};
 const B={run:['Остановить','load-stop'],stop:['Продолжить','load-go'],net:['Продолжить','load-go'],server:['Продолжить','load-go'],dl:['Продолжить','load-go'],auth:['Подключить в настройках','storage-connect']}[st];
 return `<div class="loadbar" role="status"><div class="lb-row"><span>${T[st]}</span><button class="btn"${tip(B[1])}>${B[0]}</button></div><div class="bar"><i style="width:${Math.round(i/n*100)}%"></i></div></div>`;
}
function rail({summary='41 из 58 использовано',filter='all',empty=false,missing=false,items,sort='По дате съёмки',note='',loading=null}={}){
 const head=`<div class="head"><h2>Фото</h2><button class="btn icon ghost" aria-label="${TP['add-photos'][0]}"${tip('add-photos')}>${ic('folder')}</button></div>`;
 if(empty)return `<aside class="rail" aria-label="Фото">${ltabs('ph')}${head}<div class="empty-state" style="flex:1">${ic('image')}<b>Здесь будут ваши фото</b><span>Перетащите их или выберите папку</span><button class="btn primary">${ic('folder')}Выбрать папку</button><span class="hint">JPG, PNG, WebP, NEF. HEIC в этом браузере не открывается</span></div></aside>`;
 return `<aside class="rail" aria-label="Фото">${ltabs('ph')}${head}<div class="hint" style="padding:0 var(--s3) var(--s2)">${summary}${note?'<br>'+note:''}</div>
 ${loading?loadbar(loading):''}<div style="padding:0 var(--s3) var(--s2)"><button class="btn${loading?' disabled':''}" style="width:100%" data-tour="auto"${tip(loading?'wait-photos':'auto-build','top')}${loading?' aria-disabled="true"':''}>${ic('layout')}Собрать автоматически</button></div>
 <div class="chips"><button class="chip" aria-pressed="${filter==='all'}">Все</button><button class="chip" aria-pressed="${filter==='free'}"${tip('chip-free')}>Не использованы 17</button><button class="chip" aria-pressed="false"${tip('chip-sort')}>${ic('sort').replace('class="ic"','class="ic" style="width:16px;height:16px;margin-right:4px"')}${sort}</button></div>
 <div class="photos">${items??photoItems({})}</div></aside>`;
}
function film({count=16,cur=3,marks={},cap=8,layouts,empty=false}={}){
 const lay=layouts||['three','two','full','four','mix','six','two','three'];
 let h=`<button class="thumb cover" aria-label="Обложка"${cur===0?' aria-current="true"':''}><span class="box" style="background:#EFE6D4"><i class="tc" style="left:50%;top:0;width:50%;height:100%;background-image:var(--ph-1)"></i></span><span class="n">Обложка</span></button>`;
 const shown=Math.min(count,cap);
 for(let i=1;i<=shown;i++){
  const k=lay[(i-1)%lay.length],it=empty?[]:[(i)%8+1,(i+1)%8+1,(i+2)%8+1,(i+3)%8+1,(i+4)%8+1,(i+5)%8+1];
  h+=`<button class="thumb"${cur===i?' aria-current="true"':''} aria-label="Разворот ${i}"><span class="box">${cells(k,it,{mini:true})}${marks[i]?`<i class="dot ${marks[i]==='bad'?'bad':''}"${tip(marks[i]==='bad'?'dot-bad':'dot-warn','top')}></i>`:''}</span><span class="n">${i}</span></button>`;
 }
 if(count>shown)h+=`<span class="hint" style="flex:none;padding:0 var(--s2)">… ещё ${count-shown} до ${count}</span>`;
 h+=`<button class="thumb add" aria-label="${TP['add-spread'][0]}"${tip('add-spread','top')}><span class="box">${ic('plus')}</span><span class="n">&nbsp;</span></button>`;
 return `<nav class="film" aria-label="Развороты" style="position:relative"><div class="sizer" data-edge="film" role="separator" aria-orientation="horizontal" style="position:absolute;left:0;right:0;top:-3px;height:6px;cursor:row-resize"></div>${h}</nav>`;
}
function guideBtn(on=true,cov=false){const k=cov?(on?'guides-hide-cover':'guides-show-cover'):(on?'guides-hide':'guides-show');return `<button class="btn icon ghost" data-fid="guides" aria-pressed="${on}" aria-label="${TP[k][0]}"${tip(k)}>${ic(on?'grid':'gridoff')}</button>`}
function floatTop(cur=3,n=16,rl='',gl=true){
 return `<div class="sheadbar"><b>Разворот ${cur}</b><small>из ${n} · страницы ${cur*2-1}–${cur*2}</small></div>
 <button class="arrow l" aria-label="${TP.prev[0]}"${tip('prev','right')}>${ic('back')}</button><button class="arrow r" aria-label="${TP.next[0]}"${tip('next','left')}>${ic('forward')}</button>
 <div class="float top" role="toolbar" aria-label="Разворот">${guideBtn(gl)}${rl==='empty'?btn('cycle','relayout-empty','','','','off'):rl==='one'?btn('cycle','relayout-one','','','','off'):btn('cycle','relayout')}${btn('copy','dup','','','dup')}${btn('eye','preview')}${btn('trash','del-spread','danger')}</div>`;
}
function floatBottom(){
 return `<div class="float br">${btn('minus','zoom-out','','top')}<span class="cnt">100%</span>${btn('plus','zoom-in','','top')}</div>`;
}
function main(inner,{ft=true,bt=true,cur=3,n=16,w='min(100%,1200px)',rl='',gl=true}={}){
 return `<section class="main" aria-label="Разворот">${ft?floatTop(cur,n,rl,gl):''}<div style="width:${w};position:relative">${inner}</div>${bt?floatBottom():''}</section>`;
}
const LT=[['ph','image','Фото','tab-photo'],['layout','layout','Макеты','tab-spread'],['text','text','Текст','tab-text'],['bg','bg','Фон','tab-bg'],['book','book','Книга','tab-book']];
const ltabs=(sel='ph')=>`<div class="ltabs" role="tablist" aria-label="Инструменты">${LT.map(([k,i,l,tk])=>`<button class="ltab" role="tab" aria-selected="${k===sel}" aria-label="${l}"${tip(tk,'bottom')}>${ic(i)}</button>`).join('')}</div>`;
const leftPanel=(sel,title,body)=>`<aside class="rail" aria-label="${title}">${ltabs(sel)}<div class="head"><h2>${title}</h2></div><div class="pbody">${body}</div></aside>`;
const props=(title,body)=>`<aside class="panel" aria-label="Свойства"><div class="phead"><h2>${title}</h2>${btn('panel','hide-panel')}</div><div class="pbody">${body}</div></aside>`;
function acc(title,val,open,body='',k=''){
 return `<div class="acc"><button class="ah" aria-expanded="${!!open}"${k?tip(k):''}><b>${title}</b><span class="v">${val}</span>${open?ic('up'):ic('chev')}</button>${open?`<div class="ab">${body}</div>`:''}</div>`;
}
const stepper=(v,label,{lo=false,hi=false,off=false}={})=>`<div class="stepper" role="group" aria-label="${label}"><button aria-label="Меньше"${lo||off?' aria-disabled="true"':''}>−</button><output>${v}</output><button aria-label="Больше"${hi||off?' aria-disabled="true"':''}>+</button></div>`;
function layoutCards(sel='three'){
 return `<div class="cards">${Object.entries(LAYOUTS).map(([k,l])=>`<button class="card" aria-pressed="${k===sel}"><span class="pv">${l.r.map(([x,y,w,h],i)=>`<i style="left:${x*100}%;top:${y*100}%;width:${w*100}%;height:${h*100}%;background:var(--ph-${i%8+1})"></i>`).join('')}</span><span class="t">${l.t}</span></button>`).join('')}</div>`;
}
const MY=[{t:'Моя раскладка 1',r:[[0,0,.5,1],[.5,0,.5,.5],[.5,.5,.25,.5],[.75,.5,.25,.5]]},{t:'Панорама и ряд',r:[[0,0,1,.6],[0,.6,.34,.4],[.34,.6,.33,.4],[.67,.6,.33,.4]],wide:true}];
function myCards(sel,{pages=false,full=false}={}){
 const cell=(l,k)=>`<span class="card-wrap"><button class="card" aria-pressed="${k===sel}"${l.wide&&pages?' aria-disabled="true"':''}><span class="pv">${l.r.map(([x,y,w,h],i)=>`<i style="left:${x*100}%;top:${y*100}%;width:${w*100}%;height:${h*100}%;background:var(--ph-${i%8+1})"></i>`).join('')}</span><span class="t">${l.t}</span>${l.wide?'<small class="hint">весь разворот</small>':''}</button><button class="card-x" aria-label="Удалить раскладку «${l.t}»"${tip('my-del')}>${ic('close')}</button></span>`;
 return `<div class="cards">${MY.map(cell).join('')}</div>${full?'<span class="hint">Не больше 12 своих раскладок. Удалите ненужную</span>':''}<button class="btn"${full?' disabled':''}${tip('my-save')}>${ic('plus')}Сохранить эту раскладку</button>`;
}
function bodyLayoutMy(o={}){
 return scope('this',3)+acc('Раскладка','Четыре поровну',true,layoutCards('three')+`<span class="lbl">Мои раскладки · ${o.full?12:MY.length} из 12</span>`+myCards(o.sel,o))+acc('Сетка','По страницам',false,'','grid');
}
function scope(sel='this',n=3){
 return `<div class="seg" role="group" aria-label="${TP.scope[0]}" style="align-self:stretch"${tip('scope')}><button style="flex:1" aria-pressed="${sel==='all'}"${tip('scope-all')}>Все развороты</button><button style="flex:1" aria-pressed="${sel==='this'}"${tip('scope-this')}>Этот разворот</button></div>${sel==='all'?`<span class="hint">Изменения коснутся всех ${n} разворотов</span>`:''}`;
}
function bodyLayout({sel='three',n=3}={}){
 return scope('this',n)+
 acc('Раскладка',LAYOUTS[sel].t,true,layoutCards(sel))+
 acc('Сетка','По страницам',false,'','grid')+acc('Направляющие','Линии',false);
}
function bodyBg({own=false,sc='this'}={}){
 return scope(sc,16)+acc('Фон',own&&sc==='this'?'Свой фон':'Белый',true,`<div class="row sb"><span class="lbl">Цвет</span><input class="inp color" type="color" value="#ffffff" style="width:60px;padding:2px" aria-label="Цвет"></div>${own&&sc==='this'?'<div class="row"><button class="btn sm">Сбросить к общему</button></div>':''}`);
}
function bodySpread({gap='1',gut='1',gutOff=false,gapLo=false,gapHi=false,gutLo=false,gutHi=false,sc='this'}={}){
 return scope(sc,16)+acc('Поля и зазор',`Поля 0 · зазор ${gap} · у сгиба ${gut} мм`,true,
  `<div class="row sb">${lblh('Внешние поля, мм','margin')}${stepper('0','Внешние поля, мм',{lo:true})}</div>
   <div class="row sb">${lblh('Между фото, мм','gap')}${stepper(gap,'Между фото, мм',{lo:gapLo,hi:gapHi})}</div>
   <div class="row sb">${lblh('У сгиба, мм',gutOff?'gutter-off':'gutter')}${stepper(gut,'У сгиба, мм',{lo:gutLo,hi:gutHi,off:gutOff})}</div>${gutOff?'<span class="hint">Фото идёт через сгиб</span>':''}`)+
 acc('Проверка печати','3',false);
}
const spreadProps=(o={})=>props('Разворот',bodySpread(o));
const capSec=(date)=>acc('Подпись',date?'дата съёмки':'даты нет',true,`<span class="hint">Выберите текст, который появится под фото. Потом его можно переписать.</span><button class="btn choice"${date?'':' disabled'}${tip('caption-date')}><span class="t">${date?date:'Дата съёмки'}</span></button>${date?'':'<span class="hint">В снимке нет даты съёмки. Подпись с датой недоступна</span>'}<button class="btn choice"${tip('caption-blank')}><span class="t">Подпись</span></button>`);

/* Наклон фото (Логика §41) */
function tfmt(v){return (v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(1).replace('.',',')+'°'}
function tiltRow(v=0,{na=false}={}){
 return `<div class="tone"><div class="th"><label for="c-tilt"${tip(na?'tilt-na':'tilt','top')}>Поворот</label><output class="tv${v?' ch':''}">${tfmt(v)}</output><button class="rs" aria-label="Сбросить «Поворот»"${v&&!na?'':' aria-disabled="true"'}${tip('tilt-reset','top')}>${ic('undo')}</button></div><input id="c-tilt" class="range zero" type="range" min="-1800" max="1800" value="${Math.round(v*10)}" aria-label="Поворот: влево против часовой стрелки, вправо по часовой"${na?' disabled':''}></div>`;
}
const gridLn=(d)=>`linear-gradient(to ${d},transparent calc(33.33% - .5px),rgba(255,255,255,.6) calc(33.33% - .5px),rgba(255,255,255,.6) calc(33.33% + .5px),transparent calc(33.33% + .5px),transparent calc(66.66% - .5px),rgba(255,255,255,.6) calc(66.66% - .5px),rgba(255,255,255,.6) calc(66.66% + .5px),transparent calc(66.66% + .5px))`;
const tiltHandle=`<button style="position:absolute;left:calc(50% - 8px - var(--hit));bottom:8px;width:var(--hit);height:var(--hit);padding:0;border:0;border-radius:50%;display:grid;place-items:center;background:var(--float-bg);color:var(--text);box-shadow:var(--shadow-float);z-index:4" aria-label="${TP['tilt-handle'][0]}"${tip('tilt-handle','top')}>${ic('rotate')}</button>`;
const tiltGrid=`<div aria-hidden="true" style="position:absolute;left:0;top:0;width:50%;height:100%;pointer-events:none;background:${gridLn('right')},${gridLn('bottom')}"></div>`;
/* Цветокоррекция фото (Логика §40, расширение §40.9) */
const COLOR_TABS=[
 ['light','Свет',[
  ['Тон',[['exp','Экспозиция','Темнее — светлее','tone-exp'],['con','Контраст','Мягче — жёстче','tone-con']]],
  ['Света и тени',[['hi','Света','Притушить — добавить','tone-hi'],['sh','Тени','Затемнить — осветлить','tone-sh'],['wh','Белые','Приглушить — очистить','tone-wh'],['bl','Чёрные','Глубже — матовее','tone-bl']]]]],
 ['color','Цвет',[
  ['Баланс белого',[['temp','Температура','Холоднее — теплее','tone-temp'],['tint','Оттенок','Зеленее — розовее','tone-tint']]],
  ['Насыщенность',[['sat','Насыщенность','Бледнее — ярче','tone-sat'],['vib','Красочность','Оживить тусклые цвета','tone-vib']]],
  ['Тонирование',[['tsh','Тон теней','Холоднее — теплее','tone-tsh'],['thi','Тон светов','Холоднее — теплее','tone-thi']]]]],
 ['fx','Эффекты',[
  ['Края и детали',[['cla','Чёткость','Мягче — рельефнее','tone-cla'],['vig','Виньетка','Затемнить — осветлить','tone-vig']]]]]];
const COLOR_STYLES=['Ярче','Тёплый','Пейзаж','Мягкий портрет','Плёнка','Дымка прочь','Ч/Б классика','Сепия'];
const cfmt=(k,v)=>k==='exp'?(v>0?'+':v<0?'−':'')+Math.abs(v/50).toFixed(2).replace('.',','):(v>0?'+':v<0?'−':'')+Math.abs(v);
const NO_COLOR={temp:0,tint:0,exp:0,con:0,hi:0,sh:0,wh:0,bl:0,sat:0,vib:0,tsh:0,thi:0,cla:0,vig:0,bw:0};
function colorHist(){
 const f=(c,pts)=>`<path d="M0 40 ${pts.map((y,i)=>`L${i*12.5} ${40-y}`).join(' ')} L100 40Z" fill="${c}" opacity=".55"/>`;
 return `<svg class="hist" viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label="Гистограмма яркости: больше всего средних тонов, света не обрезаны" style="width:100%;height:56px;background:var(--surface-2);border-radius:var(--r2)">${f('#ff6b5f',[2,8,20,30,26,14,6,1,0])}${f('#5fd39a',[1,6,16,28,30,18,8,2,0])}${f('#7fa8ff',[4,14,26,24,16,9,4,1,0])}</svg>`;
}
function toneRow([k,label,hint,tk],v){
 return `<div class="tone"><div class="th"><label for="c-${k}"${tip(tk,'top')}>${label}</label><output class="tv${v?' ch':''}">${cfmt(k,v)}</output><button class="rs" aria-label="Сбросить «${label}»"${v?'':' aria-disabled="true"'}${tip('color-reset-one','top')}>${ic('undo')}</button></div><input id="c-${k}" class="range zero ${k==='temp'||k==='tint'?'t-'+k:''}" type="range" min="-100" max="100" value="${v}" aria-label="${label}: ${hint}"></div>`;
}
/* Логика §47: выпадающий список «Стиль» (готовые стили и свои пресеты, §46) */
const ddOpt=(t,{on=false,x=false,tk='color-style'}={})=>`<div class="dd-o" role="option" aria-selected="${on}"${tip(tk,'top')}><span class="v">${t}</span>${on?ic('check'):''}${x?`<button class="dd-x" aria-label="Удалить пресет «${t}»"${tip('preset-del','top')}>${ic('close')}</button>`:''}</div>`;
function ddown({label,val,open=false,list='',aria=''}){
 return `<div class="dd"><button class="dd-t" aria-haspopup="listbox" aria-expanded="${open}" aria-label="${aria||label}"${tip('color-style','top')}><span class="v">${val}</span>${open?ic('up'):ic('chev')}</button>${open?`<div class="dd-l" role="listbox" aria-label="${label}">${list}</div>`:''}</div>`;
}
function styleDd({sty='',presets=[],pon='',full=false,n=0,open=false}){
 const val=sty?sty:pon?`<i>Мой</i>${pon}`:n?'Свои значения':'Без стиля';
 const mine=presets.length?presets.map(t=>ddOpt(t,{on:t===pon,x:true,tk:'preset-apply'})).join(''):'<div class="dd-e">Пока нет своих. Настройте цвет и сохраните</div>';
 const off=!n||full;
 const list=`<div class="dd-s"><div class="dd-g">Мои пресеты · ${presets.length} из 20</div>${mine}<div class="dd-g">Готовые</div>${COLOR_STYLES.map(s=>ddOpt(s,{on:s===sty})).join('')}</div><div class="dd-sep"></div><div class="dd-o"${off?' aria-disabled="true"':''} role="option"${tip('preset-save','top')}><span class="v">${ic('plus')} Сохранить как пресет…</span></div>${!n&&!full?'<div class="dd-e">Сначала настройте цвет</div>':''}${full?'<div class="dd-e">Не больше 20 своих пресетов. Удалите ненужный</div>':''}`;
 return `<div class="field"><span class="lbl">Стиль</span></div><div class="row" style="align-items:flex-start;position:relative">${ddown({label:'Стиль',val,open,list})}<button class="btn"${tip('color-auto','top')}>Авто</button></div>`;
}
const savePresetDlg=(err='',name='Мой пресет 3')=>dlg('Сохранить пресет цвета',`<label class="lbl" for="pn">Название</label><input class="inp" id="pn" value="${name}" maxlength="24" style="width:100%">${err?`<span class="hint" style="color:var(--bad)">${err}</span>`:'<span class="hint">До 24 символов. Сохранятся только значения цвета, не фото и не кадр</span>'}<div class="banner info">${ic('info')}<span class="t">Сохранится: 8 из 15 значений. Экспозиция +0,28, Контраст +20, Света −35, Тени +30, …</span></div><span class="hint">Пресеты живут в этом браузере. Если очистить данные браузера, они пропадут; в готовых книгах цвет остаётся</span>`,'<button class="btn">Отмена</button><button class="btn primary">Сохранить</button>');
function colorAcc(all={},{open=true}={}){
 const {_note:note='',_orig:orig=false,_err:err='',_tab:tab='light',_style:sty='',_presets:presets,_pon:pon='',_pfull:pfull=false,_dd:dd=false,...vals}=all;
 const v={...NO_COLOR,...vals},n=Object.values(v).filter(Boolean).length;
 const cnt=(g)=>g.flatMap(([,rows])=>rows).filter(r=>v[r[0]]).length+(g===COLOR_TABS[1][2]&&v.bw?1:0);
 const cur=COLOR_TABS.find(t=>t[0]===tab)||COLOR_TABS[0];
 const bwBtn=cur[0]==='color'?`<button class="btn" aria-pressed="${!!v.bw}"${tip('color-bw','top')}>${ic('contrast')}Чёрно-белое</button>`:'';
 const body=`${colorHist()}<div class="row"><button class="btn" style="flex:1" aria-pressed="${orig}"${tip('color-before','top')}>${ic(orig?'eye':'eyeoff')}${orig?'Показать':'Скрыть'}</button><button class="btn" style="flex:1"${n?'':' aria-disabled="true"'}${tip('color-reset-all','top')}>${ic('undo')}Сбросить</button></div>
 ${err?`<div class="banner bad">${ic('warn')}<span class="t">${err}</span></div>`:''}
 ${styleDd({sty,presets:presets||[],pon,full:pfull,n,open:dd})}
 <div class="seg" role="group" aria-label="Группа ползунков" style="align-self:stretch">${COLOR_TABS.map(([id,t,g])=>{const c=cnt(g);return `<button style="flex:1" aria-pressed="${id===cur[0]}"${tip('color-tab','top')}>${t}${c?` · ${c}`:''}</button>`}).join('')}</div>
 ${cur[2].map(([g,rows])=>`<div class="tgroup"><span class="lbl">${g}</span>${rows.map(r=>toneRow(r,v[r[0]])).join('')}</div>`).join('')}${bwBtn}
 ${note?`<div class="banner info">${ic('info')}<span class="t">${note}</span></div>`:''}`;
 return acc('Цвет',n?`изменено: ${n}`:'без правок',open,body);
}
/* Логика §45: источник снимка у NEF */
function srcBlock(m){
 const raw=m==='raw'||m==='busy';
 const seg=`<div class="seg" role="group" aria-label="Источник снимка" style="align-self:stretch"><button style="flex:1" aria-pressed="${!raw}">Снимок камеры</button><button style="flex:1" aria-pressed="${raw}">Проявка RAW</button></div>`;
 const note=m==='busy'?`<div class="banner info">${ic('info')}<span class="t">Проявляется… 2 из 12</span><button class="btn">Отмена</button></div><div class="bar"><i style="width:17%"></i></div>`
  :m==='fail'?`<div class="banner warn">${ic('warn')}<span class="t">DSC_7461.NEF: проявка не получилась (камера или сжатие не поддерживаются). Взят снимок камеры</span></div>`
  :m==='nomod'?`<div class="banner warn">${ic('warn')}<span class="t">Проявка недоступна: не загрузился модуль. Используется снимок камеры</span></div>`
  :m==='mem'?`<div class="banner warn">${ic('warn')}<span class="t">DSC_7461.NEF: не хватило памяти, взят снимок камеры</span></div>`
  :m==='raw'?`<span class="hint">Проявка RAW: 6032×4032 px, баланс белого камеры, sRGB. Светлее и контрастнее делает «Цвет» (кнопка «Авто»)</span>`
  :`<span class="hint">Взят встроенный снимок камеры (6016×4016 px)</span>`;
 return `<div class="field"><span class="lbl">Источник снимка</span></div>${seg}${note}<button class="btn"${m==='busy'?' aria-disabled="true"':''}>Для всех NEF книги</button>`;
}
function bodyFoto({dpi='187 dpi · среднее',cls='mid',zoom=130,used='Это фото уже есть в книге: разворот 4',date='14 октября 2026',color,kadr=true,tilt=0,fit='cover',zoomNote='',file='IMG_4026.jpg',fileHint='6000×4000 px · разворот 3, ячейка 3',src}={}){
 return `<div class="field"><span class="lbl">Фото</span><b>${file}</b><span class="hint">${fileHint}</span></div>
 ${src?srcBlock(src):''}
 <div class="banner ${cls==='low'?'bad':cls==='mid'?'warn':'ok'}">${ic(cls==='good'?'check':'warn')}<span class="t">Качество: ${dpi}</span>${help('quality')}</div>
 ${acc('Кадр','Масштаб '+zoom+'%'+(tilt?' · поворот '+tfmt(tilt):''),kadr,`<input class="range" type="range" min="100" max="400" value="${zoom}" aria-label="${TP.range[0]}"${tip('range')}>${zoomNote?`<span class="hint">${zoomNote}</span>`:''}${tiltRow(tilt,{na:fit==='contain'})}<div class="row"><button class="btn"${tip('rotate')}>${ic('rotate')}На 90°</button><button class="btn"${tip('crop')}>${ic('crop')}Кадр</button></div><div class="seg" role="group" aria-label="Подгонка фото" style="align-self:stretch"><button style="flex:1" aria-pressed="${fit==='cover'}"${tip('fit-cover','top')}>На всю ячейку</button><button style="flex:1" aria-pressed="${fit==='contain'}"${tip('fit-contain','top')}>Целиком</button></div>`)}
 <button class="btn">${ic('swap')}Заменить фото</button><button class="btn danger"${tip('clear')}>${ic('trash')}Убрать из ячейки</button>
 ${color?colorAcc(color):''}
 ${capSec(date)}
 ${acc('Ячейка','делить, объединить',false)}
 <div class="banner info">${ic('info')}<span class="t">${used}</span></div>`;
}
function bodyText(){
 const pairs=[['Классика','Cormorant Garamond','Lora'],['Журнальная','Playfair Display','Montserrat'],['Рукописная','Marck Script','Jost'],['Минимализм','Jost','Montserrat']];
 return acc('Пары шрифтов','для всей книги',true,pairs.map(([t,h,b],i)=>`<button class="fontcard" aria-pressed="${i===0}"${tip('font-pair')}><span><span class="s" style="font-family:'${h}'">${t}</span><br><small>${h} + ${b}</small></span></button>`).join(''))+
 `<div class="field"><span class="lbl">Тексты на развороте</span></div><button class="btn" aria-pressed="true" style="justify-content:flex-start;gap:var(--s2)"><b>Текст 1</b><span class="hint">Осенний Зарайск</span></button><button class="btn" style="justify-content:flex-start;gap:var(--s2)"><b>Текст 2</b><span class="hint">Фото: Диана</span></button>
 <button class="btn primary"${tip('add-text')}>${ic('text')}Добавить текст</button><span class="hint">Шрифт, размер, цвет и положение правятся на самом тексте: нажмите на него на холсте</span>`+
 acc('Тонкая настройка','1.15 · 0',false);
}
/* Снимки проекта (Логика §25) */
const plr=(n,a,b,c)=>{const m=n%100,d=n%10;return m>10&&m<15?c:d===1?a:d>1&&d<5?b:c};
const SNAPS=[
 {n:'Перед печатью: фото на сгибе',t:'14 ноя, 15:20',s:16,f:'30×20',ph:1},
 {n:'До смены формата на 25×25',t:'14 ноя, 14:05',s:16,f:'30×20',ph:2,auto:1},
 {n:'Снимок 12 ноя, 21:40',t:'12 ноя, 21:40',s:14,f:'30×20',ph:3}];
function snapRow(x,{ask=false,edit=false,bad=false}={}){
 const name=edit?'<input class="inp" value="'+x.n+'" aria-label="Имя снимка" style="min-width:0">':'<button'+tip('snap-name','top')+'>'+x.n+'</button>'+(x.auto?'<span class="badge auto">авто</span>':'');
 const meta=bad?'Снимок повреждён':x.t+' · '+x.s+' '+plr(x.s,'разворот','разворота','разворотов')+' · '+x.f;
 const trash='<button class="btn icon ghost danger" aria-label="Удалить снимок"'+tip('snap-del','top')+'>'+ic('trash')+'</button>';
 const back='<button class="btn"'+tip('snap-back','top')+'>'+ic('undo')+'Вернуться</button>';
 const act=ask?'<span class="sn-ask">Удалить снимок?</span><button class="btn">Нет</button><button class="btn danger">Да, удалить</button>':bad?trash:back+trash;
 return '<li'+(bad?' class="bad"':'')+'><span class="sn-th" style="background-image:'+(bad?'none':'var(--ph-'+x.ph+')')+'"></span><span class="sn-main"><span class="sn-name">'+name+'</span><span class="sn-meta">'+meta+'</span></span><span class="sn-act">'+act+'</span></li>';
}
function bodySnaps({list=SNAPS,ask=-1,edit=-1,full=false,mob=false,idb=true,badAt=-1,msg=''}={}){
 const dead=!idb||full;
 const save='';
 const warn=idb?'':'<div class="banner warn">'+ic('warn')+'<span class="t">В этом режиме браузер не хранит снимки. Сохраняйте книгу в файл</span></div>';
 const note=msg?'<div class="banner '+msg[0]+'">'+ic(msg[0]==='bad'?'warn':'check')+'<span class="t">'+msg[1]+'</span></div>':'';
 const body=!idb?'':list.length?'<ul class="snaps">'+list.map((x,i)=>snapRow(x,{ask:i===ask,edit:i===edit,mob,bad:i===badAt})).join('')+'</ul>':'<span class="hint">Снимков пока нет. Создайте снимок перед большой правкой: меню у кнопки «Сохранить»</span>';
 return warn+note+save+body+(full?'<span class="hint">20 из 20: чтобы сохранить новый снимок, удалите ненужный</span>':'');
}
const trialAcc=(o)=>o?acc('Пробная печать','',true,'<span class="hint">Тест-лист и разворот кусками на листах A4 в натуральную величину</span><button class="btn"'+tip('trial-open')+'>'+ic('print')+'Открыть</button>','trial'):acc('Пробная печать','',false,'','trial');
const snapAcc=(o)=>o?acc('Снимки',o.v||String((o.list||SNAPS).length),true,bodySnaps(o),'snap'):acc('Снимки','3',false,'','snap');
function bodyKniga({n=16,layer='без',spine=12,err=false,f='30x20',na={},snaps=null,trial=false}={}){
 const F=FM[f],cw=F.base+spine,cpx=Math.round(cw*300/25.4);
 return `<div class="field"><label>Название</label><input class="inp" value="Осенний Зарайск 2026"></div>
 <div class="field">${lblh('Формат','format','label')}${fmtPickN(f,na)}</div>
 <div class="field">${lblh('Прослойка','layer','label')}<div class="seg" style="align-self:flex-start"><button aria-pressed="${layer==='без'}">Без</button><button aria-pressed="${layer==='1 мм'}">1 мм</button>${f==='30x30'?`<button aria-pressed="false" aria-disabled="true"${tip('layer-na','top')}>2 мм</button>`:`<button aria-pressed="${layer==='2 мм'}">2 мм</button>`}</div></div>
 <div class="field">${lblh('Разворотов','spreads','label')}${stepper(n,'Число разворотов')}</div>
 <div class="banner info">${ic('info')}<span class="t">Корешок ${spine} мм · обложка ${cw}×${F.ch} мм (${cpx}×${F.cp} px)</span>${help('spine')}</div>
 ${acc('Обложка','v7 Осенний Зарайск',false)}
 ${snapAcc(snaps)}
 ${trialAcc(trial)}`;
}
const LV={p:['Ошибка','lv-error'],w:['Внимание','lv-warn'],i:['Совет','lv-tip']};
const lvb=c=>`<span class="lv ${c}" tabindex="0"${tip(LV[c][1])}>${LV[c][0]}</span>`;
function bodyChecks(fill=0){
 const L=[['p','Фото не найдено: разворот 3, ячейка 2'],['w','Пустая ячейка: разворот 5, ячейка 3'],['w','Фото мелкое для такого размера (110 dpi): разворот 7'],['w','Текст слишком близко к краю — может обрезаться: разворот 9'],['w','Текст на сгибе: разворот 11'],['i','12 фото не использованы']];
 const fr=fill?`<div class="fillrow"><b>Пустых ячеек: ${fill}</b><button class="btn"${tip('fill-empty')}>Заполнить</button></div>`:'';
 return fr+`<ul class="list">${L.map(([c,t])=>`<li>${lvb(c)}<span class="tx">${t}</span>${ic('chev').replace('M6 9l6 6 6-6','M9 6l6 6-6 6')}</li>`).join('')}</ul>`;
}
function panel(sel,body,cov=false){
 if(sel==='f')return props('Фото',body);
 if(sel==='p')return props('Разворот',body);
 if(sel==='c')return props('Ячейка',body);
 if(sel==='t')return leftPanel('text','Текст',body);
 if(sel==='k')return leftPanel('book','Книга',body);
 if(sel==='bg')return leftPanel('bg','Фон',body);
 return cov?leftPanel('book','Обложка',body):leftPanel('layout','Макеты',body);
}
function app({w=1440,h=900,theme='dark',narrow=false,tabAt=1,topbarO,railH,filmH,mainH,panelH,banner='',overlay='',cls=''}={}){
 const mt=narrow?`<nav class="mini-tabs" role="tablist">${[['image','Фото'],['layout','Разворот'],['text','Текст'],['book','Книга']].map(([i,l],k)=>`<button class="tab" role="tab" aria-selected="${k===tabAt}" aria-label="${l}">${ic(i)}<span>${l}</span></button>`).join('')}</nav>`:'';
 return `<div class="app ${narrow?'narrow':''} ${cls}" data-theme="${theme}" style="width:${w}px;height:${h}px;--spread-ar:${SW}/${SH}">${topbar(topbarO||{narrow})}${banner}${narrow?'':railH}${mainH}${filmH}${narrow?mt:panelH}${overlay}</div>`;
}
function dlg(title,body,foot,{wide=false,close=true}={}){
 return `<div class="scrim"><div class="dialog${wide?' wide':''}" role="dialog" aria-modal="true" aria-label="${title}"><div class="dh"><h3>${title}</h3>${close?btn('close','close'):''}</div><div class="db">${body}</div>${foot?`<div class="df">${foot}</div>`:''}</div></div>`;
}
/* ---------- рамки ---------- */
const frame=(label,w,h,html,note='')=>({label,w,h,html,note});
const plain=(w,h,html,theme='dark')=>`<div data-theme="${theme}" style="width:${w}px;height:${h}px;background:var(--bg);color:var(--text);padding:32px;display:flex;align-items:center;justify-content:center;font-family:var(--font-ui)"><div style="width:100%">${html}</div></div>`;
const blank=(inner,w=1440,h=900)=>`<div class="app no-panel" data-theme="dark" style="width:${w}px;height:${h}px;grid-template-columns:1fr;grid-template-areas:'top' 'ban' 'main' 'film';grid-template-rows:var(--topbar-h) auto 1fr auto;">${topbar({checks:0})}<section class="main" style="grid-area:main"></section>${inner}</div>`;

function desktop(o={}){
 const {sel,hover,layout='three',items=[1,2,3],tab='r',body,theme,extra='',q,banner,overlay,marks,cur=3,count=16,railO={},filmO={},guides='min',pillAt,mainO={},topO}=o;
 const sp=spread({layout,items,sel,hover,q,guides,extra:extra+(pillAt?pill(...pillAt):'')});
 /* слева вкладка инструментов, справа свойства выбранного (вариант C1): «Фото» и «Разворот» без своего тела — по умолчанию */
 const left=tab==='t'||tab==='k'?panel(tab,body):rail(railO);
 const right=tab==='c'?props('Ячейка',body):tab==='f'?props('Фото',body):tab==='r'&&body?props('Проверка печати',body):spreadProps();
 return app({theme,topbarO:topO,railH:left,filmH:film({count,cur,marks,...filmO}),mainH:main(sp,{cur,n:count,...mainO}),panelH:right,banner,overlay});
}
const BOARDS=[];
const board=(id,title,logic,desc,frames)=>BOARDS.push({id,title,logic,desc,frames});

/* A1 */
board('A1','Рабочий экран: обычное состояние','Логика §2, §6, §16 · десктоп 1440','Слева панель инструментов с пятью вкладками-значками (по умолчанию «Фото»; имя вкладки — в подсказке и в заголовке панели). По центру разворот с плавающими элементами: стрелки, действия, линии, масштаб. Справа свойства выбранного объекта («Разворот», когда выбрать нечего). Внизу лента разворотов и сводка книги.',[
 frame('Десктоп 1440×900',1440,900,desktop({})),
 frame('Узкий десктоп 1100×760',1100,760,app({w:1100,h:760,railH:rail({}),filmH:film({count:16,cur:3,cap:5}),mainH:main(spread({layout:'three',items:[1,2,3],guides:'min'}),{cur:3,n:16}),panelH:spreadProps()}))]);
/* A2 */
board('A2','Выделенная ячейка и режим «Кадр»','Логика §6.4, §6.5','Над ячейкой плашка быстрых действий. Режим «Кадр» живёт, пока выделена одна ячейка с фото: вне ячейки видно остальное фото полупрозрачным, ручки по углам (зона нажатия 32 px и больше).',[
 frame('Ячейка выделена (разворот 3, ячейка 3)',1440,900,desktop({sel:2,pillAt:[75,50],tab:'f',body:bodyFoto({}),hover:undefined,q:{2:['mid','187 dpi']}})),
 frame('Режим «Кадр»',1440,900,desktop({sel:2,tab:'f',body:bodyFoto({dpi:'142 dpi · мелкое',cls:'low',zoom:210}),q:{2:['low','142 dpi']},
  extra:`<div class="cropghost" style="${ps(255,60,380,200).replace(/;/g,';')};background-image:var(--ph-3)"></div>`+[[304,102],[608-3,102],[304,200],[608-3,200]].map(([x,y])=>`<i class="handle" style="left:${x/SW*100}%;top:${y/SH*100}%"></i>`).join('')+
   `<div class="pillbar" style="left:75%;top:50%;transform:translate(-50%,calc(-100% - 8px))">Тяните фото внутри кадра <button class="btn ok pill icon" aria-label="${TP['crop-done'][0]}"${tip('crop-done','top')}>${ic('check')}</button></div>`}))]);
/* A3 */
board('A3','Пустые состояния','Логика §13','Пустая лента, пустой разворот с выбором раскладки, пустая ячейка. На пустом развороте карточка «Одна на разворот» есть всегда (Логика §39.1): нажатие сразу ставит режим «На весь разворот». Первый запуск — на доске V3.',[
 frame('Пустой проект: лента и разворот',1440,900,app({railH:rail({empty:true}),filmH:film({count:16,cur:1,cap:5,layouts:['full'],empty:true}),
  mainH:`<section class="main" aria-label="Разворот">${floatTop(1,16)}<div style="width:min(100%,1200px);position:relative">${spread({items:[],layout:'full',style:'opacity:.0;position:absolute;inset:0',mini:true})}<div class="spread" style="display:grid;place-items:center;background:var(--surface)"><div class="empty-state"><b>Выберите раскладку</b><div style="width:min(100%,640px)">${layoutCards('')}</div></div></div></div>${floatBottom()}</section>`,
  panelH:spreadProps()})),
 frame('Пустая ячейка при наведении',1440,520,plain(1440,520,`<div style="width:900px;margin:0 auto">${spread({layout:'three',items:[1,'e',3],hover:1})}</div><p style="text-align:center;color:var(--text-muted)">Перетащите фото или нажмите — откроется выбор из ленты</p>`))]);
/* V3 (бывшая A8): страница «Все проекты» — ЛОГИКА §51.6 */
const HM={folder:['folder',n=>`Папка «${n}»`],browser:['browser',()=>'Только браузер'],cloud:['cloud',n=>`Яндекс.Диск «${n}»`]};
const BOOKS=[
 {t:'Осенний Зарайск 2026',m:'30×20 · 16 разворотов',w:'сегодня в 14:20',ph:1,home:'folder',hn:'Зарайск'},
 {t:'Свадьба',m:'30×20 · 24 разворота',w:'вчера в 21:05',ph:4,home:'cloud',hn:'Свадьба',st:'cloudoff'},
 {t:'Отпуск в Карелии',m:'30×30 · 20 разворотов',w:'12 октября в 09:00',ph:6,home:'folder',hn:'Карелия',st:'access'},
 {t:'Дача, лето',m:'25×25 · 12 разворотов',w:'3 августа',ph:2,empty:1,home:'browser',st:'nofile'},
 {t:'Дом у реки',m:'21×30 · 18 разворотов',w:'20 июля',ph:7,home:'folder',hn:'Дом_у_реки',st:'lost'},
 {t:'Осенний Зарайск 2026 (копия до восстановления)',m:'30×20 · 15 разворотов',w:'вчера в 21:05',ph:2,home:'browser',st:'copy'}];
const bookCover=b=>b.bad?ic('warn'):b.sample?ic('book'):b.empty?`<span class="bk-empty">${ic('book')}<small>Пока без превью</small></span>`:`<i class="full" style="background-image:var(--ph-${b.ph})"></i>`;
const bookMeta=b=>b.bad?'Запись повреждена. Откройте файл':b.sample?'Готовый пример · 16 разворотов · откроется копией':`${b.m} · ${b.w}`;
const BST={queue:['warn','Не отправлено'],cloudoff:['warn','Облако не подключено'],access:['warn','Нужен доступ'],lost:['bad','Папка не найдена'],nofile:['warn','Нет файла на диске'],copy:['info','Копия'],ok:['ok','Готов']};
const bookFoot=(b,ask)=>{
 if(b.sample||b.bad)return (b.bad?'<span class="badge bad txt">Не открыть</span>':'')+(b.sample?'':'<span class="sp"></span>');
 const [ic0,fn]=HM[b.home];
 const hb=`<span class="homebadge">${ic(ic0)}<span>${fn(b.hn)}</span></span>`;
 const sb=b.st&&b.st!=='ok'?`<span class="badge ${BST[b.st][0]} txt">${BST[b.st][1]}</span>`:'';
 const act=b.st==='access'?`<button class="btn"${tip('hub-regain')}>Вернуть доступ</button>`:b.st==='cloudoff'?`<button class="btn"${tip('storage-connect')}>Подключить в настройках</button>`:b.st==='lost'?`<button class="btn"${tip('hub-relocate')}>Указать место</button>`:'';
 return hb+sb+act+'<span class="sp"></span><span class="bk-trash">'+btn('trash','recent-del','danger')+'</span>';
};
const bookCard=(b,{ask=false,hover=false}={})=>`<li class="bookcard${b.sample?' sample':''}${b.bad?' bad':''}${hover?' is-hover':''}"${b.bad?'':' tabindex="0"'}><span class="bk-cover">${bookCover(b)}</span><b>${b.t}</b><small>${bookMeta(b)}</small><div class="bk-foot">${bookFoot(b,ask)}</div>${ask?'<div class="menu-pop confirm-pop" role="alertdialog"><p>Удалить проект из списка? Файлы на диске и в облаке останутся</p><div class="cp-btns"><button class="btn">Отмена</button><button class="btn danger">Удалить</button></div></div>':''}</li>`;
const SAMPLE={t:'Осенний Зарайск 2026 · пример',sample:true};
const homeEmpty=()=>`<div class="empty-state">${ic('book')}<h2>Соберите фотокнигу для печати</h2><span>Начните с формата и числа разворотов</span><div class="row"><button class="btn primary">${ic('plus')}Новая фотокнига</button><button class="btn">${ic('folder')}Открыть проект</button></div><span class="hint">Проект живёт в папке на диске или в Яндекс.Диске (его подключают в «Настройках») и сохраняется сам. Только в браузере его можно потерять при очистке данных сайта</span></div>`;
const homeNoDb=()=>`<div class="banner top warn">${ic('warn')}<span class="t">В этом режиме браузер не запоминает проекты. Сохраняйте в папку или файл</span></div>`;
const homeLocal=()=>`<div class="banner top warn">${ic('warn')}<span class="t">Вы открыли конструктор по адресу localhost. Проекты, сохранённые на 127.0.0.1, здесь не видны</span><button class="btn">Открыть 127.0.0.1:8767</button></div>`;
const menuItem=(i,t,{k='',sub='',off=false,sel=false}={})=>`<div class="dd-o" role="menuitem"${off?' aria-disabled="true"':''}${sel?' aria-selected="true"':''}>${i?ic(i):''}<span class="v">${t}${sub?`<small>${sub}</small>`:''}</span>${k?`<span class="k">${k}</span>`:''}</div>`;
const openMenu=(ff)=>`<div class="menu-pop" role="menu" style="top:calc(100% + 4px);left:0">${menuItem('folder','Файл проекта…',{sub:'.fotokniga.json'})}${menuItem('folder','Папку проекта…',{sub:ff?'Только в Chrome и Edge':'Книга с фото в одной папке',off:ff})}${menuItem('folder','ZIP-архив…',{sub:'Появится позже',off:true})}${menuItem('share','Пакет книги…',{sub:ff?'Только в Chrome и Edge':'Папка «Поделиться»',off:ff})}${menuItem('cloud','Из Яндекс.Диска…',{sub:'Проекты из папки приложения'})}<div class="dd-sep"></div>${menuItem('search','Найти проекты в папке…',{sub:ff?'Только в Chrome и Edge':'Ищем книги внутри выбранной папки',off:ff})}</div>`;
function hubTop({compact=false,menu=null,narrow=false}={}){
 const ob=(compact?`<button class="btn icon" aria-label="${TP['hub-open'][0]}"${tip('hub-open','bottom')}>${ic('folder')}</button>`:`<button class="btn"${tip('hub-open','bottom')}>${ic('folder')}Открыть проект${ic('chev')}</button>`);
 const open=`<span style="position:relative;display:inline-flex">${ob}${menu?openMenu(menu==='ff'):''}</span>`;
 const nw=compact?`<button class="btn icon primary" aria-label="${TP['hub-new'][0]}"${tip('hub-new','bottom')}>${ic('plus')}</button>`:`<button class="btn primary"${tip('hub-new','bottom')}>${ic('plus')}Новая фотокнига</button>`;
 return `<header class="topbar"><div class="title"><b>${narrow?'Фотокниги':'Конструктор фотокниг'}</b></div><span class="sp"></span>${nw}${open}${btn('settings','hub-settings','','bottom')}</header>`;
}
const noFound=()=>`<div class="empty-state">${ic('search')}<b>Ничего не найдено</b><span>Попробуйте другое слово или очистите поиск</span><button class="btn">Очистить поиск</button></div>`;
const homeScreen=(w,h,{theme='dark',narrow=false,compact=narrow,books=BOOKS,ask=-1,hover=-1,idb=true,banner='',menu=null,q='',sort='edit',sample=true,none=false}={})=>`<div class="app first${narrow?' narrow':''}" data-theme="${theme}" style="width:${w}px;height:${h}px">${hubTop({compact,menu,narrow})}${idb?'':homeNoDb()}${banner}<section class="home" aria-label="Все проекты"><div class="wrap"><div class="home-head"><h1>Все проекты</h1></div>${books.length||none?`<div class="hub-tools"><div class="field-s">${ic('search')}<input class="inp" value="${q}" placeholder="Поиск по названию" aria-label="${TP['hub-search'][0]}"${tip('hub-search')}></div><div class="seg" role="group" aria-label="Сортировка"><button aria-pressed="${sort==='edit'}">По правке</button><button aria-pressed="${sort==='name'}">По названию</button></div></div>`:''}${none?noFound():books.length?'':homeEmpty()}<ul class="bookgrid">${books.map((b,k)=>bookCard(b,{ask:k===ask,hover:k===hover})).join('')}${books.length&&sample?bookCard(SAMPLE):''}</ul></div></section></div>`;
board('V3','Все проекты (страница)','Логика §51.6 · заменяет «Главную» A8','Отдельная страница вместо окна «Недавние». Шапка: «Новая фотокнига», «Открыть проект» (одно меню, есть «Из Яндекс.Диска…»), «Настройки» (хранилища подключаются там). Карточка: миниатюра, название, число разворотов, дата, где проект живёт (папка, браузер, Яндекс.Диск) и состояние. Если шапка не помещается — только значки, пояснения по наведению. Из проекта сюда ведёт значок «Все проекты» слева в шапке.',[
 frame('Десктоп 1440×800: наведение на карточку',1440,800,homeScreen(1440,800,{hover:0})),
 frame('Светлая тема',1440,800,homeScreen(1440,800,{theme:'light'})),
 frame('Меню «Открыть проект» (Chrome, Edge)',1440,560,homeScreen(1440,560,{menu:'full'})),
 frame('Меню «Открыть проект» в Firefox и Safari: папки недоступны',1440,560,homeScreen(1440,560,{menu:'ff'})),
 frame('Шапка тесная (768): значки с подсказкой',768,700,homeScreen(768,700,{compact:true})),
 frame('Телефон 390×844',390,844,homeScreen(390,844,{narrow:true})),
 frame('Поиск: найдено два',1440,480,homeScreen(1440,480,{q:'зар',books:[BOOKS[0],BOOKS[5]],sample:false})),
 frame('Поиск: ничего не найдено',1440,420,homeScreen(1440,420,{q:'море',books:[],none:true,sample:false})),
 frame('Нет проектов (первый запуск)',1440,800,homeScreen(1440,800,{books:[]})),
 frame('Удалить из списка: подтверждение',1440,800,homeScreen(1440,800,{ask:1})),
 frame('Адрес localhost вместо 127.0.0.1',1440,800,homeScreen(1440,800,{banner:homeLocal()})),
 frame('Браузер не запоминает проекты, повреждённая запись',1440,800,homeScreen(1440,800,{books:[BOOKS[0],{t:'Запись из браузера',bad:true}],idb:false}))]);
/* A4 */
board('A4','Длинное: 40 разворотов, 60 фото, длинные имена','Логика §3, §5, §9 (W10)','Длинное имя обрезается с многоточием, полное — в подсказке. Лента разворотов прокручивается. Текст не помещается — предупреждение W10.',[
 frame('Длинное содержимое',1440,900,desktop({count:40,cur:17,marks:{3:'warn',9:'bad',17:'warn',22:'warn'},cap:9,topO:{title:'Осенний Зарайск 2026 — большая семейная книга про наш отпуск и все поездки',fmt:'30×20 · корешок 26 мм',checks:12,save:'Не сохранено в папку «Зарайск»',bad:true},
  railO:{summary:'41 из 60 использовано',items:photoItems({n:14,long:true,bad:[3]})},mainO:{n:40,cur:17},
  extra:txt(120,50,150,100,'Это очень длинный текст подписи, который не помещается в блок даже при самом мелком размере шрифта и поэтому будет обрезан при печати','Lora',6,'warn','overflow:hidden')+`<div class="tag w" style="${ps(120,38,120,10)}">Текст не помещается в блок</div>`}))]);
/* A5 */
board('A5','Проблемы на холсте','Логика §9 (P, W, I)','Каждая проблема видна на месте: мелкое фото, текст у края, текст на сгибе, пустая ячейка, белая щель. Справа список проверки с переходом к месту.',[
 frame('Все предупреждения на одном развороте',1440,900,desktop({layout:'four',items:[1,'e',3,4],guides:'all',q:{0:['low','92 dpi · размыто','q-blur'],2:['mid','175 dpi']},sel:undefined,
  extra:txt(10,10,70,14,'Подпись у самого края','Jost',7,'warn')+`<div class="tag w" style="${ps(10,26,150,10)}">Текст слишком близко к краю</div>`+
   txt(280,85,48,14,'ТЕКСТ НА СГИБЕ','Montserrat',6,'warn')+`<div class="tag w" style="${ps(268,70,100,10)}">Текст на сгибе</div>`+
   `<div class="tag w" style="${ps(400,88,60,10)}">Пустая ячейка</div><div class="g white" style="${ps(604,0,4,203)}"></div><div class="tag w" style="${ps(520,100,80,10)}">Белая щель у края</div>`,
  tab:'r',body:bodyChecks(),topO:{checks:6,home:'browser'}}))]);
/* A6 */
board('A6','Светлая тема','Логика §2 · токены light','Те же экраны в светлых токенах: листы остаются белыми, как в печати; направляющие и бейджи качества перекрашены под контраст.',[
 frame('Светлая тема, выделена ячейка',1440,900,desktop({theme:'light',sel:2,pillAt:[75,50],tab:'f',body:bodyFoto({}),q:{2:['mid','187 dpi']}}))]);
/* A7 */
const drawer=(title,body)=>`<div class="dscrim"></div><div class="drawer" role="dialog" aria-label="${title}"><span class="grab"></span><div class="dhead"><h2>${title}</h2>${btn('close','close')}</div><div class="pbody">${body}</div></div>`;
const nTip=t=>`<div class="banner info" style="margin:0 var(--s4) var(--s2)">${ic('info')}<span class="t">${t}</span></div>`;
const nFoto=({noSel=false,sort='По дате съёмки',ser=[],note='',n=9,used,home=false}={})=>nTip(noSel?'Сначала нажмите ячейку на развороте':'Нажмите фото: оно встанет в выбранную ячейку')+`<div class="chips"><button class="chip" aria-pressed="true">Все</button><button class="chip" aria-pressed="false">Не использованы 17</button><button class="chip" aria-pressed="false">${ic('sort').replace('class="ic"','class="ic" style="width:16px;height:16px;margin-right:4px"')}${sort}</button></div>${note?`<div class="hint" style="padding:0 var(--s4) var(--s2)">${note}</div>`:''}<div class="photos">${photoItems({n,ser,...(used?{used}:{})})}</div>${home?`<div class="row" style="padding:0 var(--s4) var(--s2);gap:var(--s2)"><button class="btn" style="flex:1">${ic('cycle')}Проверить папку</button><button class="btn" style="flex:1">${ic('trash')}Освободить место</button></div>`:''}<div style="padding:0 var(--s4) var(--s3)"><button class="btn" style="width:100%">${ic('folder')}Выбрать файлы</button></div>`;
const nRazv=({sel=true}={})=>`<div style="display:flex;flex-direction:column;gap:var(--s2);padding:0 var(--s4) var(--s3)">${sel?`<button class="btn">${ic('image')}Заменить фото</button><button class="btn">${ic('swap')}Поменять местами</button><button class="btn danger"${tip('clear')}>${ic('trash')}Очистить ячейку</button>`:'<span class="hint">Нажмите ячейку на развороте</span>'}<span class="hint">Раскладку и оформление удобнее менять на компьютере</span></div>`;
const nText=()=>`<div style="display:flex;flex-direction:column;gap:var(--s3);padding:0 var(--s4) var(--s3)"><div class="field"><label>Текст 1</label><input class="inp" value="Осенний Зарайск" maxlength="200"></div><div class="field"><label>Текст 2</label><input class="inp" value="Фото: Диана" maxlength="200"></div><span class="hint">Шрифт, размер, цвет и новые надписи — на компьютере</span></div>`;
const nKniga=()=>`<div style="display:flex;flex-direction:column;gap:var(--s3);padding:0 var(--s4) var(--s3)"><div class="field"><label>Название</label><input class="inp" value="Осенний Зарайск 2026"></div><div class="field"><label>Формат</label><div class="tipwrap"${tip('format-mobile')}><input class="inp" value="30×20" disabled></div></div><div class="field"><label>Прослойка · разворотов</label><input class="inp" value="Без · 16" disabled></div><span class="hint">Прослойку и число разворотов меняют корешок и обложку: это на компьютере</span><button class="btn"${tip('flip')}>${ic('flip')}Листать книгу</button></div>`;
const nBanner=`<div class="banner info top">${ic('info')}<span class="t">Удобнее править на компьютере. Здесь доступны просмотр, обмен фото и подписи</span><button class="btn">Понятно</button></div>`;
board('A7','Планшет 768 и телефон 390','Логика §2.1, §13','При ширине ≤1040 правка ограничена: просмотр, обмен фото, подписи. Четыре нижних вкладки («Фото», «Разворот», «Текст», «Книга») (четыре подписи помещаются и на 320) открывают шторку над ними, зоны нажатия 44 px. Шапка та же, что в приложении.',[
 frame('Планшет 768×1024',768,1024,app({w:768,h:1024,narrow:true,tabAt:-1,banner:nBanner,mainH:`<section class="main" style="padding:var(--s4)"><div style="width:100%;position:relative">${spread({layout:'three',items:[1,2,3],sel:undefined})}</div></section>`,filmH:film({count:16,cur:3,cap:5})})),
 frame('Телефон 390×844',390,844,app({w:390,h:844,narrow:true,tabAt:-1,banner:nBanner,mainH:`<section class="main" style="padding:var(--s3)"><div style="width:100%">${spread({layout:'three',items:[1,2,3]})}</div></section>`,filmH:film({count:16,cur:3,cap:2})})),
 ...[['Планшет: шторка «Фото», ячейка выбрана',768,1024,0,'Фото',nFoto(),{sel:2},5,'dark'],
  ['Телефон: шторка «Фото», ячейка не выбрана',390,844,0,'Фото',nFoto({noSel:true}),{},2,'dark'],
  ['Телефон: шторка «Фото», у проекта есть дом (папка или Яндекс.Диск)',390,844,0,'Фото',nFoto({home:true}),{sel:2},2,'dark'],
  ['Телефон: шторка «Разворот», ячейка выбрана',390,844,1,'Разворот',nRazv(),{sel:2},2,'dark'],
  ['Телефон: шторка «Разворот», ничего не выбрано',390,844,1,'Разворот',nRazv({sel:false}),{},2,'dark'],
  ['Телефон: шторка «Текст»',390,844,2,'Текст',nText(),{},2,'dark'],
  ['Телефон: шторка «Книга»',390,844,3,'Книга',nKniga(),{},2,'dark'],
  ['Телефон, светлая тема: шторка «Фото»',390,844,0,'Фото',nFoto(),{sel:2},2,'light'],
  ['Телефон 320: шторка «Разворот»',320,640,1,'Разворот',nRazv(),{sel:2},2,'dark']
 ].map(([ttl,w,h,tab,name,body,sp,cap,theme])=>frame(ttl,w,h,app({w,h,theme,narrow:true,tabAt:tab,mainH:`<section class="main" style="padding:var(--s${w>600?4:3})"><div style="width:100%">${spread({layout:'three',items:[1,2,3],...sp})}</div></section>`,filmH:film({count:16,cur:3,cap}),overlay:drawer(name,body)})))
]);/* B1 */
const bleg=`<div class="row" style="flex-wrap:wrap;gap:var(--s4);padding:var(--s3) 0;font-size:var(--fs-sm)"><span>▨ загиб 20,5 мм по бокам, 18,5 мм сверху и снизу</span><span>┄ безопасная зона 26,1 / 24,2 мм</span><span>┃ ▒ корешок</span><span>┆ задняя и передняя страницы</span><span>▧ штрихкод Фабрики (оценка)</span></div>`;
board('B1','Обложка: 5 шаблонов и зоны','Логика §7','Корешок 12 мм (16 разворотов): 666×240 мм, 7866×2835 px. Задняя сторона 20,5…327 мм, корешок 327…339, передняя 339…645,5 мм. Зона штрихкода — по оценке (вопрос J).',
 [['zar','«v7 Осенний Зарайск»'],['pano','Панорама'],['photo','Фото спереди, цвет сзади'],['typo','Типографская'],['ready','Готовый файл: одно фото на весь файл, без текстов']].map(([k,l])=>frame(l,1000,420,plain(1000,420,cover({S:12,tpl:k})+bleg))).concat([frame('Переключатель линий над обложкой: показаны и скрыты (подсказка называет загибы, корешок, безопасную зону)',1000,150,plain(1000,150,`<div class="float" style="position:static;display:inline-flex" role="toolbar">${guideBtn(true,true)}${btn('eye','preview')}</div> <div class="float" style="position:static;display:inline-flex" role="toolbar">${guideBtn(false,true)}${btn('eye','preview')}</div>`)),frame('Обложка 30×30, корешок 14 мм: страницы и корешок разлинованы',1000,520,plain(1000,520,cover({S:14,tpl:'zar',fmt:'30x30'}))),frame('Обложка 21×30 (вертикальная), корешок 12 мм',700,520,plain(700,520,cover({S:12,tpl:'zar',fmt:'21x30'})))]));
/* B2 */
board('B2','Обложка при корешках 8, 12 и 34 мм','Логика §3, §7.3','8 мм — текст на корешке не помещается (меньше 10 мм). 34 мм — максимальный корешок таблицы, 40 разворотов с прослойкой не поместились бы, поэтому 30 с прослойкой 1 мм.',
 [[8,'Корешок 8 мм · 7819 px'],[12,'Корешок 12 мм · 7866 px'],[34,'Корешок 34 мм · 8126 px']].map(([s,l])=>frame(l,1000,360,plain(1000,360,cover({S:s,tpl:'zar'})))));
/* C1 */
const fmtPick=f=>`<div class="fmtpick" role="radiogroup" aria-label="Формат">${Object.entries(FM).map(([id,F])=>`<button role="radio" aria-checked="${id===f}" tabindex="${id===f?0:-1}"><i style="width:${F.trim[0]*.16}px;height:${F.trim[1]*.16}px"></i>${F.l}</button>`).join('')}</div>`;
const newHint=(f,sp)=>{const F=FM[f],w=F.base+sp,px=m=>Math.round(m*300/25.4);return `Корешок ${sp} мм · обложка ${w}×${F.ch} мм (${px(w)}×${F.cp} px)<br>Разворот ${F.sw}×${F.sh} мм (${px(F.sw)}×${px(F.sh)} px)`};
const newBody=(n,layer,err,f='30x20',sp=12)=>`<div class="field"><label>Название</label><input class="inp" value="Новая фотокнига"></div>
 <div class="field"><label>Формат</label>${fmtPick(f)}</div>
 <div class="field">${lblh('Прослойка','layer','label')}<div class="seg" style="align-self:flex-start"><button aria-pressed="${layer==='none'}">Без</button><button aria-pressed="${layer==='1'}">1 мм</button>${f==='30x30'?`<button aria-pressed="false" aria-disabled="true"${tip('layer-na','top')}>2 мм</button>`:`<button aria-pressed="${layer==='2'}">2 мм</button>`}</div></div>
 <div class="field">${lblh('Число разворотов','spreads','label')}<input class="inp${err?' err':''}" value="${n}" inputmode="numeric" maxlength="3" aria-label="Число разворотов"${err?' aria-invalid="true"':''}>${err?`<span class="hint err">${err}</span>`:`<span class="hint">${newHint(f,sp)}</span>`}</div>`;
board('C1','Новая книга','Логика §3.1, §4','Формат выбирается плитками (силуэт страницы в масштабе). Корешок, обложка и разворот считаются сразу и показываются под полем. Недопустимое число — поле подсвечено, «Создать» неактивна. У 30×30 прослойки 2 мм нет и минимум 10 разворотов.',[
 frame('Допустимое значение',1440,720,blank(dlg('Новая книга',newBody(16,'none'),`<button class="btn">Отмена</button><button class="btn primary">Создать</button>`),1440,720)),
 frame('Число вне диапазона (прослойка 2 мм)',1440,720,blank(dlg('Новая книга',newBody(16,'2','Для прослойки 2 мм можно от 2 до 10 разворотов'),`<button class="btn">Отмена</button><button class="btn primary disabled" aria-disabled="true"${tip('create-off','top')}>Создать</button>`),1440,720)),
 frame('Формат 30×30: прослойки 2 мм нет',1440,720,blank(dlg('Новая книга',newBody(16,'none',null,'30x30'),`<button class="btn">Отмена</button><button class="btn primary">Создать</button>`),1440,720)),
 frame('30×30: число меньше 10',1440,720,blank(dlg('Новая книга',newBody(8,'none','Без прослойки можно от 10 до 40 разворотов','30x30'),`<button class="btn">Отмена</button><button class="btn primary disabled" aria-disabled="true"${tip('create-off','top')}>Создать</button>`),1440,720)),
 frame('Формат 21×30: вертикальная страница',1440,720,blank(dlg('Новая книга',newBody(16,'none',null,'21x30'),`<button class="btn">Отмена</button><button class="btn primary">Создать</button>`),1440,720))]);
/* C2 */
board('C2','Смена корешка','Логика §4 (изменение числа разворотов)','Если корешок отличается — диалог с цифрами; одна отмена откатывает и число разворотов, и обложку.',[
 frame('Диалог',1440,720,blank(dlg('Изменить число разворотов?','<p style="margin:0">Корешок станет <b>16 мм</b> (был 12). Обложка станет шире на <b>47 px</b>; зоны и корешок пересчитаются.</p><dl class="kv"><dt>Разворотов</dt><dd>16 → 21</dd><dt>Корешок</dt><dd>12 → 16 мм</dd><dt>Обложка</dt><dd>7866 → 7913 px</dd></dl>',`<button class="btn">Отмена</button><button class="btn primary">Изменить</button>`),1440,720)),
 frame('Смена прослойки: число вне диапазона',1440,720,blank(dlg('Прослойка 2 мм','<p style="margin:0">Для прослойки 2 мм можно не больше 10 разворотов, а в книге 16. Лишние развороты не удаляются сами.</p>',`<button class="btn">Отмена</button><button class="btn primary">Привести к допустимому (10)</button>`),1440,720))]);
/* C3 */
board('C3','Фото не найдены','Логика §5.3','После открытия файла или перезапуска: ячейки с серым фоном, баннер, сопоставление по ключу. Одинаковые имена — окно «Какое из них?».',[
 frame('Баннер и ячейки',1440,900,desktop({items:[1,'m','m'],layout:'three',railO:{items:photoItems({n:12,miss:[1,2,5,6,9]})},
  banner:`<div class="banner warn top">${ic('warn')}<span class="t"><b>Не найдено 12 фото</b></span><button class="btn">Указать папку</button></div>`,marks:{3:'bad'}})),
 frame('Окно «Какое из них?»',1440,720,blank(dlg('Какое из них?','<p style="margin:0">Файл IMG_4026.jpg есть в двух подпапках. Выберите нужный — выбор запомнится для этой книги.</p><div class="cards">'+[['Зарайск/Сентябрь','4026 · 6000×4000',1],['Зарайск/Копия','4026 · 3000×2000',6]].map(([a,b,i])=>`<button class="card" style="padding:var(--s3)"><span class="pv" style="background-image:var(--ph-${i});aspect-ratio:3/2"></span><span class="t">${a}</span><small class="hint">${b}</small></button>`).join('')+'</div>',`<button class="btn">Пропустить</button>`),1440,720))]);
/* C4 */
board('C4','Восстановление: выбор версии','Логика §11','Автосохранение новее файла: по умолчанию «Новую из браузера». Если правки разошлись, вторая версия сохраняется как «Копия до восстановления». Список книг и пример — на Главной (доска A8).',[
 frame('Выбор версии',1440,720,blank(dlg('Какую версию открыть?','<p style="margin:0">В браузере есть более новая версия книги (сегодня в 14:20). Открыть её или файл?</p><div class="cards"><div class="card" aria-pressed="true" style="padding:var(--s3)"><span class="t">Новая из браузера</span><small class="hint">сегодня в 14:20 · 16 разворотов</small></div><div class="card" style="padding:var(--s3)"><span class="t">Файл</span><small class="hint">вчера в 21:05 · 15 разворотов</small></div></div><p class="hint" style="margin:0">Другая версия сохранится как «Копия до восстановления» в списке книг на Главной.</p>',`<button class="btn">Файл</button><button class="btn primary">Новую из браузера</button>`),1440,720))]);
/* C5 */
const bnr=(k,t,b='')=>`<div class="banner ${k}">${ic(k==='ok'?'check':k==='info'?'info':'warn')}<span class="t">${t}</span>${b}</div>`;
const steps=(cur)=>`<ol class="steps">${['Что','Проблемы','Куда','Запись'].map((s,i)=>`<li class="${i<cur?'done':i===cur?'cur':''}"><i></i>${i+1}. ${s}</li>`).join('')}</ol>`;
const nameBox=(v,hint,bad)=>`<div class="field"><label>Имя проекта</label><input class="inp" value="${v}" maxlength="60" aria-label="Имя проекта"${bad?' aria-invalid="true"':''}><small class="hint">${hint}</small></div>`;
const NAME_HINT='Из названия папки с фото. Можно писать как угодно: в именах файлов пробелы и запрещённые знаки заменятся на «_»';
const waySeg=(w)=>{const way=w===true?'zip':w===false?'folder':w;return `<div class="seg" role="group" aria-label="Как сохранить"><button aria-pressed="${way==='folder'}">Папкой</button><button aria-pressed="${way==='zip'}">Одним ZIP-архивом</button><button aria-pressed="${way==='cloud'}">В Яндекс.Диск</button></div>`};
const unconfirmed='<p class="hint" style="margin:0">Имена файлов пока не подтверждены Фабрикой</p>';
board('C5','Сохранение для печати (шаги пресета)','Логика §9, §10, §10.1 · внутри окна «Сохранить…» (V2)','Теперь это пресет «Для печати» окна «Сохранить…»; шаги и исходы те же, «Куда» и «Имя» разделены, добавлено «Яндекс.Диск». Четыре шага: что, проблемы, куда, ход. На шаге «Куда» задаётся имя проекта (по умолчанию — название папки с фото) и способ: папкой или одним ZIP. При блоках «Сохранить» неактивна; при предупреждениях нужен флажок «Я просмотрел список».',[
 frame('Шаг 1. Что',1440,720,blank(dlg('Сохранить: для печати',steps(0)+`<div class="field"><div class="seg" role="group" aria-label="Что сохранять"><button aria-pressed="false">Все развороты (16)</button><button aria-pressed="true">Выбранные</button></div><div class="row" style="flex-wrap:wrap;gap:var(--s1)">${Array.from({length:16},(_,k)=>`<button class="chip" aria-pressed="${[0,2,5].includes(k)}">${k+1}</button>`).join('')}</div><label class="check"><input type="checkbox" checked> Обложка (отдельным файлом)</label></div><p class="hint" style="margin:0">JPG, sRGB, 300 dpi, разворот 7181×2398 px, обложка 7866×2835 px</p>`,`<button class="btn">Отмена</button><button class="btn primary">Далее</button>`,{wide:true}),1440,720)),
 frame('Шаг 2. Проблемы (есть ошибка)',1440,720,blank(dlg('Сохранить: для печати',steps(1)+bodyChecks(),`<button class="btn">Назад</button><button class="btn primary disabled" aria-disabled="true"${tip('next-error','top')}>Далее</button>`,{wide:true}),1440,720)),
 frame('Шаг 2. Только предупреждения',1440,720,blank(dlg('Сохранить: для печати',steps(1)+'<ul class="list">'+[['w','Пустая ячейка: разворот 5, ячейка 3'],['w','Фото мелкое для такого размера (110 dpi): разворот 7']].map(([c,t])=>`<li>${lvb(c)}<span class="tx">${t}</span></li>`).join('')+'</ul><div class="check"><input type="checkbox"> Я просмотрел список</div>',`<button class="btn">Назад</button><button class="btn primary disabled" aria-disabled="true"${tip('next-warn','top')}>Далее</button>`,{wide:true}),1440,720)),
 frame('Шаг 3. Куда: папкой',1440,720,blank(dlg('Сохранить: для печати',steps(2)+nameBox('Осенний Зарайск',NAME_HINT)+waySeg(false)+`<div class="banner ok">${ic('check')}<span class="t">Папка «Фотокниги»: файлы лягут в подпапку «Осенний_Зарайск»</span></div><p class="hint" style="margin:0">Будут сохранены: Осенний_Зарайск_обложка.jpg, Осенний_Зарайск_001.jpg… <b>(пробелы заменены на _)</b></p>`+unconfirmed,`<button class="btn">Назад</button><button class="btn">${ic('folder')}Другая папка</button><button class="btn primary">Сохранить 17 файлов</button>`,{wide:true}),1440,720)),
 frame('Шаг 3. Куда: ZIP',1440,720,blank(dlg('Сохранить: для печати',steps(2)+nameBox('Осенний Зарайск',NAME_HINT)+waySeg(true)+`<p class="hint" style="margin:0">Будет сохранён один архив: Осенний_Зарайск.zip (17 файлов внутри, без сжатия). Место выберете в следующем окне.</p>`+unconfirmed,`<button class="btn">Назад</button><button class="btn primary">Сохранить архив</button>`,{wide:true}),1440,720)),
 frame('Шаг 3. Куда: один файл',1440,720,blank(dlg('Сохранить: для печати',steps(2)+nameBox('Осенний Зарайск',NAME_HINT)+`<p class="hint" style="margin:0">Будет сохранён один файл: Осенний_Зарайск_обложка.jpg. Место выберете в следующем окне.</p>`+unconfirmed,`<button class="btn">Назад</button><button class="btn primary">Сохранить файл</button>`,{wide:true}),1440,720)),
 frame('Шаг 3. Куда: имя пустое',1440,720,blank(dlg('Сохранить: для печати',steps(2)+nameBox('','Имя пустое: файлы будут называться Фотокнига')+waySeg(false)+`<p class="hint" style="margin:0">Будут сохранены: Фотокнига_обложка.jpg, Фотокнига_001.jpg…</p>`,`<button class="btn">Назад</button><button class="btn primary">Сохранить 17 файлов</button>`,{wide:true}),1440,720)),
 frame('Шаг 3. Куда: имя длинное, с запрещёнными знаками',1440,720,blank(dlg('Сохранить: для печати',steps(2)+nameBox('Свадьба Анны и Игоря: Зарайск, сентябрь 2026 (первая версия, отобранные фото для печати)','Знаки \\ / : * ? " &lt; &gt; | и пробелы в именах файлов заменятся на _, длина — до 60 знаков')+waySeg(true)+`<p class="hint" style="margin:0">Будет сохранён один архив: Свадьба_Анны_и_Игоря_Зарайск,_сентябрь_2026_(первая_версия,.zip</p>`,`<button class="btn">Назад</button><button class="btn primary">Сохранить архив</button>`,{wide:true}),1440,720)),
 frame('Шаг 3. Файлы уже есть',1440,720,blank(dlg('Сохранить: для печати',steps(2)+nameBox('Осенний Зарайск',NAME_HINT)+waySeg(false)+`<div class="banner ok">${ic('check')}<span class="t">Папка «Фотокниги»: файлы лягут в подпапку «Осенний_Зарайск»</span></div><div class="banner warn">${ic('warn')}<span class="t">В подпапке уже есть 6 файлов с такими именами</span></div><div class="seg" role="group" aria-label="Что делать с ними"><button aria-pressed="true">Дописать недостающие</button><button aria-pressed="false">Заменить 6 файлов</button></div>`,`<button class="btn">Назад</button><button class="btn">${ic('folder')}Другая папка</button><button class="btn primary">Сохранить 11 файлов</button>`,{wide:true}),1440,720)),
 frame('Шаг 3. Куда: Яндекс.Диск',1440,720,blank(dlg('Сохранить: для печати',steps(2)+nameBox('Осенний Зарайск',NAME_HINT)+waySeg('cloud')+`<div class="banner ok">${ic('check')}<span class="t">Яндекс.Диск: файлы лягут в папку «Печать», подпапка «Осенний_Зарайск»</span></div><p class="hint" style="margin:0">Будут сохранены: Осенний_Зарайск_обложка.jpg, Осенний_Зарайск_01.jpg…</p>`+unconfirmed,`<button class="btn">Назад</button><button class="btn primary">Сохранить 17 файлов</button>`,{wide:true}),1440,720)),
 frame('Шаг 3. Куда: Яндекс.Диск не подключён',1440,720,blank(dlg('Сохранить: для печати',steps(2)+nameBox('Осенний Зарайск',NAME_HINT)+waySeg('cloud')+bnr('warn','Яндекс.Диск не подключён',`<button class="btn"${tip('storage-connect','top')}>Подключить в настройках</button>`)+unconfirmed,`<button class="btn">Назад</button><button class="btn primary disabled" aria-disabled="true">Сохранить</button>`,{wide:true}),1440,720)),
 frame('Яндекс.Диск: исходы записи печати',1000,520,plain(1000,520,`<div style="display:flex;flex-direction:column;gap:var(--s3);max-width:720px">${bnr('ok','Сохранено 17 файлов в папку Осенний_Зарайск')}${bnr('bad','Нет сети. Проверьте подключение. Сохранено 6 из 17','<button class="btn primary">Продолжить</button>')}${bnr('bad','Яндекс.Диск не принял запись: войдите в него снова. Сохранено 6 из 17','<button class="btn primary">Подключить в настройках</button>')}${bnr('bad','В хранилище не хватает места. Сохранено 6 из 17','<button class="btn primary">Продолжить</button>')}${bnr('bad','Яндекс.Диск не отвечает или отклонил запись 007.jpg. Сохранено 6 из 17','<button class="btn primary">Продолжить</button>')}</div>`)),
 frame('Шаг 4. Ход',1440,720,blank(dlg('Сохранение…',steps(3)+`<div class="bar"><i style="width:41%"></i></div><p style="margin:0">007.jpg · 7 из 17</p>`,`<button class="btn">Остановить</button>`,{wide:true,close:false}),1440,720)),
 frame('Остановлено',1440,720,blank(dlg('Сохранение остановлено',steps(3)+`<div class="banner warn">${ic('warn')}<span class="t">Остановлено: сохранено 6 из 17</span></div>`,`<button class="btn">Закрыть</button><button class="btn primary">Продолжить</button>`,{wide:true}),1440,720)),
 frame('Ошибка записи: нет места',1440,720,blank(dlg('Сохранение остановлено',steps(3)+`<div class="banner bad">${ic('warn')}<span class="t">Не удалось записать 007.jpg: нет места. Сохранено 6 из 17</span></div>`,`<button class="btn">Закрыть</button><button class="btn primary">Выбрать папку и продолжить</button>`,{wide:true}),1440,720)),
 frame('Остановлен ZIP',1440,720,blank(dlg('Сохранение остановлено',steps(3)+`<div class="banner warn">${ic('warn')}<span class="t">Остановлено. Архив не создан</span></div>`,`<button class="btn">Закрыть</button><button class="btn primary">Начать заново</button>`,{wide:true}),1440,720)),
 frame('Ошибка записи: ZIP, нет места',1440,720,blank(dlg('Сохранение остановлено',steps(3)+`<div class="banner bad">${ic('warn')}<span class="t">Не удалось записать архив: нет места. Архив не создан</span></div>`,`<button class="btn">Закрыть</button><button class="btn primary">Выбрать место и повторить</button>`,{wide:true}),1440,720)),
 frame('Успех: папка',1440,720,blank(dlg('Сохранено',steps(3)+`<div class="banner ok">${ic('check')}<span class="t">Сохранено 17 файлов в папку Осенний_Зарайск</span></div><p class="hint" style="margin:0">Проверено 17 из 17: размер, 300 dpi, sRGB, файлы открываются. Самый большой — 6,1 МБ</p>`,`<button class="btn">Закрыть</button>`,{wide:true}),1440,720)),
 frame('Успех: ZIP',1440,720,blank(dlg('Сохранено',steps(3)+`<div class="banner ok">${ic('check')}<span class="t">Сохранён архив Осенний_Зарайск.zip (17 файлов)</span></div><p class="hint" style="margin:0">Проверено 17 из 17: размер, 300 dpi, sRGB, файлы открываются. Самый большой — 6,1 МБ</p>`,`<button class="btn">Закрыть</button>`,{wide:true}),1440,720)),
 frame('Успех, но есть замечание по файлу',1440,720,blank(dlg('Сохранено',steps(3)+`<div class="banner warn">${ic('warn')}<span class="t">Сохранено 17 файлов в папку Осенний_Зарайск. Замечание по 1: 007.jpg не открылся</span></div><p class="hint" style="margin:0">Проверено 16 из 17. Самый большой — 6,1 МБ. Файл записан, но лучше сохранить этот разворот заново</p>`,`<button class="btn">Закрыть</button><button class="btn primary">Повторить только этот</button>`,{wide:true}),1440,720)),
 frame('Успех: проверка не смогла выполниться',1440,720,blank(dlg('Сохранено',steps(3)+`<div class="banner warn">${ic('warn')}<span class="t">Сохранено 17 файлов в папку Осенний_Зарайск. Не удалось проверить 007.jpg: не хватило памяти</span></div><p class="hint" style="margin:0">Проверено 16 из 17. Самый большой — 6,1 МБ</p>`,`<button class="btn">Закрыть</button>`,{wide:true}),1440,720))]);
/* C6 */
board('C6','Ошибки','Логика §12, §13','Человеческие тексты: что случилось и что делать. Никогда не пустая страница.',[
 frame('Книга не открылась',1440,720,blank(dlg('Книга не открылась',`<div class="banner bad">${ic('warn')}<span class="t">Книга не открылась: Разворот 3 → ячейка 2 → кадр: число вне диапазона</span></div><span class="hint">zaraisk.fotokniga.json</span>`,`<button class="btn">Закрыть</button><button class="btn primary">Открыть другой файл</button>`),1440,720)),
 frame('Ошибка профиля, нет места, шрифт',1440,520,plain(1440,520,`<div style="max-width:720px;margin:0 auto;display:flex;flex-direction:column;gap:var(--s3)">
 <div class="banner bad">${ic('warn')}<span class="t">Для такого числа разворотов нет корешка в таблице Фабрики. Сохранение недоступно</span><button class="btn">Изменить число разворотов</button></div>
 <div class="banner warn">${ic('warn')}<span class="t">Браузеру не хватает места. Сохраните книгу в файл</span><button class="btn">Сохранить как…</button></div>
 <div class="banner bad">${ic('warn')}<span class="t">Шрифт Lora не загрузился</span><button class="btn">Выбрать другой</button></div>
 <div class="banner info">${ic('info')}<span class="t">Эта книга открыта в другой вкладке</span><button class="btn">Открыть как копию</button></div>
 <div class="banner warn">${ic('warn')}<span class="t">Прошлое сохранение прервалось на 007.jpg</span><button class="btn">Продолжить</button>${btn('close','close')}</div>
 <div class="banner warn">${ic('warn')}<span class="t">В этом режиме браузер не запоминает книгу. Сохраняйте в файл</span><button class="btn">Сохранить как…</button></div>
 <div class="banner info">${ic('info')}<span class="t">Этот файл создан в более новой версии. Править его здесь нельзя</span></div>
 <div class="banner info">${ic('info')}<span class="t">Нужен Chrome, Edge или Opera на компьютере</span><button class="btn">Скачать браузер</button></div></div>`))]);
/* D1 */
board('D1','Токены и компоненты','Дизайн-система · tokens.css, components.css','Все цвета, отступы и размеры берутся отсюда; новых значений в коде приложения нет.',[
 frame('Токены',1100,700,plain(1100,700,`<div style="display:grid;grid-template-columns:repeat(6,1fr);gap:8px">${['bg','surface','surface-2','canvas-bg','line','text','text-muted','accent','accent-soft','focus','ok','warn','bad','info','guide-safe','guide-fold','tip-bg','tip-text'].map(c=>`<div style="border:1px solid var(--line);border-radius:var(--r2);overflow:hidden"><div style="height:44px;background:var(--${c})"></div><div style="padding:6px;font-size:12px">--${c}</div></div>`).join('')}</div>
 <div style="margin-top:16px;display:flex;gap:12px;flex-wrap:wrap" class="app" data-theme="dark"><button class="btn primary">Основная</button><button class="btn">Обычная</button><button class="btn dark">Тёмная</button><button class="btn ghost">Прозрачная</button><button class="btn danger">Опасная</button><button class="btn pill">Пилюля</button><button class="btn icon" aria-label="Значок">${ic('plus')}</button><input class="inp" style="width:200px" value="Поле"><input class="inp err" style="width:200px" value="Ошибка"><span class="badge">3</span><span class="q good" style="padding:2px 8px;border-radius:9999px;font-weight:700">≥200 dpi хорошее</span><span class="q mid" style="padding:2px 8px;border-radius:9999px;font-weight:700">150–200 среднее</span><span class="q low" style="padding:2px 8px;border-radius:9999px;font-weight:700">&lt;150 мелкое</span></div>
 <div style="margin-top:16px;display:flex;gap:24px;align-items:end;flex-wrap:wrap">${['Cormorant Garamond','Jost','Montserrat','Playfair Display','Lora','Marck Script'].map(f=>`<div style="font-family:'${f}';font-size:28px">Осенний Зарайск<div style="font:12px var(--font-ui);color:var(--text-muted)">${f}</div></div>`).join('')}</div>`))]);

/* E1 */
const bare=h=>h.replace(/ data-tip(-pos)?="[^"]*"| data-key="[^"]*"/g,'');   /* образец без живой подсказки */
const tdemo=(label,ctl,k,{pos='bottom',theme}={})=>{
 const t=Array.isArray(k)?k:TP[k];
 return `<div class="tdemo ${pos}"${theme?` data-theme="${theme}"`:''}><small>${label}</small><div class="tctl">${ctl}</div><div class="tip static" role="presentation">${t[0]}${t[1]?`<kbd>${t[1]}</kbd>`:''}</div></div>`;
};
const qchip=c=>`<span class="q ${c}" style="padding:2px 8px;border-radius:9999px;font-weight:700">${{mid:'187 dpi',low:'142 dpi'}[c]}</span>`;
const demos=[
 ['Значок в верхней полосе: снизу',bare(btn('undo','undo')),'undo'],
 ['Значок над ячейкой: сверху',bare(btn('crop','crop','pill')),'crop',{pos:'top'}],
 ['Сочетание клавиш — отдельной плашкой',bare(btn('copy','dup')),'dup'],
 ['«?» рядом с названием поля',bare(lblh('Внешние поля, мм','margin')),'margin'],
 ['Неактивная кнопка: почему',`<button class="btn primary disabled" aria-disabled="true">Создать</button>`,'create-off',{pos:'top'}],
 ['Значок качества',qchip('mid'),'q-mid'],
 ['Метка проверки',bare(lvb('w')),'lv-warn'],
 ['Отметка на фото',`<span class="ph used" style="width:110px"><span class="img" style="background-image:var(--ph-2)"><span class="mark">${ic('check')}2</span></span></span>`,'ph-used'],
 ['Длинное имя: только если обрезано',`<span class="ph"><span class="nm" style="width:150px;display:block">Зарайск_кремль_осенний_вечер_Диана_оригинал_IMG_4021_финал.jpg</span></span>`,['Зарайск_кремль_осенний_вечер_Диана_оригинал_IMG_4021_финал.jpg',''],{pos:'top'}],
 ['Состояние сохранения',`<span class="savestate">Не сохранено в файл</span>`,'save-state-file'],
 ['Неактивная корзина: минимум разворотов',`<button class="btn icon ghost danger disabled" aria-disabled="true" aria-label="${TP['del-min'][0]}">${ic('trash')}</button>`,'del-min'],
 ['Вкладка с двойным смыслом «Фото»',`<span class="tabs" style="border:0;padding:0"><span class="tab" style="flex:none;padding:var(--s2) var(--s4);color:var(--accent);border-bottom-color:var(--accent)">${ic('image')}Фото</span></span>`,'tab-photo'],
 ['Сортировка фото',`<span class="chip">${ic('sort').replace('class="ic"','class="ic" style="width:16px;height:16px;margin-right:4px"')}По дате съёмки</span>`,'chip-sort'],
 ['Формат и корешок',`<span class="fmt">30×20 · корешок 12 мм</span>`,'spine'],
 ['Светлая тема',bare(btn('undo','undo')),'undo',{theme:'light'}],
 ['Светлая тема: качество',qchip('low'),'q-low',{theme:'light'}]
];

/* D2: что изменилось в виде C1 */
const sizeRows=[
 ['Палитра','светлая по умолчанию, акцент #3E63DD, серые нейтрали','тёмная по умолчанию (#0C0D0F / #17181B), акцент бирюзовый #2EE6C5; светлая пара: акцент #07796A'],
 ['Шрифт интерфейса','Jost, заголовки Cormorant Garamond','Montserrat везде в интерфейсе; Cormorant остаётся только как шрифт текста в книге'],
 ['Размеры текста','12 / 13 / 15 / 18 / 26 px','12 / 13 / 13 / 15 / 22 px (не мельче 12)'],
 ['Шаг отступов','4, 8, 12, 16, 24, 32, 48','4, 8, 12, 16, 20, 32, 48'],
 ['Верхняя полоса','56 px','44 px, скруглена, на тоне панелей'],
 ['Левая колонка','232 px, только фото','296 px, пять вкладок-значков: Фото, Макеты, Текст, Фон, Книга'],
 ['Правая колонка','328 px, четыре вкладки с подписями','256 px, свойства выбранного объекта, без вкладок'],
 ['Скругления','8 / 12 / 16 px, пилюли 9999 для чипов и плашек','4 / 6 / 8 / 12 px; чипы, переключатели и плашки — 6 и 8; пилюля только у счётчиков и круглых кнопок'],
 ['Зазоры между панелями','нет (панели в край, разделены линиями)','4 px, панели — отдельные карточки с контуром'],
 ['Плавающие элементы','пилюля сверху (назад, «Разворот 3 из 16», полоса прогресса, вперёд, копия, просмотр, удалить)','стрелки по бокам, «Разворот 3 · из 16 · страницы 5–6» слева, справа копия, просмотр, удалить'],
 ['Кнопки','рамка 1 px, фон поверхности','без рамки, фон на ступень светлее панели; главная — бирюзовая заливка'],
 ['Зоны нажатия','32 px мышь, 44 px при ширине ≤1040 и на сенсорных','без изменений; чипы и вкладки вернули до 32 px'],
 ['Листалка','кнопка в шапке со значком раскрытой книги','тот же значок без подписи (решение 13.11.2026), подсказка «Листать книгу…»'],
 ['Вкладки на телефоне','«Фото, Разворот, Текст, Книга»','те же четыре (решение 13.11.2026): «Макеты» и «Фон» на телефоне не показываются'],
 ['Раздел «Ячейка»','правая панель «Разворот»','справа, в свойствах выбранной ячейки (решение 13.11.2026): действует на неё одну; «Макеты» слева — на разворот'],
 ['Фото в левой колонке','2 столбца, пропорция 3:2, подпись имени','3 столбца, пропорция 3:4, подпись имени']
];
board('D2','Вид C1: что изменилось','Дизайн-система · tokens.css, components.css','Сводка отличий нового вида от прежнего. Логика и тексты на экранах не менялись там, где это не сказано в таблице «Убрал / добавил» (отдельный документ).',[
 frame('Размеры, цвет, форма',1100,720,`<div class="wordtable" data-theme="dark"><table><thead><tr><th>Что</th><th>Было</th><th>Стало</th></tr></thead><tbody>${sizeRows.map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</tbody></table></div>`)]);
const words=[
 ['Плашка над ячейкой','✓ Готово','✓ (подсказка «Снять выделение · Esc»)'],
 ['Режим «Кадр»','✓ Готово','✓ (подсказка «Готово · Esc»)'],
 ['Верхняя полоса','Проверка 3','⚠ 3 (подсказка «Проверка перед печатью…»)'],
 ['Верхняя полоса','Сохранить проект','Сохранить'],
 ['Верхняя полоса','Сохранить для печати','Для печати'],
 ['Колонка фото','кнопка «Папка»','значок папки'],
 ['Колонка фото','«58 фото · 41 использовано»','«41 из 58 использовано»'],
 ['Колонка фото','«· не использовано» под каждым фото','подписи нет: нет отметки ✓ — значит не использовано'],
 ['Правая панель','заголовок «Настройки» над вкладками','убран: справа свойства выбранного, заголовок — его название («Фото», «Разворот»)'],
 ['Левая панель','подписи под вкладками «Фото», «Макеты», «Текст»…','только значки; имя — в подсказке и в заголовке панели (13.11.2026)'],
 ['Шапка','надпись «Фотокнига» слева сверху','убрана (13.11.2026)'],
 ['Шапка','кнопка «Мои книги» с подписью','значок папки; подпись — в подсказке'],
 ['Плавающая плашка','«Alt ← → переставить разворот»','«Alt ← →»; пояснение — в подсказке «Перетащите, чтобы поменять местами. С клавиатуры: Alt и стрелки»'],
 ['Правая панель','«Этот разворот · 3»','«Этот разворот» (номер виден над разворотом)'],
 ['Правая панель','абзац про поля под ступеньками','«?» у «Внешние поля»'],
 ['Книга','«Другие форматы — позже» под полем','подсказка на поле'],
 ['Проверка','метки «Блок / Пред. / Совет»','«Ошибка / Внимание / Совет»'],
 ['Проверка','«Нажмите, чтобы перейти» под каждой строкой','убрано: у строки стрелка'],
 ['Проверка','абзац-пояснение под списком','подсказки на метках'],
 ['Пустая ячейка','«Перетащите фото сюда или нажмите»','«Перетащите фото или нажмите»'],
 ['Пустой разворот','«Выберите раскладку, чтобы начать»','«Выберите раскладку»'],
 ['Фото не найдены','«Не найдено 12 фото. Укажите папку, где они лежат.» и «Указать папку с фото»','«Не найдено 12 фото» и «Указать папку»'],
 ['Сохранение','шаг «Ход»','шаг «Запись»'],
 ['Сохранение','«Записан 007.jpg · сохранено 6 из 17»','«007.jpg · 6 из 17»'],
 ['Сохранение','«Выбрать другую папку и продолжить»','«Выбрать папку и продолжить»'],
 ['Конец сохранения','заголовок «Готово» и «Сохранено 17 файлов…»','заголовок «Сохранено» и «17 файлов в папке…»'],
 ['Фото справа','«Качество печати: 187 dpi»','«Качество: 187 dpi» и «?»']
];
const catalog=()=>{const g={};Object.entries(TP).forEach(([k,[t,key,where,grp]])=>{(g[grp]=g[grp]||[]).push([t,key,where])});
 return Object.entries(g).map(([grp,rows])=>`<h3>${grp}</h3><table>${rows.map(([t,key,where])=>`<tr><td>${where}</td><td>${t}${key?` <kbd>${key}</kbd>`:''}</td></tr>`).join('')}</table>`).join('');};
board('E1','Подсказки и тексты кнопок','Логика §17','Подсказка появляется через 0,5 с при наведении мыши и сразу при фокусе с клавиатуры; на сенсорном — долгое нажатие, «?» открывается касанием. Однозначные значки подписи не имеют. Живые подсказки работают на всех досках: наведите на значок.',[
 frame('Образцы подсказок',1100,860,`<div data-theme="dark" class="tdemos">${demos.map(d=>tdemo(...d)).join('')}</div>`),
 frame('Что убрано из текстов',1100,920,`<div class="wordtable"><table><thead><tr><th>Где</th><th>Было</th><th>Стало</th></tr></thead><tbody>${words.map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</tbody></table></div>`),
 frame('Каталог подсказок (тот же, что в логике §17.3)',1100,2500,`<div class="catalog">${catalog()}</div>`)]);

/* F1 */
const bn=(kind,text,{undo=false}={})=>`<div class="banner ${kind} top" role="status" style="border-radius:var(--r2)">${ic(kind==='ok'?'check':kind==='warn'?'warn':'info')}<span class="t">${text}</span>${undo?'<button class="btn">Отменить</button>':''}${btn('close','close')}</div>`;
board('F1','Сообщения под верхней полосой','Логика §5.1, §6.3','Короткие сообщения о том, что произошло: чтение фото, итог импорта, возврат фото в ленту (с «Отменить»), отказ. Закрываются значком ×; новое сообщение заменяет прежнее.',[
 frame('Образцы',1100,520,plain(1100,520,`<div style="display:flex;flex-direction:column;gap:var(--s3)">${[
  ['Идёт чтение',bn('info','Читаю фото: 15 из 58')],
  ['Итог импорта',bn('ok','Добавлено 58, пропущено: 2 не фото')],
  ['Итог с HEIC',bn('ok','Добавлено 4, пропущено: 1 не фото. HEIC в этом браузере не открывается — сохраните как JPG (1 файл)')],
  ['Смена раскладки',bn('info','Раскладка изменена, 1 фото вернулось в ленту',{undo:true})],
  ['Удаление разворота',bn('info','2 фото вернулись в ленту',{undo:true})],
  ['Отказ',bn('warn','Сюда фото поставить нельзя')]
 ].map(([l,h])=>`<div><small class="hint">${l}</small>${h}</div>`).join('')}</div>`))]);

/* G1: состояния и движение. Образцы состояний — классы is-hover / is-active / is-focus из components.css (на странице те же правила работают по :hover, :active, :focus-visible) */
const ST=['Обычное','Наведение','Нажатие','Фокус','Выбрано','Недоступно'];
const stRow=(name,make)=>`<tr><td>${name}</td>${ST.map((_,i)=>`<td>${make(i)||'<span class="na">—</span>'}</td>`).join('')}</tr>`;
const stCls=['','is-hover','is-active','is-focus','',''];
const stateRows=[
 ['Кнопка',i=>`<button class="btn ${stCls[i]}"${i===5?' aria-disabled="true"':''}>Кнопка</button>`],
 ['Основная',i=>i===4?'':`<button class="btn primary ${stCls[i]}"${i===5?' aria-disabled="true"':''}>Сохранить</button>`],
 ['Значок',i=>i===4?'':`<button class="btn icon ghost ${stCls[i]}"${i===5?' aria-disabled="true"':''} aria-label="Отменить">${ic('undo')}</button>`],
 ['Опасная',i=>i===4?'':`<button class="btn icon ghost danger ${stCls[i]}"${i===5?' aria-disabled="true"':''} aria-label="Удалить">${ic('trash')}</button>`],
 ['Чип',i=>i===5?'':`<button class="chip ${stCls[i]}" aria-pressed="${i===4}">Все</button>`],
 ['Вкладка',i=>i===5?'':`<span class="tabs" style="padding:0;border:0;display:inline-flex"><button class="tab ${stCls[i]}" role="tab" aria-selected="${i===4}" style="min-width:96px">${ic('layout')}Разворот</button></span>`],
 ['Переключатель',i=>i===5?'':`<span class="seg"><button aria-pressed="${i===4}" class="">Линии</button><button aria-pressed="false" class="${stCls[i]}">Скрыть</button></span>`],
 ['Шаг',i=>i===4?'':`<span class="stepper"><button class="${stCls[i]}"${i===5?' aria-disabled="true"':''}>−</button><output>0</output><button>+</button></span>`],
 ['Карточка',i=>i===5?'':`<button class="card ${stCls[i]}" aria-pressed="${i===4}" style="width:112px"><span class="pv"><i style="left:0;top:0;width:50%;height:100%;background:var(--ph-1)"></i><i style="left:50%;top:0;width:50%;height:100%;background:var(--ph-3)"></i></span><span class="t">Две страницы</span></button>`],
 ['Плитка фото',i=>i===5?'':`<span class="ph ${i===1?'is-hover':''} ${i===4?'used':''}"><span class="img" style="background:var(--ph-5)">${i===4?`<span class="mark">${ic('check')}1</span>`:''}</span><span class="nm">IMG_1014.jpg</span></span>`],
 ['Миниатюра',i=>i===5?'':`<span class="thumb ${stCls[i]}" ${i===4?'aria-current="true"':''}><span class="box" style="background:var(--ph-7)"></span><span class="n">3</span></span>`],
 ['Ячейка',i=>i===5?'':`<div class="spread"><div class="cell empty ${i===1?'is-hover':''} ${i===4?'sel':''}" style="left:0;top:0;width:100%;height:100%"><span>${ic('plus')}Фото</span></div></div>`],
 ['Поле ввода',i=>i===4?'':`<input class="inp ${stCls[i]}" value="${i===5?'':'Осенний Зарайск'}" ${i===5?'disabled placeholder="Недоступно"':''} style="width:130px;${i===5?'opacity:.5':''}">`]
];
const statesBoard=theme=>`<div class="stt" data-theme="${theme}"><table><thead><tr><th>Элемент</th>${ST.map(s=>`<th>${s}</th>`).join('')}</tr></thead><tbody>${stateRows.map(r=>stRow(...r)).join('')}</tbody></table></div>`;
const motionRows=[
 ['Кнопки, чипы, вкладки','Наведение и нажатие','Цвет, рамка и тень меняются плавно; при нажатии элемент сжимается до 97%','120 мс'],
 ['Карточка раскладки','Наведение','Поднимается на 1 px, появляется тень','120 мс'],
 ['Плитка фото','Наведение / перетаскивание','Рамка и подъём на 1 px; исходная плитка при перетаскивании тускнеет до 35%','120 мс'],
 ['Ячейка разворота','Наведение / фото над ячейкой','Рамка 2 px акцентом; над ячейкой — заливка акцентом 18% и пунктир','120 мс'],
 ['Смена разворота','Переход к другому развороту','Холст проявляется с 20% до 100%; полоска положения ползёт к новому месту','200 / 320 мс'],
 ['Сообщение сверху','Появилось','Сдвиг вниз на 8 px с проявлением; смена текста того же сообщения без повтора','200 мс'],
 ['Метки (✓1, точка проверки, ярлык)','Появилась','Вырастает с 60% до 100%','200 мс'],
 ['Окно и шторка','Открыто','Затемнение проявляется; окно поднимается на 8 px; шторка выезжает снизу','200 / 320 мс'],
 ['Подсказка','Показана','Проявляется','80 мс'],
 ['Без движения','Закрытие, исчезновение, смена раскладки на холсте','Сразу: так быстрее ориентироваться и не мешает перетаскиванию',''],
 ['Системная настройка «уменьшить движение»','Включена','Все длительности равны 0: состояния меняются сразу, холст не проявляется, лента не крутится плавно','0 мс']
];
const moSample=kind=>({
 banner:`<div class="banner ok top" style="border-radius:var(--r2)">${ic('check')}<span class="t">Добавлено 58 фото</span></div>`,
 mark:`<span class="ph used" style="width:96px"><span class="img" style="background:var(--ph-5)"><span class="mark">${ic('check')}1</span></span></span>`,
 dialog:`<div class="scrim"><div class="dialog"><div class="dh"><h3>Окно</h3></div><div class="db">Окно поднимается на 8 px</div></div></div>`,
 bar:`<div class="bar" style="width:80%"><i style="width:10%"></i></div>`
}[kind]);
board('G1','Состояния и движение','Логика §18','Каждый интерактивный элемент имеет состояния: обычное, наведение, нажатие, фокус, выбрано, недоступно. Движение короткое, только у цвета, рамки, тени, прозрачности и масштаба; при системной настройке «уменьшить движение» его нет. Справа — живые образцы: нажмите «Показать».',[
 frame('Состояния, тёмная тема',1100,950,statesBoard('dark')),
 frame('Состояния, светлая тема',1100,950,statesBoard('light')),
 frame('Движение',1100,700,`<div class="mo" data-theme="dark"><table><thead><tr><th>Что</th><th>Когда</th><th>Как</th><th>Сколько</th></tr></thead><tbody>${motionRows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>
  <div class="live">${['banner','mark','dialog','bar'].map(k=>`<div><div class="stagebox" data-mo-stage="${k}">${moSample(k)}</div><button class="btn" data-mo="${k}" style="margin-top:var(--s2)">Показать: ${({banner:'сообщение',mark:'метку',dialog:'окно',bar:'полоску'})[k]}</button></div>`).join('')}</div></div>`)]);
document.addEventListener('click',e=>{
 const b=e.target.closest&&e.target.closest('[data-mo]');if(!b)return;
 const st=document.querySelector(`[data-mo-stage="${b.dataset.mo}"]`);if(!st)return;
 st.innerHTML=moSample(b.dataset.mo);
 if(b.dataset.mo==='bar'){const i=st.querySelector('i');requestAnimationFrame(()=>requestAnimationFrame(()=>{i.style.width='90%'}))}
});

/* H1: панель обложки, фон, подгонка и текст на сгибе (шаг 3) */
const tplArt={v7:'<i style="left:0;top:0;width:100%;height:100%;background:#EFE6D4"></i><i style="left:62%;top:0;width:38%;height:100%;background:var(--ph-1)"></i><i style="left:66%;top:62%;width:30%;height:22%;background:#5B2D14"></i>',panorama:'<i style="left:0;top:0;width:100%;height:100%;background:var(--ph-8)"></i>',front:'<i style="left:0;top:0;width:100%;height:100%;background:#2F3E2E"></i><i style="left:58%;top:12%;width:34%;height:56%;background:var(--ph-3)"></i>',type:'<i style="left:0;top:0;width:100%;height:100%;background:#F5F0E6"></i><i style="left:60%;top:30%;width:32%;height:16%;background:#2B2018"></i>',ready:'<i style="left:0;top:0;width:100%;height:100%;background:var(--ph-5)"></i>'};
const tplCards=(sel)=>`<div class="cards">${[['v7','Осенний Зарайск'],['panorama','Панорама'],['front','Фото спереди'],['type','Типографская'],['ready','Готовый файл']].map(([k,t])=>`<button class="card" aria-pressed="${k===sel}"><span class="pv" style="aspect-ratio:666/240">${tplArt[k]}</span><span class="t">${t}</span></button>`).join('')}</div>`;
const coverFileBtn=`<button class="btn"${tip('cover-file')}>${ic('image')}Загрузить готовую обложку</button>`;
const bodyCover=()=>acc('Шаблон','Осенний Зарайск',true,coverFileBtn+tplCards('v7'))+
 acc('Фон','#EFE6D4',true,`<div class="row sb"><span class="lbl">Цвет фона</span><input class="inp color" type="color" value="#efe6d4" style="width:60px;padding:2px" aria-label="Цвет фона"></div><div class="hint">Обложка печатается другим способом, цвет будет немного отличаться от цвета внутри книги</div><div class="row sb"><span class="lbl">Цвет плашки</span><input class="inp color" type="color" value="#5b2d14" style="width:60px;padding:2px" aria-label="Цвет плашки"></div>`);
const bodyTextFold=()=>bodyText()+`<label class="check"${tip('text-aware')}><input type="checkbox">Осознанно на сгибе</label>`;
const side=(h,cov)=>`<div class="app" data-theme="dark" style="width:${['f','p','c'].includes(cov.sel)?256:296}px;height:${h}px;display:block">${panel(cov.sel,cov.body,cov.cov)}</div>`;
board('H1','Панель: обложка, фон, подгонка, текст','Логика §6.4, §7, §8','Левая вкладка «Книга» показывает обложку, когда открыта обложка: шаблон (4 карточки), цвет фона с пометкой о печати, цвет плашки. «Фон» разворота с «Применить ко всем». «Подгонка» фото. Флажок «Осознанно на сгибе» у текста на сгибе.',[
 frame('Обложка',296,520,side(520,{sel:'r',body:bodyCover(),cov:true})),
 frame('Фото: подгонка',256,640,side(640,{sel:'f',body:bodyFoto({})})),
 frame('Текст на сгибе',296,720,side(720,{sel:'t',body:bodyTextFold()})),
 frame('Макеты: область, раскладка, сетка (режим «По страницам»: «Одна на разворот» в списке)',296,640,side(640,{sel:'r',body:bodyLayout({sel:'three'})})),
 frame('Макеты: после нажатия «Одна на разворот» (Логика §52)',296,700,`<div style="display:flex;flex-direction:column;gap:var(--s2);height:100%">${bn('info','Раскладка изменена, режим сетки: на весь разворот. 2 фото вернулись в ленту',{undo:true})}${side(640,{sel:'r',body:bodyLayout({sel:'full'}).replace('>По страницам<','>На весь разворот<')})}</div>`),
 frame('Фон страницы',296,640,side(640,{sel:'bg',body:bodyBg({})}))]);

/* H2: сетка любого вида, ячейки и текст на холсте (правки Павла 27.10.2026) */
const gpick=(r,c,key='grid')=>`<div class="gridpick" data-gridpick="${key}"><div class="gp-grid">${Array.from({length:30},(_,i)=>{const rr=Math.floor(i/6)+1,cc=i%6+1;return `<button class="gp${rr<=r&&cc<=c?' on':''}" tabindex="-1" aria-label="${rr} × ${cc}"></button>`}).join('')}</div><div class="gp-label">${r} × ${c}</div></div>`;
const bodyCell=()=>acc('Делить и объединить','выбрана',true,`<div class="row sb"><span class="lbl">Строк</span>${stepper('1','Строк')}</div><div class="row sb"><span class="lbl">Столбцов</span>${stepper('2','Столбцов')}</div><button class="btn primary">${ic('split-v')}Разделить на 1 × 2</button><div class="row"><button class="btn"${tip('merge-right')}>${ic('merge')}Вправо</button><button class="btn"${tip('merge-down')}>${ic('merge')}Вниз</button></div><button class="btn danger"${tip('remove-cell')}>${ic('trash')}Убрать ячейку</button>`);
const bodyGrid=()=>scope('this',3)+acc('Раскладка','Четыре поровну',false)+
 acc('Сетка','3 × 4 дорожек',true,`<div class="field"><span class="lbl">Режим</span><div class="seg" role="group" aria-label="Режим сетки" style="align-self:stretch"><button style="flex:1" aria-pressed="true"${tip('grid','top')}>По страницам</button><button style="flex:1" aria-pressed="false"${tip('grid','top')}>На весь разворот</button></div></div><div class="field"><span class="lblh"><span class="lbl">Где</span>${help('grid-scope')}</span><div class="seg" role="group" aria-label="Где менять сетку" style="align-self:stretch"><button style="flex:1" aria-pressed="true">Обе страницы</button><button style="flex:1" aria-pressed="false">Левая</button><button style="flex:1" aria-pressed="false">Правая</button></div></div>${gpick(3,4)}<div class="row sb"><span class="lbl">Строк</span>${stepper('3','Строк')}</div><div class="row sb"><span class="lbl">Столбцов</span>${stepper('4','Столбцов')}</div><button class="btn primary">${ic('grid')}Применить 3 × 4</button><span class="hint">«Обе страницы»: сетка на каждой странице отдельно, сгиб остаётся на месте</span>`,'grid');
const cellPill=(l,t)=>`<div class="pillbar" style="left:${l}%;top:${t}%;transform:translate(-50%,calc(-100% - 8px))" role="toolbar">${btn('crop','crop','pill','top')}${btn('rotate','rotate','pill','top')}${btn('swap','swap','pill','top')}${btn('text','caption','pill','top')}<span class="sepv"></span>${btn('split-v','split-v','pill','top')}${btn('split-h','split-h','pill','top')}${btn('grid','split-grid','pill','top')}<span class="sepv"></span>${btn('trash','clear','pill danger','top')}<button class="btn ok pill icon" aria-label="${TP.deselect[0]}"${tip('deselect','top')}>${ic('check')}</button></div>`;
const textTool=(l,t)=>`<div class="pillbar" style="left:${l}%;top:${t}%;transform:translate(-50%,calc(-100% - 8px))" role="toolbar"><select class="inp" aria-label="${TP['text-font'][0]}"${tip('text-font','top')}><option>Playfair Display</option></select><span class="sepv"></span>${btn('minus','text-smaller','pill','top')}<span class="tsize">36</span>${btn('plus','text-larger','pill','top')}<span class="sepv"></span>${btn('align-left','text-left','pill','top')}${btn('align-center','text-center','pill','top')}${btn('align-right','text-right','pill','top')}<span class="sepv"></span><input class="inp color" type="color" value="#202020" aria-label="${TP['text-color'][0]}"${tip('text-color','top')}>${btn('trash','text-del','pill danger','top')}<button class="btn ok pill icon" aria-label="${TP.deselect[0]}"${tip('deselect','top')}>${ic('check')}</button></div>`;
const handleDots=(x,y,w,h)=>[[0,0],[.5,0],[1,0],[1,.5],[1,1],[.5,1],[0,1],[0,.5]].map(([fx,fy])=>`<div class="thandle" style="left:${x+w*fx}%;top:${y+h*fy}%"></div>`).join('');
board('H2','Сетка любого вида, ячейки и текст на холсте','Логика §6.3, §8.2','Раздел «Ячейка» (делить, объединить, убрать) стоит справа в свойствах выбранной ячейки: он действует на неё одну; «Макеты» слева действуют на разворот или все развороты. Число строк и столбцов выбирается как в Word: квадратики и подпись «строк × столбцов», для любого числа — шаги. Область: каждая страница, левая или правая; выбранную ячейку можно делить дальше на любое число частей (любые подуровни). Границы ячеек тянутся мышью. Текстов на странице может быть несколько; их двигают, растягивают и правят прямо на холсте, плашка над текстом — шрифт, размер, выравнивание, цвет.',[
 frame('Левая вкладка «Макеты»: сетка',296,760,side(760,{sel:'r',body:bodyGrid()})),
 frame('Справа: ячейка выбрана',256,520,side(520,{sel:'c',body:bodyCell()})),
 frame('Ячейка выбрана: плашка с делением, границы',900,330,plain(900,330,`<div style="position:relative;width:100%;padding-top:20px">${spread({layout:'three',items:[1,2,3],sel:0,guides:'min',extra:cellPill(25,0)+'<div class="bh v" style="left:50%;top:0;height:100%"'+tip('border','top')+'><div style="position:absolute;left:5px;right:5px;top:0;bottom:0;background:var(--accent)"></div></div>'})}</div>`)),
 frame('Текст выбран: ручки и плашка',900,330,plain(900,330,`<div style="position:relative;width:100%;padding-top:20px">${spread({layout:'two',items:[1,2],guides:'min',extra:`<div class="txt sel" style="${ps(60,70,200,50)};font-family:'Playfair Display';font-size:${36/SW*100}cqw;color:#fff;justify-content:center">Осень в Зарайске</div><div class="txt" style="${ps(380,150,140,20)};font-family:'Jost';font-size:${14/SW*100}cqw;color:#fff;justify-content:center">Фото: Диана</div>${handleDots(60/SW*100,70/SH*100,200/SW*100,50/SH*100)}${textTool(25,34)}`})}</div>`))]);

/* ---------- I1: форматы ---------- */
const mmPx=m=>Math.round(m*300/25.4);
const fmtCol=id=>{const F=FM[id],k=.46;
 const sp=withFmt(id,()=>spread({layout:'two',items:[id==='21x30'?4:1,id==='20x20'?5:2],guides:'all',style:'box-shadow:var(--shadow-1)'}));
 return `<div style="width:${F.sw*k}px;display:flex;flex-direction:column;gap:var(--s3)">
  <b style="font-size:var(--fs-lg)">${F.l} см</b>${sp}
  <span class="hint">Разворот ${F.sw}×${F.sh} мм (${mmPx(F.sw)}×${mmPx(F.sh)} px)<br>Вылет ${F.bx} / ${F.by} мм · линия риска ${F.rx} / ${F.ry} мм</span>
  <span class="hint">Обложка при корешке 12 мм: ${F.base+12}×${F.ch} мм (${mmPx(F.base+12)}×${F.cp} px)<br>Загиб ${F.fx} / ${F.fy} мм${F.fx2?` (от корешка 20 мм: ${F.fx2} / ${F.fy2})`:''}</span>
  <span class="hint">Штрихкод ${F.bc[0]}…${F.bc[1]} мм слева, 18…35 мм от низа</span></div>`;};
const covFrame=(id,S=12,label)=>{const F=FM[id],W=F.base+S,h=Math.round(936*F.ch/W)+64;return frame(label||`Обложка ${F.l}, корешок ${S} мм`,1000,h,plain(1000,h,cover({fmt:id,S,tpl:'zar'})));};
const wsFrame=(id,theme)=>withFmt(id,()=>{const F=FM[id],w=Math.round(560*F.sw/F.sh);
 return frame(`Рабочий экран ${F.l}`,1440,900,desktop({theme,topO:{fmt:`${F.l} · корешок 12 мм`},tab:'k',body:bodyKniga({f:id}),layout:'three',items:[1,2,3],guides:'all',mainO:{w:`min(100%,${w}px)`}}));});
board('I1','Форматы Фабрики','Логика §3.1, §4, §7.1, §7.2а','Пять форматов: разворот, вылет, линии риска, обложка, штрихкод. Формат выбирается при создании книги (доска C1) и меняется позже в панели «Книга» (доска N1). Всё считается по профилю формата: сетка, поля, безопасная зона, обложка, корешок. На обложке шаблон растягивается по высоте, текст — нет.',[
 frame('Пять форматов в одном масштабе',1440,640,plain(1440,640,`<div style="display:flex;gap:var(--s4);align-items:flex-start;justify-content:center">${['30x20','30x30','25x25','21x30','20x20'].map(fmtCol).join('')}</div><div class="row" style="flex-wrap:wrap;gap:var(--s5);padding-top:var(--s5);font-size:var(--fs-sm);color:var(--text-muted)"><span>чёрный пунктир — линия реза (вылет снаружи)</span><span>зелёный пунктир — безопасная зона</span><span>синяя линия — сгиб посередине</span></div>`)),
 ...['30x20','30x30','25x25','21x30','20x20'].map(id=>covFrame(id)),
 covFrame('20x20',24,'Обложка 20×20, корешок 24 мм: загиб 18 / 17 мм'),
 wsFrame('30x30','dark'),
 wsFrame('21x30','dark'),
 wsFrame('25x25','light')]);

/* ---------- I2: листалка ---------- */
const vIdx=(id)=>FM[id];
const page=(items,w,h,side)=>`<div class="pg ${side}" style="width:${w}px;height:${h}px;display:grid;gap:2px;${items.length>1?`grid-template-rows:repeat(${items.length},1fr)`:''}">${items.map(n=>`<i style="background-image:var(--ph-${n})"></i>`).join('')}</div>`;
const fakeBook=(id,{mode='open',h=330,flip=0,L=[1],R=[2,3],next=[4]}={})=>{
 const F=FM[id],a=F.trim[0]/F.trim[1],w=Math.round(h*a);
 if(mode==='closed')return `<div class="f3d"><div class="book closed"><div class="cov" style="width:${Math.round(w*1.03)}px;height:${Math.round(h*1.02)}px"><i style="position:absolute;inset:0 0 0 46%;background:var(--ph-1)"></i><span style="position:absolute;left:50%;right:6%;bottom:14%;height:20%;background:#5B2D14;display:grid;place-items:center;color:#fff;font:600 ${Math.round(h*.06)}px 'Cormorant Garamond',serif">Осенний Зарайск</span></div></div></div>`;
 const leaf=flip?`<div class="leaf" style="width:${w}px;height:${h}px;transform:rotateY(${-flip}deg)">${page(next,w,h,'r')}</div>`:'';
 return `<div class="f3d"><div class="book open" style="padding:${Math.round(h*.02)}px">${page(L,w,h,'l')}${page(R,w,h,'r')}${leaf}</div></div>`;};
const vTop=t=>`<div class="vtop"><b>${t}</b>${btn('close','v-close')}</div>`;
const vVideo=m=>m==='shut'?`<div class="vvideo"><button class="vh" aria-expanded="false">${ic('download')}Видео MP4${ic('chev')}</button></div>`
 :`<div class="vvideo"><div class="vgrid"><div class="field"><label>Пауза между листаниями, с</label><input class="inp" value="1,5"></div><div class="field"><label>Длительность листания, с</label><input class="inp" value="1,4"></div><div class="field"><label>Размер видео</label><select class="inp"><option>1920×1080</option></select></div><div class="field"><label>Кадров в секунду</label><select class="inp"><option>30</option></select></div></div>
 ${m==='rec'?`<div class="vrec"><div class="bar"><i style="width:34%"></i></div><span class="hint">Рендерю кадр 518 из 1524</span><button class="btn">Отмена</button></div>`:`<div class="vrec"><button class="btn primary"${tip('v-video')}>${ic('download')}Сохранить видео</button><span class="hint">Длительность ≈ 50,8 с, вес примерно 21 МБ</span></div>`}</div>`;
const vBar=({lab='Разворот 3 из 16',pos=3,max=17,auto=false,video='shut',narrow=false,dis=false}={})=>{
 let ctl=`<div class="vrow">${btn('first','v-first')}${btn('back','v-prev')}<span class="vlab" role="status">${lab}</span><button class="btn primary icon" aria-label="${TP['v-next'][0]}"${tip('v-next')}>${ic('forward')}</button>${btn('last','v-last')}<button class="btn"${tip('v-auto')}>${ic(auto?'pause':'play')}${auto?'Остановить':'Листать само'}</button></div><input class="range" type="range" min="0" max="${max}" value="${pos}" aria-label="${TP['v-pos'][0]}"${tip('v-pos')}>`;
 if(dis)ctl=ctl.replace(/<button class="btn/g,'<button aria-disabled="true" class="btn').replace('<input class="range"','<input disabled class="range"');
 return `<div class="vbar">${ctl}${narrow?'':vVideo(video)}</div>`;};
const viewer=(w,hh,{theme='dark',narrow=false,title='Осенний Зарайск 2026 · 30×20',stage='',bar=''}={})=>`<div class="app${narrow?' narrow':''}" data-theme="${theme}" style="width:${w}px;height:${hh}px;display:block;position:relative"><div class="viewer">${vTop(title)}<div class="vstage">${stage}</div>${bar}</div></div>`;
const vMsg=(icon,h,text,btns)=>`<div class="vmsg">${ic(icon)}<h2>${h}</h2><span>${text}</span><div class="row" style="gap:var(--s3)">${btns}</div></div>`;
const vFrame=(label,id,o={},w=1440,hh=800)=>frame(label,w,hh,viewer(w,hh,{title:`Осенний Зарайск 2026 · ${FM[id].l}`,...o}));
board('I2','Листалка: объёмный просмотр и видео','Логика §19, §13','Сцена всегда тёмная, панель следует теме. Книга повторяет формат: альбомная 30×20, квадратная 30×30, вертикальная 21×30. Внизу кнопки, ползунок и строка «Видео» (только на компьютере). Объёмная сцена на доске показана приближённо: в приложении она рисуется WebGL. Страницы у сгиба загибаются вниз к центру, по краям видны торцы стопок страниц с линиями листов, у закрытой книги виден корешок (книга чуть довёрнута), тени мягкие.',[
 vFrame('Закрыта: лицевая сторона, 30×20 (тёмная панель)','30x20',{stage:fakeBook('30x20',{mode:'closed',h:360}),bar:vBar({lab:'Обложка',pos:0})}),
 vFrame('Раскрыта, лист в движении, 30×20 (светлая панель)','30x20',{theme:'light',stage:fakeBook('30x20',{flip:44,h:300}),bar:vBar({lab:'Разворот 3 из 16',pos:3,auto:true})}),
 vFrame('Квадратная 30×30','30x30',{stage:fakeBook('30x30',{h:360,R:[2,3]}),bar:vBar({})}),
 vFrame('Вертикальная 21×30 (светлая панель)','21x30',{theme:'light',stage:fakeBook('21x30',{h:430,R:[2,3]}),bar:vBar({})}),
 vFrame('Подготовка страниц','30x20',{stage:`<div class="vprep"><span>Готовлю страницы: 5 из 17</span><div class="bar"><i style="width:30%"></i></div><button class="btn">Закрыть</button></div>`,bar:vBar({lab:'Обложка',pos:0,dis:true})}),
 vFrame('Видео: параметры','30x20',{stage:fakeBook('30x20',{h:300}),bar:vBar({video:'open'})},1440,900),
 vFrame('Видео: запись идёт','30x20',{stage:fakeBook('30x20',{flip:28,h:290}),bar:vBar({video:'rec',dis:true})},1440,900),
 frame('Телефон 390×844: 30×20',390,844,viewer(390,844,{narrow:true,title:'Осенний Зарайск 2026 · 30×20',stage:fakeBook('30x20',{h:112,flip:0}),bar:vBar({narrow:true})})),
 frame('Телефон 390×844: 21×30, светлая',390,844,viewer(390,844,{narrow:true,theme:'light',title:'Осенний Зарайск 2026 · 21×30',stage:fakeBook('21x30',{h:210}),bar:vBar({narrow:true,lab:'Разворот 8 из 16',pos:8})})),
 frame('Фото не найдены и шрифт не загрузился',1100,620,viewer(1100,620,{stage:`<div class="banner warn top">${ic('warn')}<span class="t">Для 3 фото нет файлов: на их местах пусто. Укажите папку с фото, чтобы увидеть всё</span><button class="btn">Указать папку</button></div><div class="banner info top" style="top:var(--hit);margin-top:var(--s2)">${ic('info')}<span class="t">Шрифт «Marck Script» не загрузился: текст показан запасным шрифтом</span></div>${fakeBook('30x20',{h:260,R:[2,'e']})}`,bar:vBar({})})),
 frame('Нет WebGL 2',900,480,viewer(900,480,{stage:vMsg('warn','Листалка недоступна','Для листалки нужен браузер с WebGL 2: Chrome, Edge, Safari 15+ или Firefox','<button class="btn">Закрыть</button>'),bar:''})),
 frame('Не хватило памяти',900,480,viewer(900,480,{theme:'light',stage:vMsg('warn','Не хватило памяти','Не хватило памяти для листалки. Закройте другие вкладки и попробуйте ещё раз','<button class="btn primary">Повторить в меньшем размере</button><button class="btn">Закрыть</button>'),bar:''})),
 frame('Просмотр прервался',900,480,viewer(900,480,{stage:vMsg('warn','Просмотр прервался','Откройте листалку снова. Книга не затронута','<button class="btn primary">Открыть снова</button><button class="btn">Закрыть</button>'),bar:''}))]);

/* J1: зазоры — между фото и у сгиба, шаг 0,5 мм (12.11.2026) */
const gutTag=(txt)=>`<div class="tag i" style="left:50%;top:50%;transform:translate(-50%,-50%)">${txt}</div>`;
const spr=(o,txt)=>plain(1000,420,spread({layout:'four',items:[1,2,3,4],guides:'min',...o,extra:gutTag(txt)}));
const sideLight=(h,cov)=>side(h,cov).replace('data-theme="dark"','data-theme="light"');
board('J1','Зазоры: между фото и у сгиба','Логика §6.1, §13','Два отдельных зазора, оба с шагом 0,5 мм: «Зазор между фото» и «Зазор у сгиба» (расстояние между левой и правой страницей). Значение с запятой, на пределе 0 и 20 мм кнопка неактивна. Если фото идёт через сгиб, строка «Зазор у сгиба» неактивна с пометкой. Отказ при ячейке меньше 20 мм. На узком экране (≤1040) поля и зазоры не правятся, поэтому отдельных кадров для телефона нет.',[
 frame('Панель: зазор 1,5 и у сгиба 3',256,900,side(900,{sel:'p',body:bodySpread({gap:'1,5',gut:'3'})})),
 frame('Пределы: 0 и 20 мм',256,900,side(900,{sel:'p',body:bodySpread({gap:'0',gut:'20',gapLo:true,gutHi:true})})),
 frame('Фото через сгиб: строка неактивна',256,900,side(900,{sel:'p',body:bodySpread({gut:'1',gutOff:true})})),
 frame('Светлая тема',256,900,sideLight(900,{sel:'p',body:bodySpread({gap:'0,5',gut:'6'})})),
 frame('Разворот: у сгиба 0, между фото 1',1000,420,spr({gap:1,gutter:0},'У сгиба 0 мм, между фото 1 мм')),
 frame('Разворот: у сгиба 8, между фото 0,5',1000,420,spr({gap:.5,gutter:8},'У сгиба 8 мм, между фото 0,5 мм')),
 frame('Отказ: ячейка меньше 20 мм',1000,220,plain(1000,220,bn('warn','Ячейки получатся меньше 20 мм'))),
]);

/* J2: готовая обложка из файла (12.11.2026) */
const rdyBody=(state)=>{
 const need='Нужно 7866×2835 px (666×240 мм)'+help('cover-file-size');
 const parts={
  empty:`<div class="cell empty" style="aspect-ratio:666/240;position:relative"><span>${ic('plus')}Перетащите готовую обложку или нажмите</span></div><span class="hint">${need}</span>`,
  ok:`<div class="field"><b>obl_gotovaya.jpg</b><span class="hint">7866×2835 px</span></div><div class="banner ok">${ic('check')}<span class="t">Размер подходит</span>${help('cover-file-size')}</div>`,
  bad:`<div class="field"><b>obl_gotovaya.jpg</b><span class="hint">7000×3000 px · ${need}</span></div><div class="banner warn">${ic('warn')}<span class="t">Пропорции файла обложки не совпадают: нужно 7866×2835 px, а файл 7000×3000. Края обрежутся. Вместите целиком или подгоните в рамке</span></div><div class="row"><button class="btn">Вписать целиком</button><button class="btn">Подогнать вручную</button></div><button class="btn">Выбрать другой файл</button>`,
  fit:`<div class="field"><b>obl_gotovaya.jpg</b><span class="hint">7000×3000 px · ${need}</span></div><div class="banner ok">${ic('check')}<span class="t">Файл вписан целиком: по краям цвет фона</span></div><div class="row"><button class="btn">На всю</button><button class="btn">Подогнать вручную</button></div>`,
  missing:`<div class="field"><b>obl_gotovaya.jpg</b></div><div class="banner bad">${ic('warn')}<span class="t">Фото не найдено: обложка</span></div><button class="btn">Указать папку</button>`,
 }[state];
 return acc('Шаблон','Готовый файл',true,coverFileBtn+tplCards('ready'))+acc('Готовая обложка',{empty:'Файл не выбран',ok:'Размер подходит',bad:'Пропорции не те',fit:'Вписан целиком',missing:'Файл не найден'}[state],true,parts);
};
board('J2','Готовая обложка из файла','Логика §7.2, §7.5, §9 (W11), §13','Кнопка «Загрузить готовую обложку» и пятая карточка «Готовый файл». Файл ставится во весь файл обложки одним слотом, без текстов и плашек; панель показывает нужный размер, точное совпадение и ошибки. Если пропорции не совпали, файл выставляется внутри рамки: «Вписать целиком», «На всю» или ручной кадр. Направляющие загиба, корешка и штрихкода остаются поверх. Отмена одним шагом возвращает прежний шаблон.',[
 frame('Панель: файл не выбран',296,720,side(720,{sel:'r',body:rdyBody('empty'),cov:true})),
 frame('Панель: размер подходит',296,720,side(720,{sel:'r',body:rdyBody('ok'),cov:true})),
 frame('Панель: пропорции не совпали (W11)',296,780,side(780,{sel:'r',body:rdyBody('bad'),cov:true})),
 frame('Панель: вписан целиком',296,780,side(780,{sel:'r',body:rdyBody('fit'),cov:true})),
 frame('Панель: файл не найден',296,720,side(720,{sel:'r',body:rdyBody('missing'),cov:true})),
 frame('Панель: светлая тема',296,720,sideLight(720,{sel:'r',body:rdyBody('ok'),cov:true})),
 frame('Обложка 12 мм: файл на весь лист',1000,420,plain(1000,420,cover({S:12,tpl:'ready'})+bleg)),
 frame('Обложка: файл 7000×3000 вписан целиком',1000,420,plain(1000,420,cover({S:12,tpl:'ready',fitIn:true})+bleg)),
 frame('Обложка: файл не найден',1000,420,plain(1000,420,cover({S:12,tpl:'ready',missing:true}))),
]);

/* K1: пакет книги — «Поделиться», «Открыть пакет», ссылка #book= (12.11.2026) */
const shareBody=({miss=0,name='Осенний_Зарайск',done=''}={})=>(miss?`<div class="banner warn">${ic('warn')}<span class="t">Для ${miss} фото нет файлов. В пакет они не войдут: у получателя на их местах будет пусто</span></div>`:'')+`<p style="margin:0">В пакет войдут: <b>17 разворотов, ${35-miss} фото, ≈ 48 МБ</b></p><div class="field"><label>Имя папки</label><input class="inp" value="${name}" maxlength="60" aria-label="Имя папки"><small class="hint">Внутри выбранной папки появится «${name}_книга»: макет, фото и пакет.json. Папку можно заархивировать и передать</small></div>`;
const shareFoot=(miss)=>miss?`<button class="btn">Отмена</button><button class="btn">Указать папку</button><button class="btn primary">Записать без них</button>`:`<button class="btn">Отмена</button><button class="btn primary">${ic('folder')}Выбрать место и записать</button>`;
const pkgShot=(inner,theme='dark')=>plain(1000,200,inner,theme);
board('K1','Пакет книги: поделиться и открыть','Логика §20 · запись пакета теперь в окне «Сохранить…» (V2), пресеты «Поделиться» и «Копия проекта»','Пресет «Поделиться» окна «Сохранить…» записывает папку с макетом и оригиналами фото (манифест пишется последним, недописанная папка не открывается). Получатель нажимает «Открыть пакет», выбирает распакованную папку, и книга открывается новой, с фото на местах. Тот же формат открывает ссылка #book=имя. На узком экране «Поделиться» и «Открыть пакет» не показываются: нет записи и выбора папки, остаются «Открыть файл» и ссылка #book=.',[
 frame('Шапка: «Сохранить…» (пресет «Поделиться»)',1440,720,desktop({layout:'three',items:[1,2,3],banner:'',tab:'r'})),
 frame('Окно: всё найдено',1440,720,blank(dlg('Сохранить: поделиться',shareBody(),shareFoot(0)),1440,720)),
 frame('Окно: части фото нет',1440,720,blank(dlg('Сохранить: поделиться',shareBody({miss:3}),shareFoot(3)),1440,720)),
 frame('Окно: нет ни одного фото',1440,720,blank(dlg('Сохранить: поделиться',`<div class="banner bad">${ic('warn')}<span class="t">Нет ни одного фото. Укажите папку с фото</span></div>`,`<button class="btn">Закрыть</button><button class="btn primary">Указать папку</button>`),1440,720)),
 frame('Окно: браузер без записи в папку',1440,720,blank(dlg('Сохранить: поделиться',`<div class="banner info">${ic('info')}<span class="t">Поделиться работает в Chrome и Edge. Здесь можно сохранить книгу в файл, но без фото</span></div>`,`<button class="btn">Закрыть</button><button class="btn primary">${ic('save')}Сохранить в файл</button>`),1440,720)),
 frame('Ход записи',1440,720,blank(dlg('Записываю пакет…',`<div class="bar"><i style="width:34%"></i></div><p style="margin:0">Копирую фото 12 из 35</p>`,`<button class="btn">Остановить</button>`,{close:false}),1440,720)),
 frame('Готово',1440,720,blank(dlg('Пакет готов',`<div class="banner ok">${ic('check')}<span class="t">Готово: папка «Осенний_Зарайск_книга», 35 фото, 48,2 МБ. Заархивируйте её и передайте. Получатель открывает её кнопкой «Открыть пакет»</span></div>`,`<button class="btn primary">Закрыть</button>`),1440,720)),
 frame('Остановлено и ошибки записи',1000,420,plain(1000,420,`<div style="max-width:720px;margin:0 auto;display:flex;flex-direction:column;gap:var(--s3)">
 <div class="banner warn">${ic('warn')}<span class="t">Остановлено. Папка не создана</span></div>
 <div class="banner bad">${ic('warn')}<span class="t">Нет доступа к папке. Выберите другую или разрешите запись</span><button class="btn">Выбрать папку</button></div>
 <div class="banner bad">${ic('warn')}<span class="t">Не хватило места. Записано 12 из 35 фото. Папка удалена</span><button class="btn">Выбрать другое место</button></div>
 <div class="banner bad">${ic('warn')}<span class="t">Не удалось прочитать фото IMG_4026.jpg. Папка не создана</span></div>
 <div class="banner warn">${ic('warn')}<span class="t">Остановлено. В папке Осенний_Зарайск_книга остались недописанные файлы, её можно удалить</span></div></div>`)),
 frame('Все проекты: «Открыть проект» → «Пакет книги…»',1440,560,homeScreen(1440,560,{menu:'full'})),
 frame('Чтение пакета',1000,200,pkgShot(`<div class="banner info top" style="border-radius:var(--r2)">${ic('info')}<span class="t">Читаю пакет: 12 из 35</span>${btn('close','close')}</div>`)),
 frame('Открыт: всё на месте',1000,200,pkgShot(bn('ok','Готовая книга открыта: Осенний Зарайск'))),
 frame('Открыт: найдены новые фото',1000,200,pkgShot(bn('ok','Готовая книга открыта: Осенний Зарайск. Новых фото: 2'))),
 frame('Открыт: новые фото не добавились',1000,200,pkgShot(`<div class="banner warn top" style="border-radius:var(--r2)">${ic('warn')}<span class="t">Готовая книга открыта: Осенний Зарайск. Новых фото: 1. Не удалось добавить 1 новых фото</span>${btn('close','close')}</div>`)),
 frame('Открыт: не хватает фото',1000,200,pkgShot(`<div class="banner warn top" style="border-radius:var(--r2)">${ic('warn')}<span class="t">Готовая книга открыта: Осенний Зарайск. Не найдено 2 фото</span><button class="btn">Указать папку</button>${btn('close','close')}</div>`)),
 frame('Ошибки открытия',1000,420,plain(1000,420,`<div style="max-width:720px;margin:0 auto;display:flex;flex-direction:column;gap:var(--s3)">
 <div class="banner bad">${ic('warn')}<span class="t">Это не пакет книги. Выберите папку, в которой лежит пакет.json</span><button class="btn">Выбрать папку</button></div>
 <div class="banner bad">${ic('warn')}<span class="t">Пакет повреждён: книга → разворот 3 → ячейка 2 → кадр: число вне диапазона</span></div>
 <div class="banner bad">${ic('warn')}<span class="t">Пакет отклонён: недопустимый путь. Открывайте только пакеты, которым доверяете</span></div>
 <div class="banner bad">${ic('warn')}<span class="t">Такой готовой книги нет</span></div>
 <div class="banner bad">${ic('warn')}<span class="t">Не удалось загрузить готовую книгу. Проверьте соединение и откройте ссылку ещё раз</span></div></div>`)),
 frame('Светлая тема: окно',1440,720,blank(dlg('Сохранить: поделиться',shareBody({miss:3}),shareFoot(3)),1440,720).replace('data-theme="dark"','data-theme="light"')),
]);

/* L1 */
function sortFilm({count=12,cap=9,from=null,to=null,x=0,y=8,edge='',hover=0,focus=0,cur=0,width=0,disabled=false,away=false}={}){
 const lay=['three','two','full','four','mix','six','two','three'];
 const it=i=>[(i)%8+1,(i+1)%8+1,(i+2)%8+1,(i+3)%8+1,(i+4)%8+1,(i+5)%8+1];
 const box=(i,cls='',extra='')=>`<button class="thumb${cls}" data-sort aria-label="Разворот ${i}"${extra}><span class="box">${cells(lay[(i-1)%lay.length],it(i),{mini:true})}</span><span class="n">${i}</span></button>`;
 let order=[];for(let i=1;i<=Math.min(count,cap);i++)if(i!==from)order.push(i);
 if(from!=null)order.splice(to-1,0,'slot');
 let h=`<button class="thumb cover" aria-label="Обложка"><span class="box" style="background:#EFE6D4"><i class="tc" style="left:50%;top:0;width:50%;height:100%;background-image:var(--ph-1)"></i></span><span class="n">Обложка</span></button>`;
 for(const i of order){
  if(i==='slot')h+=`<span class="thumb slot" aria-hidden="true"><span class="box"></span><span class="n">0</span></span>`;
  else{let cls='',ex='';if(i===hover){cls=' is-hover';ex=tip('spread-move','top')}if(i===focus)cls+=' is-focus';if(i===cur)ex+=' aria-current="true"';h+=box(i,cls,disabled?' aria-disabled="true"':ex)}
 }
 if(count>cap)h+=`<span class="hint" style="flex:none;padding:0 var(--s2)">… ещё ${count-cap} до ${count}</span>`;
 h+=`<button class="btn add">${ic('plus')}Разворот</button>`;
 if(from!=null){const k=box(from,' lifted');h+=k.replace('class="thumb lifted"',`class="thumb lifted" style="position:absolute;left:${x}px;top:${y}px;${away?'opacity:.7;':''}"`)}
 if(edge)h+=`<span class="edge ${edge}">${ic(edge==='r'?'forward':'back')}</span>`;
 return `<nav class="film${from!=null?' sorting':''}" aria-label="Развороты" style="position:relative;overflow:visible;${width?`width:${width}px;`:''}">${h}</nav>`;
}
const keycap=t=>`<kbd style="display:inline-block;min-width:28px;padding:2px 8px;border:1px solid var(--line-strong);border-bottom-width:3px;border-radius:var(--r1);background:var(--surface);font:inherit;font-weight:700;text-align:center">${t}</kbd>`;
const say1=t=>`<p style="margin:var(--s3) 0 0;color:var(--text-muted);font-size:var(--fs-sm)">${t}</p>`;
const L1=(w,h,html,theme='dark')=>plain(w,h,html,theme);
board('L1','Перенос разворотов в ленте','Логика §21','Развороты меняются местами перетаскиванием миниатюры. Миниатюра «поднимается» (105 %, тень, акцентная рамка), на её месте остаётся пунктирное окно, соседи плавно расступаются, у края лента крутится сама. Отпустили за пределами ленты или нажали Esc: возврат на место. С клавиатуры: Alt и стрелки. Обложка не двигается. Во время жеста холст и панель не перерисовываются.',[
 frame('В покое: наведение на миниатюру, подсказка',1100,230,L1(1100,230,sortFilm({count:12,cur:5,hover:6}))),
 frame('Захват: разворот 5 поднят, окно между 2 и 3, соседи расступились',1100,230,L1(1100,230,sortFilm({count:12,from:5,to:2,x:210,cur:5})+say1('Номера под соседями меняются после отпускания'))),
 frame('У края: лента крутится сама (зона 56 px)',1100,230,L1(1100,230,sortFilm({count:12,cap:12,from:3,to:8,x:880,edge:'r'}))),
 frame('Отпустили за пределами ленты (дальше 120 px) или Esc: вернётся на место',1100,330,L1(1100,330,sortFilm({count:12,from:5,to:5,x:400,y:-70,away:true})+say1('Миниатюра полупрозрачна: отпустите — вернётся на старое место, порядок не изменится'))),
 frame('После отпускания: разворот 5 стоит на месте 2 и открыт',1100,300,L1(1100,300,bn('info','Разворот 5 перенесён на место 2',{undo:true}).replace('top"','top" style="border-radius:var(--r2);margin-bottom:var(--s3)"').replace(' style="border-radius:var(--r2)"','')+sortFilm({count:12,cur:2}))),
 frame('Клавиатура: Alt и стрелки на миниатюре в фокусе',1100,260,L1(1100,260,sortFilm({count:12,focus:5})+`<p style="margin:var(--s3) 0 0;display:flex;gap:var(--s2);align-items:center">${keycap('Alt')} + ${keycap('←')} ${keycap('→')} <span style="color:var(--text-muted)">на одно место</span></p><p role="status" style="margin:var(--s2) 0 0;color:var(--text-muted);font-size:var(--fs-sm)">Читает экранный диктор: «Разворот 5 теперь на месте 4 из 12»; на краю: «Это первый разворот»</p>`)),
 frame('Телефон 390: удержание 300 мс, потом перенос; лента не прокручивается',390,300,L1(390,300,sortFilm({count:12,cap:5,from:4,to:2,x:112,width:326})+say1('Палец сдвинулся раньше 300 мс: лента просто прокручивается'))),
 frame('Один разворот: переносить нечего',1100,230,L1(1100,230,sortFilm({count:1,cur:1,disabled:true})+say1('Миниатюра не поднимается'))),
 frame('Светлая тема: захват',1100,230,L1(1100,230,sortFilm({count:12,from:5,to:2,x:210,cur:5}),'light')),
 frame('Размеры и сроки',1100,330,L1(1100,330,`<div style="max-width:760px;margin:0 auto"><table style="width:100%;border-collapse:collapse;font-size:var(--fs-sm)">${[
  ['Порог захвата мышью','6 px вдоль ленты (меньше — щелчок)'],
  ['Захват пальцем','удержание 300 мс'],
  ['Поднятая миниатюра','масштаб 105 %, тень --shadow-2, рамка --accent 3 px'],
  ['Окно на месте','пунктир --accent 2 px, заливка --accent-soft'],
  ['Сдвиг соседей и посадка','200 мс (--dur-2), --ease, только transform'],
  ['Автопрокрутка','зона 56 px у края, до 20 px за кадр'],
  ['Отмена жестом','дальше 120 px от ленты по вертикали или Esc'],
  ['Уменьшить движение','без плавности: миниатюры перескакивают, тень и окно остаются']
 ].map(r=>`<tr><td style="padding:6px 12px 6px 0;border-bottom:1px solid var(--line);font-weight:700;white-space:nowrap">${r[0]}</td><td style="padding:6px 0;border-bottom:1px solid var(--line);color:var(--text-muted)">${r[1]}</td></tr>`).join('')}</table></div>`)),
]);

/* M1: состояния, которых не хватало (13.11.2026) */
const bnTop=(kind,text,btns='')=>`<div class="banner ${kind}">${ic(kind==='warn'||kind==='bad'?'warn':'info')}<span class="t">${text}</span>${btns}</div>`;
board('M1','Дорисованные состояния','Логика §2 (предпросмотр), §6.3, §6.4, §8, §3.1 (профиль), §20 (ссылка)','Состояния, которые были только в тексте логики: предпросмотр, диалог «ячейки пересекают сгиб», окно «Размеры отличаются от правил Фабрики», сообщение «Книга слишком большая для ссылки», разворот со своим фоном, пустая ячейка с панелью «Ячейка» справа, обмен фото на телефоне. Шторки «Обложка» на телефоне нет: на узком экране обложка не правится (логика §2.1).',[
 frame('Предпросмотр: только чтение, Esc возвращает',1440,720,`<div class="app previewing" style="height:720px"><section class="pvw"><div class="pvhead"><span class="pvt">${ic('eye')}<b>Предпросмотр · Разворот 3 из 16</b></span><span class="pvk"><kbd>Esc</kbd> вернуться к правке</span>${btn('close','close')}</div><div class="pvbody"><div class="spreadwrap" style="--pv-k:${SW/SH}">${spread({layout:'three',items:[1,2,3],guides:''})}</div><button class="arrow l" aria-label="Назад">${ic('back')}</button><button class="arrow r" aria-label="Вперёд">${ic('forward')}</button></div><p class="hint pvhint">Направляющие и подсказки скрыты, правок нет. Стрелки ← → листают развороты</p></section></div>`),
 frame('Диалог: ячейки пересекают сгиб',1440,720,blank(dlg('Разделить ячейки по сгибу?','<p style="margin:0">2 ячейки пересекают сгиб. Разделить их по сгибу? Фото останется в левой половине, правая станет пустой.</p>',`<button class="btn">Отмена</button><button class="btn primary">Разделить</button>`),1440,720)),
 frame('Окно: размеры отличаются от правил Фабрики',1440,720,blank(dlg('Размеры отличаются от правил Фабрики','<p style="margin:0">Размеры в книге отличаются от текущих правил Фабрики. Оставить как было или пересчитать по новым правилам?</p><p class="hint" style="margin:0">Пересчёт меняет корешок, обложку и зоны. Отменить его можно одним шагом.</p>',`<button class="btn">Оставить как было</button><button class="btn primary">Пересчитать</button>`),1440,720)),
 frame('Сообщение: книга слишком большая для ссылки',1440,260,plain(1440,260,`<div style="max-width:720px;margin:0 auto">${bnTop('warn','Книга слишком большая для ссылки (6120 из 4000 знаков). Сохраните её в файл','<button class="btn">Сохранить как…</button>'+btn('close','close'))}</div>`)),
 frame('Фон: у разворота свой',296,300,side(300,{sel:'bg',body:bodyBg({own:true})})),
 frame('Фон: «Все развороты»',296,300,side(300,{sel:'bg',body:bodyBg({own:true,sc:'all'})})),
 frame('Поля и зазор: «Все развороты»',256,360,side(360,{sel:'p',body:bodySpread({sc:'all'})})),
 frame('Окно: сетка на всех разворотах',1440,720,blank(dlg('Сетка на всех разворотах','<p style="margin:0">Сетка 2 × 2 встанет на всех 16 разворотах. 9 фото вернутся в ленту.</p><p class="hint" style="margin:0">Отменить можно одним шагом.</p>',`<button class="btn">Отмена</button><button class="btn primary">Применить ко всем</button>`),1440,720)),
 frame('Отказ: ячейки меньше 20 мм на части разворотов',1440,260,plain(1440,260,`<div style="max-width:720px;margin:0 auto">${bnTop('warn','Не получилось: на разворотах 3, 7 и 12 ячейки станут меньше 20 мм. Ничего не изменено',btn('close','close'))}</div>`)),
 frame('Пустая ячейка выбрана: справа «Ячейка»',1440,900,desktop({items:[1,'e',3],layout:'three',sel:1,tab:'c',body:bodyCell()})),
 frame('Телефон: обмен фото, выберите вторую ячейку',390,844,app({w:390,h:844,narrow:true,tabAt:1,banner:`<div class="banner info top">${ic('info')}<span class="t">Выберите вторую ячейку для обмена</span><button class="btn">Отмена</button></div>`,mainH:`<section class="main" style="padding:var(--s3)"><div style="width:100%">${spread({layout:'three',items:[1,2,3],sel:2})}</div></section>`,filmH:film({count:16,cur:3,cap:2})}))
]);

/* N1: смена формата готовой книги (Логика §23) */
function fmtNA(na){return Object.keys(na).length?`<span class="hint">Недоступно: ${Object.entries(na).map(([id,t])=>`${FM[id].l} (${t})`).join('; ')}</span>`:''}
function fmtPickN(f,na={}){return `<div class="fmtpick" role="radiogroup" aria-label="Формат">${Object.entries(FM).map(([id,F])=>`<button role="radio" aria-checked="${id===f}" tabindex="${id===f?0:-1}"${na[id]?` aria-disabled="true"${tip('format-na','top')}`:id===f?'':tip('format-tile','top')}><i style="width:${F.trim[0]*.16}px;height:${F.trim[1]*.16}px"></i>${F.l}</button>`).join('')}</div>${fmtNA(na)}`}
const chg=(a,b)=>`<dt>${a}</dt><dd>${b}</dd>`;
const spPx=id=>`${FM[id].sw}×${FM[id].sh} мм (${mmPx(FM[id].sw)}×${mmPx(FM[id].sh)} px)`;
const fmtDlg=(from,to,{layerReset=false,rebuilt=0,moved=0,photos=58,ready=false,err='',snapErr=false}={})=>{
 const A=FM[from],B=FM[to],S0=12,S1=layerReset?10:14;
 const cp=(F,s)=>`${mmPx(F.base+s)}×${F.cp} px`;
 const rows=chg('Формат',`${A.l} → ${B.l}`)+chg('Разворот',`${A.sw}×${A.sh} → ${B.sw}×${B.sh} мм`)+chg('Обложка',`${cp(A,S0)} → ${cp(B,S1)}`)+chg('Корешок',`${S0} → ${S1} мм`)+(layerReset?chg('Прослойка','2 мм → без'):'');
 const notes=[`Фото подгонятся под новые пропорции: ${photos}. Исходные файлы не меняются, кадр можно поправить вручную`,
  layerReset?`Прослойка 2 мм будет сброшена: в ${B.l} её нет`:'',
  rebuilt?`Раскладка перестроится на ${rebuilt} ${rebuilt===1?'развороте':'разворотах'}: ячейки получались меньше 20 мм`:'',
  moved?`Тексты сдвинутся вместе с книгой: ${moved}`:'',
  ready?'Готовая обложка: нужен файл другого размера, предупреждение W11 покажет, как вписать':'',
  snapErr?'Снимок не сохранится: не хватает места в браузере':`Перед сменой сохранится снимок «До смены формата на ${B.l}»: к нему можно вернуться позже`].filter(Boolean);
 const e=err?`<div class="banner bad">${ic('warn')}<span class="t">${err}</span></div>`:'';
 return dlg(`Сменить формат на ${B.l}?`,`${e}<dl class="kv">${rows}</dl><ul style="margin:0;padding-left:var(--s4);display:flex;flex-direction:column;gap:var(--s1);font-size:var(--fs-sm)">${notes.map(n=>`<li>${n}</li>`).join('')}</ul><p class="hint" style="margin:0">Отменить смену можно одним шагом</p>`,`<button class="btn">Отмена</button><button class="btn primary${err?' disabled':''}"${err?' aria-disabled="true"':''}>Сменить формат</button>`);
};
const wsBook=(f,bodyO={},{theme,banner,topO}={})=>withFmt(f,()=>{const F=FM[f],w=Math.round(560*F.sw/F.sh);
 return desktop({theme,banner,topO:topO||{fmt:`${F.l} · корешок 12 мм`},tab:'k',body:bodyKniga({f,...bodyO}),layout:'three',items:[1,2,3],guides:'min',mainO:{w:`min(100%,${w}px)`}});});
const ba=(id,label)=>withFmt(id,()=>`<div style="width:${FM[id].sw*.8}px;display:flex;flex-direction:column;gap:var(--s2)"><b>${label}</b>${spread({layout:'three',items:[1,2,3],guides:'min',style:'box-shadow:var(--shadow-1)'})}<span class="hint">Разворот ${FM[id].sw}×${FM[id].sh} мм: те же три фото, кадр пересчитан по пропорции ячейки</span></div>`);
board('N1','Смена формата готовой книги','Логика §23, §3.1, §4','Формат меняется в панели «Книга» (плитки, как в «Новой книге»). Нажатие открывает окно с цифрами «было → стало»; до «Сменить формат» книга не тронута. Фото подгоняются сами: ручной кадр и «Целиком» сохраняются, остальным центр окна берётся из фокуса (автофокус по контрасту). Недоступные форматы неактивны, причина названа. Одна отмена возвращает всё.',[
 frame('Панель «Книга»: плитки формата, текущий 30×20',1440,900,wsBook('30x20')),
 frame('Окно подтверждения: 30×20 → 25×25',1440,720,blank(fmtDlg('30x20','25x25',{moved:3}),1440,720)),
 frame('Окно: 30×30, прослойка 2 мм сбрасывается, раскладка перестроена',1440,720,blank(fmtDlg('30x20','30x30',{layerReset:true,rebuilt:2,moved:3,ready:true}),1440,720)),
 frame('Недоступные форматы: 8 разворотов, прослойка 2 мм',1440,900,wsBook('30x20',{n:8,layer:'2 мм',na:{'30x30':'минимум 10 разворотов, сейчас 8'}})),
 frame('Ошибка: нет размера обложки в таблице',1440,720,blank(fmtDlg('30x20','21x30',{err:'Формат не сменился: нет размера обложки в таблице Фабрики'}),1440,720)),
 frame('Результат: сообщение «Вернуть», плашка формата обновилась',1440,900,wsBook('25x25',{},{topO:{fmt:'25×25 · корешок 14 мм'},banner:bn('ok','Формат теперь 25×25 · фото подогнаны: 58 · У 4 фото разрешение ниже нормы',{undo:true}).replace('Отменить','Вернуть')})),
 frame('Один и тот же разворот: 30×20 и 25×25',1440,420,plain(1440,420,`<div style="display:flex;gap:var(--s5);align-items:flex-start;justify-content:center">${ba('30x20','30×20')}${ba('25x25','25×25')}</div>`)),
 frame('Светлая тема: окно подтверждения',1440,720,blank(fmtDlg('30x20','21x30',{moved:2}),1440,720).replace('data-theme="dark"','data-theme="light"')),
 frame('Телефон 390: формат не меняется',390,844,app({w:390,h:844,narrow:true,tabAt:3,mainH:`<section class="main" style="padding:var(--s3)"><div style="width:100%">${spread({layout:'three',items:[1,2,3]})}</div></section>`,filmH:film({count:16,cur:3,cap:2}),overlay:drawer('Книга',nKniga())}))
]);

/* O1: обучение при первом входе (ЛОГИКА §24). Вырезы и положение окошка считает placeTour() по живой вёрстке рамки */
const TOURS=[];
const TD=[
 {t:'Начните с фото',side:'right',items:[{t:'Добавьте фото, в том числе RAW (NEF): значок папки или перетащите файлы в окно',target:'.rail .head .btn'},{t:'Галочка на снимке значит: он уже стоит в книге',target:'.rail .ph .mark'},{t:'«Собрать автоматически» разложит фото по разворотам, по дням съёмки',target:'[data-tour=auto]'}]},
 {t:'Соберите разворот',side:'bottom',items:[{t:'Выберите раскладку (есть «Одна на разворот») и перетащите фото в ячейку',target:'.main .spread'},{t:'Нажмите ячейку: справа её свойства — масштаб, поворот, цвет, замена',target:'.panel'}]},
 {t:'Инструменты слева',side:'right',items:[{t:'Макеты: раскладка, сетка и поля — для разворота или для всех',icon:'layout'},{t:'Текст: надписи и шрифты',icon:'text'},{t:'Фон: цвет и картинка',icon:'bg'},{t:'Книга: формат, прослойка, обложка, снимки',icon:'book'}],targets:['.ltabs']},
 {t:'Развороты книги',side:'top',items:[{t:'Нажмите разворот в ленте, чтобы перейти к нему; потяните, чтобы переставить',target:'.film .thumb:nth-child(4)'},{t:'«+ Разворот» добавляет новый после текущего',target:'.film .add'},{t:'Значок копии (Ctrl+D) дублирует текущий разворот',target:'[data-tour=dup]'},{t:'Края панелей и ленты можно тянуть: двойной щелчок вернёт размер',target:'.sizer[data-edge=film]'}]},
 {t:'Проверка и печать',side:'bottom',items:[{t:'Проверка: ошибки и советы до печати, например фото через сгиб',target:'[data-tour=checks]'},{t:'Листать книгу: объёмный просмотр, можно записать видео',target:'[data-tour=flip]'},{t:'Сохранить: сразу записать проект в место, где он живёт',target:'[data-tour=save]'},{t:'Сохранить…: для печати, для экрана, копия проекта, поделиться',target:'[data-tour=print]'}]},
 {t:'Готово',side:'bottom',last:true,items:[{t:'Настройки: свои пресеты, проверка, хранилища, клавиши и повторное обучение',target:'[data-tour=settings]'}]}
];
const TDM=[
 {t:'Фото',items:[{t:'Здесь ваши фото. Нажмите на снимок, чтобы поставить его в ячейку',target:'.mini-tabs .tab:nth-child(1)'}]},
 {t:'Разворот',items:[{t:'Нажмите ячейку, чтобы заменить фото или поменять местами',target:'.main .spread'}]},
 {t:'Книга и проверка',items:[{t:'Книга: число разворотов, прослойка, обложка',target:'.mini-tabs .tab:nth-child(4)'},{t:'Проверка: что исправить до печати',target:'[data-tour=checks]'}]},
 {t:'Готово',last:true,items:[{t:'Обучение можно пройти снова: «Книга» → «Показать обучение»',target:'.mini-tabs .tab:nth-child(4)'}]}
];
function tourLayer(set,i,{sheet=false,missing=[],ring=null}={}){
 if(ring){TOURS.push({ring});return `<div class="tour" data-i="${TOURS.length-1}"></div>`}
 const st=set[i],n=set.length;
 const multi=st.items.filter(x=>x.target).length>1&&!st.targets;
 const li=st.items.map((x,k)=>{const gone=missing.includes(k);return `<li>${x.icon?ic(x.icon):multi&&!gone?`<span class="n">${k+1}</span>`:'<span class="n dot">•</span>'}<span>${x.t}</span></li>`}).join('');
 TOURS.push({set,i,sheet,missing,side:st.side||'bottom'});
 return `<div class="tour" data-i="${TOURS.length-1}"><svg class="tour-dim" aria-hidden="true"></svg><div class="tour-pop${sheet?' sheet':''}" role="dialog" aria-label="${st.t}">
 <div class="tp-top"><span>Шаг ${i+1} из ${n}</span>${btn('close','close')}</div><h3>${st.t}</h3><ul class="tour-list">${li}</ul>
 <div class="tour-prog" aria-hidden="true">${set.map((_,k)=>`<i class="${k<i?'done':k===i?'cur':''}"></i>`).join('')}</div>
 <div class="tour-foot">${i<n-1?'<button class="btn ghost skip">Пропустить</button>':''}<span class="sp"></span>${i>0?'<button class="btn">Назад</button>':'<button class="btn" aria-disabled="true">Назад</button>'}<button class="btn primary">${st.last?'Готово':'Продолжить'}</button></div>
 ${sheet?'':'<span class="keys"><kbd>Enter</kbd> дальше · <kbd>←</kbd> назад · <kbd>Esc</kbd> выйти</span>'}</div></div>`;
}
function placeTour(){
 document.querySelectorAll('.tour[data-i]').forEach(el=>{
  const sp=TOURS[+el.dataset.i],app=el.closest('.app');if(!sp||!app)return;
  el.querySelectorAll('.tour-ring,.tour-n').forEach(e=>e.remove());   /* повторный расчёт после загрузки шрифтов */
  const W=app.clientWidth,H=app.clientHeight;
  const rect=sel=>{const t=[...app.querySelectorAll(sel)].find(e=>!e.closest('.tour'));if(!t)return null;let x=0,y=0,o=t;while(o&&o!==app){x+=o.offsetLeft;y+=o.offsetTop;o=o.offsetParent}return{x,y,w:t.offsetWidth,h:t.offsetHeight}};
  const pad=4,boxes=[],marks=[];
  const ringHtml=r=>`<div class="tour-ring" style="left:${r.x-pad}px;top:${r.y-pad}px;width:${r.w+pad*2}px;height:${r.h+pad*2}px"></div>`;
  if(sp.ring){const r=rect(sp.ring);if(r)el.innerHTML=ringHtml(r);return}
  const st=sp.set[sp.i];
  const targets=st.targets?st.targets.map(t=>({target:t})):st.items;
  const multi=st.items.filter(x=>x.target).length>1&&!st.targets;
  targets.forEach((x,k)=>{if(!x.target||sp.missing.includes(k))return;const r=rect(x.target);if(!r)return;boxes.push(r);if(multi)marks.push([r,k+1])});
  const svg=el.querySelector('.tour-dim');
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
  /* затемнение одним контуром: внешний прямоугольник и вырезы (evenodd), без mask */
  const hole=r=>{const x=r.x-pad,y=r.y-pad,w=r.w+pad*2,h=r.h+pad*2,k=8;return `M${x+k} ${y}A${k} ${k} 0 0 0 ${x} ${y+k}V${y+h-k}A${k} ${k} 0 0 0 ${x+k} ${y+h}H${x+w-k}A${k} ${k} 0 0 0 ${x+w} ${y+h-k}V${y+k}A${k} ${k} 0 0 0 ${x+w-k} ${y}Z`};
  svg.innerHTML=`<path fill-rule="evenodd" d="M0 0H${W}V${H}H0Z${boxes.map(hole).join('')}"/>`;
  svg.insertAdjacentHTML('afterend',boxes.map(ringHtml).join(''));
  marks.forEach(([r,k])=>el.insertAdjacentHTML('beforeend',`<span class="tour-n" style="left:${Math.max(2,r.x-pad-10)}px;top:${Math.max(2,r.y-pad-10)}px">${k}</span>`));
  const pop=el.querySelector('.tour-pop');if(sp.sheet)return;
  pop.style.left='0px';pop.style.top='0px';   /* ширина зависит от места: мерим уже на месте */
  const pw=pop.offsetWidth,ph=pop.offsetHeight,g=16,m=8;
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  if(!boxes.length){pop.style.left=(W-pw)/2+'px';pop.style.top=(H-ph)/2+'px';return}
  const sides=r=>({right:[r.x+r.w+g+pad,clamp(r.y,m,H-ph-m)],left:[r.x-pw-g-pad,clamp(r.y,m,H-ph-m)],bottom:[clamp(r.x+r.w-pw,m,W-pw-m),r.y+r.h+g+pad],top:[clamp(r.x,m,W-pw-m),r.y-ph-g-pad]});
  const cand=[];boxes.forEach(r=>{const c=sides(r);[st.side||'bottom','right','bottom','left','top'].forEach(k=>cand.push(c[k]))});
  [[m,m],[W-pw-m,m],[m,H-ph-m],[W-pw-m,H-ph-m]].forEach(c=>cand.push(c));
  const r0=boxes[0];cand.push([clamp(r0.x+(r0.w-pw)/2,m,W-pw-m),clamp(r0.y+(r0.h-ph)/2,m,H-ph-m)]);   /* места нет нигде: наименьшее перекрытие */
  const fits=([x,y])=>x>=m&&y>=m&&x+pw<=W-m&&y+ph<=H-m;
  const hit=([x,y])=>boxes.reduce((a,b)=>{const w=Math.min(x+pw,b.x-pad+b.w+pad*2)-Math.max(x,b.x-pad),h=Math.min(y+ph,b.y-pad+b.h+pad*2)-Math.max(y,b.y-pad);return a+(w>0&&h>0?w*h:0)},0);
  let pos=null,best=1e18;for(const c of cand){if(!fits(c))continue;const o=hit(c);if(o===0){pos=c;break}if(o<best){best=o;pos=c}}
  if(!pos)pos=cand[cand.length-1];
  pop.style.left=pos[0]+'px';pop.style.top=pos[1]+'px';
 });
}
const askBody=`<span style="font-size:var(--fs-sm)">Покажем за минуту, где что лежит. Книга при этом не меняется</span><div class="tour-ask-steps"><span>Фото</span><span>Разворот</span><span>Инструменты</span><span>Лента</span><span>Проверка и печать</span></div><span class="hint">Позже обучение можно запустить кнопкой «?» в шапке</span>`;
const askFoot=`<button class="btn">Не сейчас</button><button class="btn primary" data-primary>Пройти обучение</button>`;
const askDlg=()=>dlg('Хотите пройти обучение?',askBody,askFoot);
const tourDesk=(i,o={})=>desktop({overlay:tourLayer(TD,i,o),theme:o.theme,...(o.d||{})});
const tourPhone=(over,tab=0)=>app({w:390,h:844,narrow:true,tabAt:tab,mainH:`<section class="main" style="padding:var(--s3)"><div style="width:100%">${spread({layout:'three',items:[1,2,3]})}</div></section>`,filmH:film({count:16,cur:3,cap:2}),overlay:over});
/* W1 (Логика §53): номер версии и окно «Что нового» */
const REL={
 '1.7':{d:'21.11.2026',i:['В шапке появилась кнопка «Только холст»: убирает панели и ленту, как клавиша F','Телевизор: стрелки пульта переключают фокус, кнопки листалки и интерфейс стали крупнее','Инструкция обновлена: новые снимки шапки, тема про экраны и режим «Только холст»']},
 '1.6':{d:'21.11.2026',i:['Приложение подстраивается под телефон, планшет, большой монитор и телевизор','Левую панель можно свернуть в узкую рейку, правую тоже; клавиша F убирает все панели','Размер интерфейса выбирается в «Настройки» → «Вид»: «Авто», «Крупный», «ТВ»']},
 '1.5':{d:'21.11.2026',i:['У окон появилась кнопка «?»: она открывает нужную тему инструкции','Вопрос перед переходом можно отключить в «Настройки» → «О приложении»']},
 '1.4':{d:'20.11.2026',i:['Появилась инструкция: «Настройки» → «О приложении» → «Инструкция»','Инструкция открывается в новой вкладке и работает без сети']},
 '1.3':{d:'20.11.2026',i:['Книгу, которой поделились ссылкой на папку Яндекс.Диска, можно открыть по ссылке, без входа в Яндекс','В «Поделиться» у открытого доступа появилась «Ссылка для конструктора»: она открывает книгу прямо в приложении']},
 '1.2':{d:'20.11.2026',i:['Автосохранение: в «Настройки» выбирается, как часто сохранять; кружок у названия показывает несохранённое','«Поделиться»: ссылка на проект в Яндекс.Диске — открыть доступ, скопировать, закрыть','В шапке две кнопки: «Сохранить» и «Печать и экспорт»; снимок и копия проекта — в меню «Сохранить»','Название книги меняется карандашом рядом с ним; «О приложении» — в «Настройки»']},
 '1.1':{d:'19.11.2026',i:['Проекты можно хранить в Яндекс.Диске: «Сохранить» отправляет только новое','Нет сети или места: правки ждут в очереди и уходят, когда связь вернётся','«Все проекты»: книги из браузера, папки и Яндекс.Диска в одном списке','«Перенести проект…» между браузером, папкой и Яндекс.Диском','Раскладка «Одна на разворот» всегда в списке: из «По страницам» она сама включает режим на весь разворот','Плашка с номером версии и это окно «Что нового»']},
 '1.0':{d:'12.11.2026',i:['Пример: первый выпуск']},
};
const relBlock=(v,{head=true,cur=false}={})=>`<section class="rel">${head?`<h4><b>Версия ${v}</b><span class="d">${REL[v].d}</span>${cur?'<span class="badge info txt">У вас</span>':''}</h4>`:`<span class="rel-date">${REL[v].d}</span>`}<ul>${REL[v].i.map(t=>`<li>${t}</li>`).join('')}</ul></section>`;
const newsFoot=`<button class="btn primary" data-primary>Понятно</button>`;
const newsOne=`<div class="rels">${['1.5','1.4'].map(v=>relBlock(v,{cur:v==='1.5'})).join('')}</div>`;
const newsAll=`<div class="rels">${['1.7','1.6','1.5','1.4'].map(v=>relBlock(v,{cur:v==='1.7'})).join('')}</div>`;
const withOver=(html,over)=>html.replace(/<\/div>$/,over+'</div>');
board('W1','Номер версии и «Что нового»','Логика §53 (`whatsnew`)','Номер версии: в редакторе — «Настройки» → «О приложении» (строка «Версия 1.4» с кнопкой «Что нового»; из шапки редактора плашка убрана 20.11.2026, §54.8); на странице «Все проекты» плашка «v1.4» справа от «Настройки» остаётся; на телефоне только на странице «Все проекты». После обновления при первом открытии один раз появляется окно «Что нового в версии …» со всеми версиями списком, новая сверху, у текущей метка «У вас». Нажатие на плашку открывает тот же список. Окно не появляется на самом первом входе (там вопрос об обучении), при занятом экране оно ждёт.',[
 frame('После обновления сейчас: две версии, 1.5 и 1.4',1440,900,desktop({overlay:dlg('Что нового в версии 1.5',newsOne,newsFoot,{wide:true})})),
 frame('Когда версий станет несколько: все сверху вниз, без «Все версии» (1.7, 1.6, 1.5, 1.4)',1440,900,desktop({overlay:dlg('Что нового в версии 1.5',newsAll,newsFoot,{wide:true})})),
 frame('Из плашки: тот же список, кнопка «Закрыть»',1440,720,withOver(homeScreen(1440,720),dlg('Что нового',newsAll,'<button class="btn primary" data-primary>Закрыть</button>',{wide:true}))),
 frame('Плашка в шапке редактора: справа от «?»',1440,300,plain(1440,300,`<div class="app" style="display:block;width:100%;height:52px;position:relative">${topbar()}</div><div style="display:flex;justify-content:flex-end;padding:var(--s4) 330px 0 0"><div class="tip static" role="presentation">${TP.version[0]}</div></div>`)),
 frame('Страница «Все проекты»: плашка справа от «Настройки»',1440,560,homeScreen(1440,560)),
 frame('Телефон 390, тёмная: плашка и окно нижним листом',390,760,withOver(homeScreen(390,760,{narrow:true}),drawer('Что нового в версии 1.5',`<div style="padding:0 var(--s4) var(--s3)">${newsOne}</div><div class="row" style="padding:0 var(--s4) var(--s4);gap:var(--s2)"><button class="btn primary" style="flex:1" data-primary>Понятно</button></div>`))),
 frame('Светлая тема: «Что нового в версии 1.5»',1440,900,desktop({overlay:dlg('Что нового в версии 1.5',newsOne,newsFoot,{wide:true}),theme:'light'})),
]);
board('O1','Обучение при первом входе','Логика §24, §17.3 (`tour`)','Первый вход в редактор: окно «Хотите пройти обучение?». Согласие запускает тур из шести шагов: блок подсвечивается (затемнение с вырезом и кольцом), рядом окошко с шагом, подсказками (до четырёх, у разных блоков они помечены номерами), полосой прогресса и кнопками. «Пропустить» и Esc выходят в любой момент; ответ запоминается в этом браузере. Повторно тур запускает кнопка «?» в шапке (на телефоне — «Показать обучение» в «Книга»). Тур ничего не меняет в книге.',[
 frame('Первый вход: вопрос «Хотите пройти обучение?»',1440,900,desktop({overlay:askDlg()})),
 ...TD.map((s,i)=>frame(`Шаг ${i+1} из ${TD.length}: ${s.t}`,1440,900,tourDesk(i))),
 frame('Нет цели: правая панель скрыта, подсказка 2 без номера и выреза',1440,900,desktop({overlay:tourLayer(TD,1,{missing:[1]})}).replace('class="app  "','class="app no-panel"')),
 frame('Ответили «Не сейчас» или вышли: сообщение под шапкой',1440,900,desktop({banner:bn('info','Обучение закрыто. Вернуться к нему можно в «Настройки» → «О приложении»')})),
 frame('Кнопка «Настройки» в шапке: выделение и подсказка',1440,300,plain(1440,300,`<div class="app" style="display:block;width:100%;height:52px;position:relative">${topbar()}${tourLayer(null,0,{ring:'[data-tour=settings]'})}</div><div style="display:flex;justify-content:flex-end;padding:var(--s4) 190px 0 0"><div class="tip static" role="presentation">${TP.settings[0]}</div></div>`)),
 frame('Светлая тема: шаг 5 из 6',1440,900,tourDesk(4,{theme:'light'})),
 frame('Телефон 390: вопрос',390,844,tourPhone(askDlg())),
 frame('Телефон 390: шаг 3 из 4',390,844,tourPhone(tourLayer(TDM,2,{sheet:true}),3)),
 frame('Телефон 390: кнопка «Показать обучение» в «Книга»',390,844,tourPhone(drawer('Книга',nKniga()+`<div style="padding:0 var(--s4) var(--s3)"><button class="btn" style="width:100%">${ic('q')}Показать обучение</button></div>`),3))
]);

/* S1: снимки проекта (ЛОГИКА §25) */
const restoreDlg=(x,{fmtTo=null,err='',miss=0}={})=>{
 const rows=chg('Разворотов','16 → '+x.s)+(fmtTo?chg('Формат','25×25 → '+fmtTo)+chg('Корешок','14 → 12 мм'):'')+chg('Фото в ячейках','58 → 52')+chg('Тексты','3 → 2');
 const notes=[`Перед возвратом сохранится снимок «До возврата к «${x.n}»»`,miss?`Фото берутся из ленты: у ${miss} фото файла сейчас нет, на их местах будет «Фото не найдены»`:''].filter(Boolean);
 const e=err?`<div class="banner bad">${ic('warn')}<span class="t">${err}</span></div>`:'';
 return dlg(`Вернуться к «${x.n}»?`,`${e}<dl class="kv">${rows}</dl><ul style="margin:0;padding-left:var(--s4);display:flex;flex-direction:column;gap:var(--s1);font-size:var(--fs-sm)">${notes.map(n=>`<li>${n}</li>`).join('')}</ul><p class="hint" style="margin:0">Вернуть можно одним шагом: Ctrl+Z</p>`,`<button class="btn">Отмена</button><button class="btn primary${err?' disabled':''}"${err?' aria-disabled="true"':''}>Вернуться</button>`);
};
const delDlg=(n,photos,snapErr=false)=>dlg(`Удалить разворот ${n}?`,`<ul style="margin:0;padding-left:var(--s4);display:flex;flex-direction:column;gap:var(--s1);font-size:var(--fs-sm)">${photos?`<li>В нём ${photos} ${plr(photos,'фото','фото','фото')}: они вернутся в ленту</li>`:''}<li>${snapErr?'Снимок не сохранится: не хватает места в браузере':`Перед удалением сохранится снимок «До удаления разворота ${n}»: к нему можно вернуться`}</li></ul><p class="hint" style="margin:0">Удаление можно отменить одним шагом: Ctrl+Z</p>`,'<button class="btn" data-primary>Отмена</button><button class="btn danger">Удалить</button>');
const S20=Array.from({length:20},(_,i)=>({n:i===0?'Перед печатью: фото на сгибе':`Снимок ${20-i} ноя, 1${i%10}:00`,t:`${14-Math.floor(i/4)} ноя, 1${i%10}:00`,s:16,f:'30×20',ph:1+i%4}));
const wsSnap=(snaps,o={})=>wsBook('30x20',{snaps},o);
board('S1','Снимки проекта','Логика §25, §11, §23.3','Раздел «Снимки» в панели «Книга»: список (имя, время, число разворотов, формат); создаётся снимок из меню у кнопки сохранения в шапке (с 20.11.2026, §54.2, доска Z1) (имя, время, число разворотов, формат). Снимок запоминает книгу целиком, без файлов фото. Создаётся вручную и автоматически перед сменой формата, удалением разворота и возвратом. Возврат: окно с цифрами «сейчас → в снимке», одна запись истории (Ctrl+Z возвращает). Ручных до 20, авто до 5. Хранится в браузере.',[
 frame('Раздел «Снимки»: три снимка, один автоматический',1440,900,wsSnap({list:SNAPS})),
 frame('Пустой список',1440,900,wsSnap({list:[]})),
 frame('Переименование: имя в поле, Enter сохраняет, Esc отменяет',1440,900,wsSnap({list:SNAPS,edit:0})),
 frame('Удаление: подтверждение в строке',1440,900,wsSnap({list:SNAPS,ask:2})),
 frame('Лимит: 20 из 20, кнопка неактивна',1440,900,wsSnap({list:S20,full:true,v:'20 из 20'})),
 frame('Окно «Вернуться к снимку?»: тот же формат',1440,720,blank(restoreDlg(SNAPS[0],{miss:2}),1440,720)),
 frame('Окно: снимок в другом формате, 25×25 → 30×20',1440,720,blank(restoreDlg(SNAPS[2],{fmtTo:'30×20'}),1440,720)),
 frame('Ошибка: нет размера обложки в таблице',1440,720,blank(restoreDlg(SNAPS[2],{fmtTo:'21×30',err:'Не удалось вернуться: нет размера обложки в таблице Фабрики'}),1440,720)),
 frame('Результат возврата: сообщение «Вернуть»',1440,900,wsSnap({list:[{n:'До возврата к «Перед печатью: фото на сгибе»',t:'14 ноя, 15:41',s:16,f:'30×20',ph:2,auto:1},...SNAPS]},{banner:bn('ok','Книга возвращена к «Перед печатью: фото на сгибе»',{undo:true}).replace('Отменить','Вернуть')})),
 frame('Удаление разворота: окно подтверждения',1440,720,blank(delDlg(4,3),1440,720)),
 frame('Удаление разворота: пустой разворот, снимок не сохранится (нет места)',1440,720,blank(delDlg(7,0,true),1440,720)),
 frame('Телефон 390: удаление разворота',390,844,app({w:390,h:844,narrow:true,tabAt:1,mainH:`<section class="main" style="padding:var(--s3)"><div style="width:100%">${spread({layout:'three',items:[1,2,3]})}</div></section>`,filmH:film({count:16,cur:3,cap:2}),overlay:delDlg(4,3)})),
 frame('Окно смены формата: строка про снимок перед сменой',1440,720,blank(fmtDlg('30x20','25x25',{moved:3}),1440,720)),
 frame('Окно смены формата: снимок сохранить нельзя (нет места)',1440,720,blank(fmtDlg('30x20','25x25',{moved:3,snapErr:true}),1440,720)),
 frame('Авто-снимок не сохранён после смены формата',1440,900,wsBook('25x25',{},{topO:{fmt:'25×25 · корешок 14 мм'},banner:bn('warn','Формат теперь 25×25 · фото подогнаны: 58. Снимок перед сменой не сохранён: не хватает места',{undo:true}).replace('Отменить','Вернуть')})),
 frame('Ошибка: нет места при ручном снимке',1440,900,wsSnap({list:SNAPS,msg:['bad','Не хватает места в браузере. Удалите старые снимки или сохраните книгу в файл']})),
 frame('Снимок повреждён: есть только корзина',1440,900,wsSnap({list:SNAPS,badAt:2})),
 frame('Браузер не хранит снимки (приватное окно)',1440,900,wsSnap({list:SNAPS,idb:false,v:'нет'})),
 frame('Светлая тема: раздел «Снимки»',1440,900,wsSnap({list:SNAPS},{theme:'light'})),
 frame('Телефон 390: возврат и удаление снимков работают так же',390,844,app({w:390,h:844,narrow:true,tabAt:3,mainH:`<section class="main" style="padding:var(--s3)"><div style="width:100%">${spread({layout:'three',items:[1,2,3]})}</div></section>`,filmH:film({count:16,cur:3,cap:2}),overlay:drawer('Книга','<div style="padding:0 var(--s4) var(--s3);display:flex;flex-direction:column;gap:var(--s3)">'+bodySnaps({list:SNAPS})+'</div>')}))
]);

/* P1: пробная печать 1:1 (ЛОГИКА §26) */
const TP_PAD=8,TP_OV=10;
/* листы: ориентация с меньшим числом листов (при равенстве — портрет); шаг = область − нахлёст */
const tpGrid=(w,h,[pw,ph])=>{const aw=pw-2*TP_PAD,ah=ph-2*TP_PAD,st=(a,s)=>s<=a?1:Math.ceil((s-TP_OV)/(a-TP_OV));return{cols:st(aw,w),rows:st(ah,h),aw,ah}};
const tpPlan=(w,h)=>{const p=tpGrid(w,h,[210,297]),l=tpGrid(w,h,[297,210]);return l.cols*l.rows<p.cols*p.rows?{...l,land:true,n:l.cols*l.rows}:{...p,land:false,n:p.cols*p.rows}};
const tpFont='font-family="Inter,Arial,sans-serif" fill="#000"';
const tpTestSheet=()=>{const L=(pt,y)=>`<text x="20" y="${y}" font-size="${(pt*.3528).toFixed(2)}" ${tpFont}>${pt} pt · Образец подписи</text>`;
 return `<svg viewBox="0 0 210 297" width="336" height="475" style="background:#fff;box-shadow:var(--shadow-2);display:block" role="img" aria-label="Тест-лист A4">
 <rect x="5" y="5" width="200" height="287" fill="none" stroke="#888" stroke-width=".3" stroke-dasharray="2 1.5"/>
 <text x="105" y="14" font-size="4" text-anchor="middle" ${tpFont}>Пробная печать 1:1 · тест-лист</text>
 <rect x="55" y="30" width="100" height="100" fill="none" stroke="#000" stroke-width=".4"/>
 <text x="105" y="27" font-size="3" text-anchor="middle" ${tpFont}>100 мм</text>
 <text x="158" y="82" font-size="3" ${tpFont}>100 мм</text>
 <text x="105" y="82" font-size="3" text-anchor="middle" ${tpFont}>приложите линейку</text>
 ${L(8,150)}${L(10,158)}${L(12,167)}${L(14,177)}${L(18,189)}
 <text x="20" y="262" font-size="3.2" ${tpFont}>Если пунктирная рамка (5 мм от края) видна со всех сторон,</text>
 <text x="20" y="267" font-size="3.2" ${tpFont}>принтер печатает до края. Если срезана, поля шире 5 мм.</text></svg>`};
const tpPiece=(f,k,total,{cover=false}={})=>withFmt(f,()=>{const F=FM[f],W=cover?F.base+12:F.sw,H=cover?F.ch:F.sh,g=tpPlan(W,H),step=g.aw-TP_OV,col=k%g.cols,x0=Math.min(col*step,Math.max(0,W-g.aw)),vis=Math.min(g.aw,W-x0);
 const id='cp'+f+k+(cover?'c':'');
 const fold=cover?'':`<line x1="${W/2}" y1="0" x2="${W/2}" y2="${H}" stroke="#2f6fe0" stroke-width=".4" stroke-dasharray="3 1.5"/>`;
 const bleed=`<rect x="${F.bx}" y="${F.by}" width="${W-2*F.bx}" height="${H-2*F.by}" fill="none" stroke="#d33" stroke-width=".3" stroke-dasharray="3 1.5"/>`;
 const risk=`<rect x="${F.rx}" y="${F.ry}" width="${W-2*F.rx}" height="${H-2*F.ry}" fill="none" stroke="#e8890c" stroke-width=".3" stroke-dasharray="1.5 1"/>`;
 const cells=[[0,0,.5,1],[.5,0,.5,.5],[.5,.5,.5,.5]].map(([a,b,c,d])=>`<rect x="${F.bx+a*(W-2*F.bx)+.25}" y="${F.by+b*(H-2*F.by)+.25}" width="${c*(W-2*F.bx)-.5}" height="${d*(H-2*F.by)-.5}" fill="#c9ced6"/>`).join('');
 const ov=col<g.cols-1?`<rect x="${x0+g.aw-TP_OV}" y="0" width="${TP_OV}" height="${H}" fill="rgba(0,0,0,.1)"/>`:'';
 const lw=g.land?297:210,lh=g.land?210:297;
 return `<svg viewBox="0 0 ${lw} ${lh}" width="${g.land?475:336}" height="${g.land?336:475}" style="background:#fff;box-shadow:var(--shadow-2);display:block" role="img" aria-label="Лист ${k+1} из ${total}">
 <defs><clipPath id="${id}"><rect x="${TP_PAD}" y="${TP_PAD}" width="${vis}" height="${Math.min(g.ah,H)}"/></clipPath></defs>
 <rect x="${TP_PAD}" y="${TP_PAD}" width="${g.aw}" height="${g.ah}" fill="none" stroke="#bbb" stroke-width=".25" stroke-dasharray="1 1"/>
 <g clip-path="url(#${id})"><g transform="translate(${TP_PAD-x0} ${TP_PAD})"><rect width="${W}" height="${H}" fill="#fff" stroke="#000" stroke-width=".25"/>${cells}${ov}${fold}${bleed}${risk}</g></g>
 <text x="${TP_PAD}" y="5.2" font-size="3" ${tpFont}>${cover?'Обложка':'Разворот'} · лист ${k+1} из ${total} · столбец ${col+1}, ряд 1</text></svg>`});
const tpDlg=({mode=2,n=4,cover=false,f='30x20',err=''}={})=>withFmt(f,()=>{const F=FM[f],W=cover?F.base+12:F.sw,H=cover?F.ch:F.sh,g=tpPlan(W,H),pieces=Array.from({length:g.n},(_,i)=>`Лист ${i+1} из ${g.n} · столбец ${i%g.cols+1}, ряд ${Math.floor(i/g.cols)+1}`);
 const seg=`<div class="seg" role="group" aria-label="Что печатать">${['Тест-лист','Разворот','Тест-лист и разворот'].map((t,i)=>`<button aria-pressed="${i===mode}">${t}</button>`).join('')}</div>`;
 const which=mode===0?'':`<div class="field"><label>Какой</label><div class="row" style="gap:var(--s2)">${cover?'':stepper(n,'Номер разворота')}<button class="chip" aria-pressed="${cover}">Обложка</button></div></div>`;
 const list=(mode===0?[]:pieces).concat(mode===1?[]:['Тест-лист · 1 лист']);
 const total=(mode===0?0:g.n)+(mode===1?0:1);
 const e=err?`<div class="banner bad">${ic('warn')}<span class="t">${err}</span></div>`:'';
 const prev=err?'':(mode===0?tpTestSheet():tpPiece(f,Math.min(1,g.n-1),g.n,{cover}));
 const left=`${e}${seg}${which}<div class="banner info">${ic('info')}<span class="t">В окне печати браузера: масштаб 100 %, поля «Нет», колонтитулы выключить</span></div>${err?'':`<div class="hint" style="margin:0">Листов: ${total} (A4 ${g.land&&mode!==0?'альбомные':'портретные'}, поле ${TP_PAD} мм, нахлёст ${TP_OV} мм)</div><ul class="list">${list.map(t=>`<li><span class="tx">${t}</span></li>`).join('')}</ul>`}`;
 return dlg('Пробная печать 1:1',`<div style="display:flex;gap:var(--s4);align-items:flex-start;flex-wrap:wrap"><div style="flex:1 1 280px;display:flex;flex-direction:column;gap:var(--s3)">${left}</div>${prev?`<div style="flex:0 0 auto">${prev}</div>`:''}</div>`,`<button class="btn">Закрыть</button><button class="btn primary${err?' disabled':''}"${err?' aria-disabled="true"':''}${tip('trial-print','top')}>${ic('print')}Печатать</button>`,{wide:true});});
board('P1','Пробная печать 1:1','Логика §26','Раздел «Пробная печать» в панели «Книга» (на ширине ≤1040 его нет). Окно печатает на листах A4 тест-лист (квадрат 100 мм, образцы подписи 8–18 pt, рамка 5 мм от края) и разворот или обложку кусками в натуральную величину: поле 8 мм, нахлёст 10 мм, метки обреза, риска и сгиба. Окно печати браузера, масштаб 100 %. Файлов не создаёт, книгу не меняет.',[
 frame('Раздел в панели «Книга»',1440,900,wsBook('30x20',{trial:true})),
 frame('Окно: тест-лист и разворот 4 (4 листа в портрете)',1440,820,blank(tpDlg({mode:2,n:4}),1440,820)),
 frame('Окно: только тест-лист',1440,820,blank(tpDlg({mode:0}),1440,820)),
 frame('Окно: обложка 30×30',1440,820,blank(tpDlg({mode:1,cover:true,f:'30x30'}),1440,820)),
 frame('Ошибка: не хватает памяти',1440,820,blank(tpDlg({mode:2,err:'Не хватает памяти для листов: выберите другой разворот или закройте лишние вкладки'}),1440,820)),
 frame('Ошибка: печать не открылась',1440,820,blank(tpDlg({mode:2,err:'Печать не открылась. Откройте её клавишами Ctrl+P'}),1440,820)),
 frame('Листы A4: тест-лист и два куска разворота',1200,640,blank(`<div style="display:flex;gap:var(--s5);justify-content:center;padding:var(--s4)">${tpTestSheet()}${tpPiece('30x20',0,4)}${tpPiece('30x20',1,4)}</div>`,1200,640),'Лист куска: серая заливка — фото; красный пунктир — обрез; оранжевый — линия риска; синий — сгиб; тёмная полоса справа — нахлёст 10 мм.'),
 frame('Светлая тема: окно',1440,820,blank(tpDlg({mode:2,n:4}),1440,820).replace('data-theme="dark"','data-theme="light"')),
 frame('Телефон 390: раздела «Пробная печать» нет',390,844,app({w:390,h:844,narrow:true,tabAt:3,mainH:`<section class="main" style="padding:var(--s3)"><div style="width:100%">${spread({layout:'three',items:[1,2,3]})}</div></section>`,filmH:film({count:16,cur:3,cap:2}),overlay:drawer('Книга','<div style="padding:0 var(--s4) var(--s3);display:flex;flex-direction:column;gap:var(--s3)">'+bodySnaps({list:SNAPS})+'</div>')}))
]);

/* P2: паспорт заказа (ЛОГИКА §27) */
const ppBlock=({state='ready',way='folder',warn=0,unchecked=0,err=''}={})=>{
 const line=`<p class="hint" style="margin:0">Книга 30×20 · 16 разворотов · корешок 12 мм · 17 файлов${unchecked?' · не проверено: '+unchecked:''}${warn?' · предупреждений: '+warn:' · предупреждений нет'}</p>`;
 const note=way==='folder'?'Паспорт ляжет в папку рядом с подпапкой «Осенний_Зарайск», не внутрь: из подпапки вы грузите файлы.':'Паспорт сохраняется отдельным файлом; место выберете в следующем окне. В архив он не входит.';
 const done=state==='done'?`<div class="banner ok">${ic('check')}<span class="t">Паспорт сохранён: Осенний_Зарайск_паспорт.html</span></div>`:'';
 const bad=err?`<div class="banner bad">${ic('warn')}<span class="t">${err}</span></div>`:'';
 return `<div class="field" style="border-top:1px solid var(--line);padding-top:var(--s3);display:flex;flex-direction:column;gap:var(--s2)"><label>Паспорт заказа</label>${line}<p class="hint" style="margin:0">${note}</p>${done}${bad}<div><button class="btn"${tip('passport-save','top')}>${ic('save')}${state==='done'?'Сохранить ещё раз':'Сохранить паспорт'}</button></div></div>`;};
const ppDlg=(o={})=>blank(dlg('Сохранено',steps(3)+`<div class="banner ${o.warn?'warn':'ok'}">${ic(o.warn?'warn':'check')}<span class="t">${o.way==='zip'?'Сохранён архив Осенний_Зарайск.zip (17 файлов)':'Сохранено 17 файлов в папку Осенний_Зарайск'}</span></div><p class="hint" style="margin:0">Проверено 17 из 17: размер, 300 dpi, sRGB, файлы открываются. Самый большой — 6,1 МБ</p>`+ppBlock(o),`<button class="btn">Закрыть</button>`,{wide:true}),1440,760);
const ppRow=(a,b,c,d)=>`<tr><td>${a}</td><td>${b}</td><td>${c}</td><td>${d}</td></tr>`;
const ppPage=({warn=true,unchecked=false}={})=>`<div style="background:#fff;color:#111;width:620px;padding:36px 40px;box-shadow:var(--shadow-2);font:13px/1.45 Arial,sans-serif">
 <div style="font-size:11px;color:#666">Паспорт заказа · 14.11.2026, 18:20</div>
 <h1 style="font-size:22px;margin:4px 0 2px">Осенний Зарайск 2026</h1>
 <div style="color:#444;margin-bottom:14px">Имя проекта: Осенний_Зарайск</div>
 <h2 style="font-size:14px;margin:12px 0 4px">Книга</h2>
 <div>Формат 30×20 · 16 разворотов · корешок 12 мм<br>Разворот 7181×2398 px · обложка 7866×2835 px · 300 dpi · sRGB</div>
 <h2 style="font-size:14px;margin:12px 0 4px">Файлы (17)</h2>
 <table style="width:100%;border-collapse:collapse;font-size:12px"><tr style="text-align:left;border-bottom:1px solid #999"><th>Имя</th><th>Что это</th><th>Размер</th><th>Проверка</th></tr>
 ${ppRow('Осенний_Зарайск_обложка.jpg','обложка','7866×2835 · 5,8 МБ','проверен')}${ppRow('Осенний_Зарайск_001.jpg','разворот 1','7181×2398 · 6,1 МБ','проверен')}${ppRow('Осенний_Зарайск_002.jpg','разворот 2','7181×2398 · 4,9 МБ','проверен')}
 ${unchecked?ppRow('Осенний_Зарайск_007.jpg','разворот 7','7181×2398 · 5,2 МБ','не проверен: не хватило памяти'):ppRow('…','','','')}</table>
 <h2 style="font-size:14px;margin:12px 0 4px">Предупреждения</h2>
 ${warn?'<ul style="margin:0;padding-left:18px"><li>Разворот 3: фото мелкое для печати (142 dpi)</li><li>Разворот 9: текст близко к линии риска</li></ul>':'Предупреждений нет'}
 <h2 style="font-size:14px;margin:12px 0 4px">Что известно о приёме</h2>
 <ul style="margin:0;padding-left:18px"><li>JPG, sRGB, 300 dpi; PDF Фабрика не принимает</li><li>Имена файлов Фабрикой пока не подтверждены</li><li>Лимит размера файла Фабрикой пока не подтверждён</li></ul>
 </div>`;
board('P2','Паспорт заказа','Логика §27','После успешного сохранения JPG на шаге «Запись» появляется блок «Паспорт заказа» и кнопка «Сохранить паспорт»: страница-итог одним файлом .html (формат, файлы с проверкой, предупреждения, что известно о приёме). Лежит рядом с папкой или отдельным файлом, в загрузку не попадает. Экспорт предупреждения не блокируют. Инструкции загрузки на сайте Фабрики нет: шагов в фактах нет.',[
 frame('Итог: папка, предупреждений нет',1440,760,ppDlg({way:'folder'})),
 frame('Итог: ZIP, есть предупреждения',1440,760,ppDlg({way:'zip',warn:2})),
 frame('Паспорт сохранён',1440,760,ppDlg({way:'folder',state:'done'})),
 frame('Ошибка записи паспорта',1440,760,ppDlg({way:'folder',err:'Не удалось записать паспорт: нет места. JPG при этом сохранены'})),
 frame('Итог: часть проверок не выполнена',1440,760,ppDlg({way:'folder',unchecked:1,warn:1})),
 frame('Страница паспорта (файл .html, печать A4)',760,720,blank('<div style="display:flex;justify-content:center;padding:var(--s4)">'+ppPage({warn:true,unchecked:true})+'</div>',760,720),'Страница светлая, самодостаточная: стили внутри, скриптов нет, шрифт системный. Фото, пути на диске и имя пользователя компьютера в неё не попадают.'),
 frame('Страница паспорта: предупреждений нет',760,620,blank('<div style="display:flex;justify-content:center;padding:var(--s4)">'+ppPage({warn:false})+'</div>',760,620)),
 frame('Светлая тема: итог',1440,760,ppDlg({way:'folder',warn:1}).replace('data-theme="dark"','data-theme="light"'))
]);

/* P3: автосборка книги (ЛОГИКА §28) */
const abSeg=(items,sel)=>`<div class="seg" role="group" style="align-self:stretch">${items.map((t,i)=>`<button style="flex:1" aria-pressed="${i===sel}">${t}</button>`).join('')}</div>`;
const abDlg=({way=0,dens=0,day=false,calc='Фото в очереди: 17 · разворотов понадобится: 6 из 16',warns=[],off=false,note})=>blank(dlg('Собрать книгу автоматически',
 `<div class="field"><label>Куда</label>${abSeg(['В пустые развороты','Заново во всю книгу'],way)}<p class="hint" style="margin:0">${note??(way===0?'Раскладка пустых разворотов заменится. Заполненные не трогаем.':'Перед сборкой будет снимок «До автосборки». Фон, поля, зазоры и подписи останутся.')}</p></div>
 <div class="field"><label>Плотность</label>${abSeg(['Просторно','Средне','Плотно'],dens)}<p class="hint" style="margin:0">${['1–2 фото на страницу','2–3 фото на страницу','3–4 фото на страницу'][dens]}. Порядок фото как в ленте.</p></div>
 <div class="field"><label class="check"><input type="checkbox"${day?' checked':''}>Каждый день с новой страницы</label><p class="hint" style="margin:0">Фото разных дней съёмки не окажутся на одной странице. Страниц может понадобиться больше.</p></div>
 <p class="hint" style="margin:0">${calc}</p>${warns.map(w=>`<div class="banner ${w[0]}">${ic(w[0]==='warn'?'warn':'info')}<span class="t">${w[1]}</span></div>`).join('')}`,
 `<button class="btn">Отмена</button><button class="btn primary"${off?' disabled':''}>Собрать</button>`,{wide:true}),1440,760);
const abPg=(cols,rows,tags,w=150,h=100)=>`<div style="display:grid;grid-template-columns:repeat(${cols},1fr);grid-template-rows:repeat(${rows},1fr);gap:3px;width:${w}px;height:${h}px;padding:3px;border:1px solid var(--line)">${tags.map(t=>`<div style="border:1px solid var(--line);display:flex;align-items:center;justify-content:center;font-size:12px">${t}</div>`).join('')}</div>`;
const abEx=(title,pg,cap)=>`<div style="display:flex;flex-direction:column;gap:6px;align-items:flex-start"><b style="font-size:13px">${title}</b>${pg}<span class="hint">${cap}</span></div>`;
board('P3','Автосборка книги','Логика §28','Кнопка «Собрать автоматически» в колонке «Фото» открывает окно: куда класть (в пустые развороты или заново, со снимком), плотность и расчёт до применения. Фото идут в порядке ленты, раскладка по пропорциям каждого фото из равных сеток. Только на компьютере: на планшете и телефоне кнопки нет.',[
 frame('Окно: в пустые развороты, просторно',1440,760,abDlg({})),
 frame('Окно: каждый день с новой страницы',1440,760,abDlg({day:true,calc:'Фото в очереди: 58 · разворотов понадобится: 9 из 16'})),
 frame('Окно: заново, плотно, корешок меняется',1440,760,abDlg({way:1,dens:2,calc:'Фото в очереди: 58 · разворотов понадобится: 19 из 24',warns:[['info','Корешок станет 14 мм, обложка шире на 71 px. Готовую обложку проверьте после сборки']]})),
 frame('Окно: не помещается',1440,760,abDlg({dens:1,calc:'Фото в очереди: 120 · разворотов понадобится: 24 из 24',warns:[['warn','Не поместится: 31 фото (в книге не больше 24 разворотов)'],['info','Пропущено: 2 фото без размера']]})),
 frame('Окно: все фото уже в книге',1440,760,abDlg({calc:'Фото в очереди: 0 · разворотов понадобится: 0 из 16',warns:[['info','Все фото уже в книге. Можно выбрать «Заново во всю книгу»']],off:true})),
 frame('Окно: заново, собирать нечего',1440,760,abDlg({way:1,calc:'Фото в очереди: 0',warns:[['info','Собирать нечего: в ленте только фото с обложки']],off:true})),
 frame('После сборки',1440,900,desktop({banner:bn('ok','Собрано: 6 разворотов, 17 фото',{undo:true}),cur:11,count:16})),
 frame('После сборки: часть не поместилась',1440,900,desktop({banner:bn('warn','Собрано: 24 разворота, 89 фото. Не поместилось: 31. Снимок перед этим не сохранён',{undo:true}),cur:1,count:24})),
 frame('Как выбирается раскладка страницы',1100,300,blank('<div style="display:flex;gap:var(--s4);flex-wrap:wrap;padding:var(--s4)">'+
  abEx('Два вертикальных',abPg(2,1,['в','в']),'Просторно: рядом')+abEx('Горизонтальное',abPg(1,1,['г']),'Просторно: одно')+abEx('Вертикальное и горизонтальное',abPg(2,1,['в','г']),'Просторно: столбцы')+abEx('Три горизонтальных',abPg(1,3,['г','г','г']),'Плотно: строки')+abEx('Четыре',abPg(2,2,['г','г','г','г']),'Плотно: 2×2')+'</div>',1100,300),'Выбирается раскладка с наименьшей потерей кадра: пропорции фото сравниваются с пропорциями ячейки. Порядок фото не меняется.'),
 frame('Светлая тема: окно',1440,760,abDlg({}).replace('data-theme="dark"','data-theme="light"'))
]);

board('P4','Похожие кадры','Логика §29','Третий вариант кнопки сортировки в колонке «Фото»: «Похожие рядом». Кадры серии идут подряд, у первого метка «Серия: N», у всех общая линия снизу. Под итогом строка «Серий: A · кадров в них: B». Ничего не скрывается и не удаляется, лучший кадр не выбирается. Работает и в шторке «Фото» на узком экране, и в режиме «только чтение».',[
 frame('Лента: похожие рядом',1440,900,desktop({railO:{sort:'Похожие рядом',note:'Серий: 2 · кадров в них: 6',items:photoItems({n:12,used:[0,1,4,8],ser:[[3,4,5,6],[9,10]]})}})),
 frame('Лента: похожих нет',1440,900,desktop({railO:{sort:'Похожие рядом',note:'Похожих кадров не нашлось',items:photoItems({n:12,used:[0,1,2,4,5,7,8]})}})),
 frame('Светлая тема: похожие рядом',1440,900,desktop({theme:'light',railO:{sort:'Похожие рядом',note:'Серий: 2 · кадров в них: 6',items:photoItems({n:12,used:[0,1,4,8],ser:[[3,4,5,6],[9,10]]})}})),
 frame('Телефон 390: шторка «Фото», похожие рядом',390,844,app({w:390,h:844,narrow:true,tabAt:0,mainH:`<section class="main" style="padding:var(--s3)"><div style="width:100%">${spread({layout:'three',items:[1,2,3],sel:2})}</div></section>`,filmH:film({count:16,cur:3,cap:2}),overlay:drawer('Фото',nFoto({sort:'Похожие рядом',ser:[[1,2,3],[6,7]],note:'Серий: 2 · кадров в них: 5',used:[0,1,5]}))})),
 frame('Как собирается серия',1100,260,blank('<div style="display:flex;gap:var(--s4);flex-wrap:wrap;padding:var(--s4);align-items:flex-start"><div style="max-width:300px"><b>Похожи, если</b><p class="hint" style="margin:4px 0 0">расстояние между отпечатками не больше 10 из 64 и пропорции кадров различаются не больше чем на 15%</p></div><div style="max-width:300px"><b>Серия</b><p class="hint" style="margin:4px 0 0">два кадра и больше; сравнение с первым кадром серии, не цепочкой: медленная смена света не склеит всё подряд</p></div><div style="max-width:300px"><b>Порядок</b><p class="hint" style="margin:4px 0 0">по дате; серия встаёт на место своего самого раннего кадра, одиночные остаются на местах</p></div></div>',1100,260),'Отпечаток считается в браузере из миниатюры, хранится только в памяти страницы, в файл проекта и паспорт не попадает.')
]);

board('T1','Подпись с датой съёмки','Логика §31','В панели «Фото» у выбранной ячейки раздел «Подпись»: «С датой съёмки · 14 октября 2026» и «Пустая подпись» (то, что делает кнопка на плашке). Дата берётся из снимка (EXIF, «дата съёмки»), а не из даты файла. Подпись — обычный текст на развороте: правится, двигается и отменяется как любой другой. Если даты в снимке нет, кнопка отключена и сказано почему. На телефоне подписей нет (как кнопки «Подпись» на плашке).',[
 frame('Ячейка выбрана: раздел «Подпись»',1440,900,desktop({sel:2,pillAt:[75,50],tab:'f',body:bodyFoto({}),hover:undefined,q:{2:['mid','187 dpi']}})),
 frame('После нажатия: подпись внизу ячейки',1440,900,desktop({sel:2,tab:'t',hover:undefined,items:[1,2,3],layout:'three',body:bodyText(),extra:txt(SW/2+4,SH-16,SW/2-8,12,'14 октября 2026','Jost',4.94,'sel','color:#fff;text-align:center')})),
 frame('В снимке нет даты',1440,900,desktop({sel:2,pillAt:[75,50],tab:'f',body:bodyFoto({date:null}),hover:undefined,q:{2:['mid','187 dpi']}})),
 frame('Светлая тема',1440,900,desktop({theme:'light',sel:2,pillAt:[75,50],tab:'f',body:bodyFoto({}),hover:undefined,q:{2:['mid','187 dpi']}})),
 frame('Как читается дата',900,300,blank('<div style="padding:var(--s4);display:grid;grid-template-columns:max-content 1fr;gap:var(--s2) var(--s4);align-items:center"><b>В снимке</b><b>Подпись</b><span>2026:10:14 15:32:07</span><span>14 октября 2026</span><span>нет блока EXIF (PNG, снимок экрана)</span><span>кнопка отключена</span><span>0000:00:00 00:00:00</span><span>кнопка отключена</span><span>год раньше 1995 или позже завтрашнего</span><span>кнопка отключена: часы камеры сбились</span><span>только дата файла</span><span>не используется: после копирования она неверна</span></div>'))
]);

const saveLayoutDlg=(err='')=>dlg('Сохранить раскладку','<label class="lbl" for="ln">Название</label><input class="inp" id="ln" value="Моя раскладка 3" maxlength="24" style="width:100%">'+(err?`<span class="hint" style="color:var(--bad)">${err}</span>`:'<span class="hint">До 24 символов. Фото и тексты не сохраняются, только форма сетки</span>'),'<button class="btn">Отмена</button><button class="btn primary">Сохранить</button>');
board('T2','Свои раскладки','Логика §32','Удачную сетку разворота можно сохранить под названием и ставить на другие развороты и в другие книги. В разделе «Раскладка» после готовых идут «Мои раскладки»: такая же карточка со схемой, крестик удаляет, кнопка «Сохранить эту раскладку» открывает окно с названием. Сохраняется только форма сетки, без фото, текстов, полей и зазоров; хранится в браузере на этом компьютере, в файл книги не попадает. Не больше 12. Раскладка через сгиб в режиме «по страницам» недоступна, как «Панорама».',[
 frame('Раздел «Раскладка»: готовые и мои',296,720,side(720,{sel:'r',body:bodyLayoutMy({sel:'a'})})),
 frame('Режим «по страницам»: раскладка через сгиб отключена',296,720,side(720,{sel:'r',body:bodyLayoutMy({pages:true})})),
 frame('Лимит 12',296,720,side(720,{sel:'r',body:bodyLayoutMy({full:true})})),
 frame('Окно «Сохранить раскладку»',900,420,blank(saveLayoutDlg(),900,420).replace('width:1440px;height:900px','width:900px;height:420px')),
 frame('Название занято',900,420,blank(saveLayoutDlg('Такое название уже есть'),900,420).replace('width:1440px;height:900px','width:900px;height:420px')),
 frame('Светлая тема',296,720,side(720,{sel:'r',body:bodyLayoutMy({sel:'a'})}).replace('data-theme="dark"','data-theme="light"')),
 frame('Телефон 390: карточки и кнопка',390,844,side(844,{sel:'r',body:bodyLayoutMy({sel:'a'})}).replace('width:296px','width:390px'))
]);

const darkList=(rows)=>'<ul class="list">'+rows.map(([c,t])=>`<li>${lvb(c)}<span class="tx">${t}</span>${ic('chev').replace('M6 9l6 6 6-6','M9 6l6 6-6 6')}</li>`).join('')+'</ul>';
const darkDlg=(rows,checked=false)=>dlg('Сохранить: для печати',steps(1)+darkList(rows)+`<div class="check"><input type="checkbox"${checked?' checked':''}> Я просмотрел список</div>`,`<button class="btn">Назад</button><button class="btn primary${checked?'':' disabled'}"${checked?'':' aria-disabled="true"'}>Далее</button>`,{wide:true});
const W12='Очень тёмное фото: на бумаге тени могут слиться: разворот 3, ячейка 2';
const darkDemo=()=>{
 const shape=(l,t,w,h,p)=>`<i style="position:absolute;left:${l}%;top:${t}%;width:${w}%;height:${h}%;border-radius:var(--r2,6px);background:color-mix(in srgb,var(--text) ${p}%,var(--bg))"></i>`;
 const box=(cap,shapes)=>`<figure style="margin:0;display:flex;flex-direction:column;gap:var(--s2,8px);flex:1"><div style="position:relative;height:200px;border:1px solid var(--border);background:var(--bg)">${shapes}</div><figcaption style="color:var(--text-muted)">${cap}</figcaption></figure>`;
 return `<div style="display:flex;gap:var(--s4,16px)">${box('На экране: детали в тенях видны',shape(10,15,35,60,9)+shape(55,30,30,45,6)+shape(20,70,60,15,12))}${box('На бумаге: тени слились в чёрное',shape(10,15,35,60,0)+shape(55,30,30,45,0)+shape(20,70,60,15,0))}</div><p class="hint" style="margin:var(--s3,12px) 0 0">Схема: показывает, что именно теряется. Само фото приложение не меняет.</p>`;
};
board('T3','Темно для печати (W12)','Логика §33, §9','Новое предупреждение в проверках перед печатью: очень тёмное фото (не меньше 50 % почти чёрных пикселей) может слиться в чёрное на бумаге. Строка на каждую ячейку, ведёт к ячейке, сохранение не блокирует (нужен флажок «Я просмотрел список»). Фото не осветляется и не меняется. Подсчёт один раз по миниатюре, в файле книги ничего не хранится.',[
 frame('Шаг 2. Проблемы: одно предупреждение',1440,720,blank(darkDlg([['w',W12]]),1440,720)),
 frame('Шаг 2. Среди других предупреждений, флажок отмечен',1440,720,blank(darkDlg([['w','Пустая ячейка: разворот 5, ячейка 3'],['w',W12],['w','Очень тёмное фото: на бумаге тени могут слиться: разворот 8, ячейка 1'],['w','Очень тёмное фото: на бумаге тени могут слиться: обложка']],true),1440,720)),
 frame('Что теряется на бумаге (схема)',900,420,plain(900,420,darkDemo())),
 frame('Светлая тема',1440,720,blank(darkDlg([['w',W12]]),1440,720).replace('data-theme="dark"','data-theme="light"')),
 frame('Телефон 390: шаг «Проблемы»',390,844,app({w:390,h:844,narrow:true,tabAt:0,mainH:'<section class="main"></section>',filmH:'',overlay:darkDlg([['w',W12]])}))
]);

/* ---------- §38: масштаб блоков экрана и «Одна на разворот» ---------- */
const sized=(html,vars)=>html.replace('style="width:',`style="${vars};width:`);
const edgeLine=(css,label)=>`<i style="position:absolute;${css};background:var(--accent);z-index:6;pointer-events:none"></i>${label?`<span class="hint"${tip('resize-edge')} style="position:absolute;${label[0]};z-index:7;background:var(--surface);border:1px solid var(--accent);border-radius:var(--r2,6px);padding:2px 8px;color:var(--text)">${label[1]}</span>`:''}`;
const addOver=(html,over)=>{const i=html.lastIndexOf('</div>');return html.slice(0,i)+over+html.slice(i)};
const fullD=(o={})=>desktop({layout:'full',items:[1],cur:3,...o});
const W13='Фото на весь разворот (разворот 5): лица и текст на самой линии сгиба могут уйти в сшив. Если так задумано — отметьте «осознанно»';
const w13Dlg=(rows)=>dlg('Сохранить: для печати',steps(1)+darkList(rows)+`<div class="check"><input type="checkbox"> Я просмотрел список</div>`,`<button class="btn">Назад</button><button class="btn primary disabled" aria-disabled="true">Далее</button>`,{wide:true});
const foldProps=(aware)=>`<span class="lbl">Фото через сгиб</span><p class="hint" style="margin:0">Фото лежит на обеих страницах. Линия сгиба пройдёт по картинке.</p><label class="check"${tip('photo-aware')}><input type="checkbox"${aware?' checked':''}>Осознанно на сгибе</label>`;
board('T4','Масштаб блоков и «Одна на разворот»','Логика §38','Две независимые части. Масштаб: левая панель, правая панель и лента меняются перетаскиванием за край (у каждого свои пределы), двойной щелчок по краю возвращает размер по умолчанию, размер хранится в браузере; на ширине ≤1040 краёв нет. «Одна на разворот»: раскладка «Панорама» разворота переименована (у обложки остаётся «Панорама»); новый совет W13 про фото на линии сгиба, снимается отметкой «Осознанно на сгибе».',[
 frame('Размеры по умолчанию: 296 · 256 · 122 px',1440,900,fullD()),
 frame('Левая шире, лента выше (380 · 256 · 180 px)',1440,900,sized(fullD(),'--panel-w:380px;--film-h:180px')),
 frame('Тянем левый край: линия и размер',1440,900,addOver(sized(fullD(),'--panel-w:340px'),edgeLine('left:352px;top:52px;bottom:150px;width:3px',['left:362px;top:300px','340 px']))),
 frame('Упёрлись в предел: минимум 240 px',1440,900,addOver(sized(fullD(),'--panel-w:240px'),edgeLine('left:252px;top:52px;bottom:150px;width:3px',['left:262px;top:300px','Минимум 240 px']))),
 frame('Тянем верхний край ленты',1440,900,addOver(sized(fullD(),'--film-h:200px'),edgeLine('left:12px;right:12px;top:690px;height:3px',['left:640px;top:660px','200 px']))),
 frame('Светлая тема, правая шире (256 → 340 px)',1440,900,sized(fullD({theme:'light'}),'--props-w:340px')),
 frame('Совет W13 в проверках перед печатью',1440,720,blank(w13Dlg([['w',W13]]),1440,720)),
 frame('Ячейка через сгиб выбрана: флажок «Осознанно на сгибе»',1440,900,fullD({tab:'c',sel:'c1',body:foldProps(false)})),
 frame('Отмечено «осознанно»: совет снят',1440,900,fullD({tab:'c',sel:'c1',body:foldProps(true)})),
 frame('Телефон 390: краёв нет, размеры по умолчанию',390,844,app({w:390,h:844,narrow:true,tabAt:1,mainH:'<section class="main"></section>',filmH:''}))
]);

const kbd=(...a)=>a.map(k=>`<kbd>${k}</kbd>`).join('+');
const keysBody=(mac=false)=>{
 const C=mac?'⌘':'Ctrl',A=mac?'⌥':'Alt';
 const g=(t,rows)=>`<section class="keys-g"><h4>${t}</h4><dl>${rows.map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></section>`;
 return g('Книга',[[kbd(C,'S'),'Сохранить в файл'],[kbd(C,'Z'),'Отменить'],[kbd(C,'Y')+' или '+kbd(C,'Shift','Z'),'Повторить'],[kbd(C,'D'),'Дублировать разворот']])
  +g('Развороты',[[kbd('←')+' '+kbd('→'),'Предыдущий и следующий разворот, пока ничего не выбрано'],[kbd('F'),'Только холст: убрать панели и ленту (на ширине больше 1040); повтор возвращает'],[kbd(A,'←')+' '+kbd(A,'→'),'Сдвинуть разворот в ленте (фокус на его миниатюре)']])
  +g('Выбранная ячейка или текст',[[kbd('Enter'),'Ячейка: кадрирование. Текст: правка'],[kbd('Delete'),'Убрать фото из ячейки или удалить текст'],[kbd('←')+' '+kbd('↑')+' '+kbd('→')+' '+kbd('↓'),'Сдвинуть текст; с Shift шаг в 5 раз больше'],[kbd('Esc'),'Снять выделение']])
  +g('Окна',[[kbd('Esc'),'Закрыть окно, шторку или предпросмотр'],[kbd('Tab')+' или '+kbd('Shift','Tab'),'Следующий элемент или предыдущий'],[kbd('?'),'Открыть это окно']]);
};
/* Q1 */
const clrA={temp:18,tint:-6,exp:14,con:20,hi:-35,sh:30,wh:-10,bl:-15,sat:12,vib:25,tsh:-20,thi:15,cla:30,vig:-25};
const clrSep={con:10,bl:15,tsh:50,thi:40,bw:1};
const tintMark='<i class="tint-a" hidden></i>';
const PH_NOTE='Правка цвета хранится в книге. Исходный файл фото не меняется';
const clrT=(rows,hd=['Ползунок','Диапазон, шаг','Что меняет'])=>`<table style="border-collapse:collapse;width:100%;font-size:var(--fs-md)"><thead><tr style="text-align:left;color:var(--text-muted)">${hd.map(h=>`<th style="padding:6px 8px">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr style="border-top:1px solid var(--line)">${r.map(c=>`<td style="padding:6px 8px;vertical-align:top">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
board('Q1','Цветокоррекция фото','Логика §40','В панели «Фото» у выбранной ячейки появляется блок «Цвет» (после «Кадра»): гистограмма, кнопки «Скрыть / Показать» (правки) и «Сбросить» (все правки цвета), плитки «Стили» с «Авто» и три вкладки «Свет | Цвет | Эффекты» (14 ползунков и кнопка «Чёрно-белое»). Ноль посередине, у каждого ползунка свой «Сбросить» и значение справа; у вкладки счётчик правок. Правка относится к фото целиком и действует на все места, где оно стоит в книге. Исходный файл не меняется.',[
 frame('Без правок',1440,900,desktop({sel:2,tab:'f',body:bodyFoto({color:{},kadr:false,zoom:100}),q:{2:['mid','187 dpi']}})),
 frame('С правками (изменено: 14), вкладка «Свет»',1440,900,desktop({sel:2,tab:'f',body:bodyFoto({color:clrA,kadr:false,zoom:100,used:'Это фото в книге 2 раза: правка цвета действует на оба места'}),q:{2:['mid','187 dpi']},extra:tintMark})),
 frame('Нажато «Скрыть»: показан оригинал',1440,900,desktop({sel:2,tab:'f',body:bodyFoto({color:{...clrA,_orig:true},kadr:false,zoom:100}),q:{2:['mid','187 dpi']},extra:`<div class="pillbar" style="left:75%;top:50%;transform:translate(-50%,calc(-100% - 8px))">Показан оригинал без правок</div>`})),
 frame('Ошибка обработки',1440,900,desktop({sel:2,tab:'f',body:bodyFoto({color:{...clrA,_err:'Не удалось обработать фото: не хватило памяти. Правки сохранены, но на экране фото без цвета. Закройте лишние вкладки и выберите фото заново'},kadr:false,zoom:100}),q:{2:['mid','187 dpi']}})),
 frame('Вкладка «Цвет»: стиль «Сепия», чёрно-белое',1440,900,desktop({sel:2,tab:'f',body:bodyFoto({color:{...clrSep,_tab:'color',_style:'Сепия'},kadr:false,zoom:100}),q:{2:['mid','187 dpi']},extra:tintMark})),
 frame('Вкладка «Эффекты»: чёткость и виньетка',1440,900,desktop({sel:2,tab:'f',body:bodyFoto({color:{...clrA,_tab:'fx'},kadr:false,zoom:100}),q:{2:['mid','187 dpi']},extra:tintMark})),
 frame('Ячейка не выбрана: блока нет',1440,720,desktop({tab:'f',body:`<div class="empty-state">${ic('image')}<b>Выберите ячейку с фото</b><span>Здесь появятся кадр, цвет, поворот и качество</span></div>`})),
 frame('Светлая тема',1440,900,desktop({theme:'light',sel:2,tab:'f',body:bodyFoto({color:clrA,kadr:false,zoom:100}),q:{2:['mid','187 dpi']},extra:tintMark})),
 frame('Телефон 390: шторка «Фото»',390,844,app({w:390,h:844,narrow:true,tabAt:0,mainH:`<section class="main" style="padding:var(--s3)"><div style="width:100%">${spread({layout:'three',items:[1,2,3],sel:2,extra:tintMark})}</div></section>`,filmH:film({count:16,cur:3,cap:2}),overlay:drawer('Фото',bodyFoto({color:clrA,kadr:false,zoom:100}))})),
 frame('Что делает каждый ползунок',1100,700,plain(1100,700,clrT([
  ['Температура','−100…+100, шаг 1','Сдвиг баланса белого: влево холоднее (синий), вправо теплее (жёлтый)'],
  ['Оттенок','−100…+100, шаг 1','Сдвиг зелёный ↔ розовый. Убирает налёт от ламп'],
  ['Экспозиция','−2,00…+2,00 ступени, шаг 0,02 (на ползунке −100…+100)','Общая яркость, как смена выдержки на ступень'],
  ['Контраст','−100…+100, шаг 1','Растягивает или сжимает тона вокруг середины'],
  ['Света','−100…+100, шаг 1','Только яркая часть: влево приглушает светлые тона. Выбитое в чистый белый вернуть нельзя'],
  ['Тени','−100…+100, шаг 1','Только тёмная часть: вправо открывает детали'],
  ['Насыщенность','−100…+100, шаг 1','Все цвета одинаково; −100 даёт чёрно-белое'],
  ['Красочность','−100…+100, шаг 1','Больше действует на тусклые цвета, тона кожи берегёт'],
  ['Белые','−100…+100, шаг 1','Самая светлая точка: вправо чище и ярче белое, влево приглушить'],
  ['Чёрные','−100…+100, шаг 1','Самая тёмная точка: влево глубже и плотнее, вправо матовый чёрный'],
  ['Тон теней, Тон светов','−100…+100, шаг 1','Оттенок тёмных и светлых мест отдельно: вправо тёплый, влево холодный'],
  ['Чёрно-белое','кнопка, 0 или 1','Убирает цвет; тон теней и светов после этого даёт сепию и другие оттенки'],
  ['Чёткость','−100…+100, шаг 1','Рельеф средних деталей: вправо резче, влево мягче'],
  ['Виньетка','−100…+100, шаг 1','Края кадра: влево темнее, вправо светлее. Считается по кадру ячейки'],
  ['Стиль (8 готовых + свои пресеты) и «Авто»','выпадающий список и кнопка','Стиль или пресет заменяет все значения (один шаг «Отменить»). «Авто» задаёт только экспозицию, белые и чёрные']]))),
]);

/* Q2 */
const PRS=['Золотой час','Мягкая кожа','Холодный север'];
const PRS20=[...PRS,'Пляж','Лес','Вечер','Ч/Б зерно','Свадьба','Зима','Лето','Портрет 1','Портрет 2','Улица','Кафе','Горы','Море','Тёплый свет','Сумерки','Осень','Тёплый вечер на даче у б'];
const scr=(h,n=300)=>`<div style="margin-top:-${n}px">${h}</div>`;   /* панель прокручена до блока «Цвет» */
const q2b=(color,o={})=>desktop({sel:2,tab:'f',body:scr(bodyFoto({color,kadr:false,zoom:100})),q:{2:['mid','187 dpi']},extra:tintMark,...o});
const q2=(extra={},o={})=>q2b({...clrA,...extra},o);
const dlgBoard=(html,h=520)=>blank(html,900,h).replace('width:1440px;height:900px',`width:900px;height:${h}px`);
const sortDd=(open)=>plain(340,open?250:120,`<div class="field" style="margin-bottom:8px"><span class="lbl">Сортировка</span></div><div style="position:relative">${ddown({label:'Сортировка фото',val:'По дате съёмки',open,list:['По дате съёмки','По имени','Похожие рядом'].map((t,i)=>ddOpt(t,{on:i===0,tk:'chip-sort'})).join('')})}</div>`);
const setPresets=(list)=>dlgBoard(dlg('Настройки',`<div class="field"><span class="lbl">Пресеты цвета · ${list.length} из 20</span></div><span class="hint">Здесь пресеты переименовывают, заменяют текущими значениями фото, удаляют и расставляют по порядку. Применяют их в панели «Фото», блок «Цвет»</span><ul class="list">${list.map(([t,k])=>`<li><span class="tx"><b>${t}</b><br><span class="hint">${k} значений</span></span><button class="btn">Переименовать</button><button class="btn">Заменить значениями фото</button><button class="btn danger" aria-label="Удалить пресет «${t}»">${ic('trash')}</button></li>`).join('')}</ul>`,'<button class="btn primary">Готово</button>',{wide:true}),520);
board('Q2','Стиль и свои пресеты цвета','Логика §46, §47','Готовые стили и свои пресеты собраны в один выпадающий список «Стиль» в блоке «Цвет»: вместо девяти плиток, которые занимали три строки и росли с каждым пресетом, одна строка с названием выбранного. В списке: «Готовые» (8), «Мои пресеты · N из 20» (у каждого крестик «удалить») и пункт «Сохранить как пресет…». «Авто» остаётся кнопкой рядом. Выбор заменяет все значения цвета (один шаг «Отменить»). Пресет хранит только числа цвета, живёт в браузере (до 20), в файл книги не попадает. Переименование, замена значений и порядок: в меню «Настройки» (следующая задача), показано набросками.',[
 frame('Список закрыт: правки не совпадают ни с чем',1440,900,q2({_presets:[]})),
 frame('Список открыт: готовые и три пресета, один выбран',1440,900,q2({_presets:PRS,_pon:'Золотой час',_dd:true})),
 frame('Список закрыт: выбран готовый стиль',1440,900,q2({_presets:PRS,_style:'Тёплый'})),
 frame('У фото нет правок: «Сохранить» неактивно',1440,900,q2b({_presets:PRS,_dd:true},{})),
 frame('Лимит 20: список прокручивается, длинное название обрезано',1440,900,q2({_presets:PRS20,_pfull:true,_pon:'Тёплый вечер на даче у б',_dd:true})),
 frame('Окно «Сохранить как пресет»',900,520,dlgBoard(savePresetDlg())),
 frame('Название занято',900,520,dlgBoard(savePresetDlg('Такое название уже есть','Золотой час'))),
 frame('Такой набор уже есть',900,520,dlgBoard(savePresetDlg('Такой набор уже есть: «Мягкая кожа»'))),
 frame('Сообщение после удаления',1440,900,q2({_presets:PRS.slice(0,2)},{banner:bn('info','Пресет «Холодный север» удалён · Вернуть')})),
 frame('Браузер не даёт сохранить',1440,900,q2({_presets:PRS,_err:'Браузер не даёт сохранить пресет. Он пока живёт только в этом окне'})),
 frame('Светлая тема, список открыт',1440,900,q2({_presets:PRS,_pon:'Мягкая кожа',_dd:true},{theme:'light'})),
 frame('Телефон 390: шторка «Фото», список открыт',390,844,app({w:390,h:844,narrow:true,tabAt:0,mainH:`<section class="main" style="padding:var(--s3)"><div style="width:100%">${spread({layout:'three',items:[1,2,3],sel:2,extra:tintMark})}</div></section>`,filmH:film({count:16,cur:3,cap:2}),overlay:drawer('Фото',scr(bodyFoto({color:{...clrA,_presets:PRS,_pon:'Золотой час',_dd:true},kadr:false,zoom:100}),400))})),
 frame('Куда ещё: «Сортировка фото» вместо кнопки, что листает по кругу',340,250,sortDd(true)),
 frame('Набросок для «Настроек»: раздел «Пресеты цвета»',900,520,setPresets([['Золотой час',8],['Мягкая кожа',6],['Холодный север',7]])),
]);

/* Q3: меню «Настройки» (ЛОГИКА §48) */
const SET_PR=[['Золотой час',8,'Экспозиция +0,28, Контраст +20, Света −35'],['Мягкая кожа',6,'Контраст −10, Ясность −15, Тени +20'],['Холодный север',7,'Температура −25, Оттенок +5, Насыщ. −10']];
const setSeg=(a)=>{const at={0:0,1:1,view:2,2:3,3:4}[a];return `<div class="seg" role="group" aria-label="Раздел настроек">${['Пресеты цвета','Проверка книги','Вид','Хранилища','О приложении'].map((t,i)=>`<button aria-pressed="${at===i}">${t}</button>`).join('')}</div>`;};
// Раздел «Вид» (ЛОГИКА §60.6): размер интерфейса
const setView=({cur='auto',now='Сейчас обычный размер'}={})=>`${setSeg('view')}<div class="field"><span class="lbl" style="font-size:var(--fs-sm);color:var(--text)"${tip('set-size')}>Размер интерфейса</span></div><div class="seg" role="group" aria-label="Размер интерфейса" style="align-self:stretch">${[['auto','Авто'],['large','Крупный'],['tv','ТВ']].map(([v,t])=>`<button style="flex:1" aria-pressed="${cur===v}">${t}</button>`).join('')}</div><span class="hint">«Авто» растит интерфейс на больших мониторах и 4K. «Крупный» — ещё на четверть. «ТВ» — в полтора раза, крупные кнопки и толстая рамка фокуса. Подключили телевизор? Выберите «ТВ»</span><span class="hint" role="status">${now}</span>`;
const setAbout=({mac=false,phone=false,busy=false,ask=null}={})=>`${setSeg(3)}
 ${phone?'':`<div class="field"><span class="lbl" style="font-size:var(--fs-sm);color:var(--text)">Горячие клавиши</span></div><div class="keys" style="max-height:340px;overflow:auto;padding-right:var(--s2)">${keysBody(mac)}</div>`}
 <div class="storrow">${ic('book')}<div class="tx"><b>Инструкция</b><small>Все возможности с картинками. Откроется в новой вкладке</small></div><button class="btn"${tip('help')}>Открыть</button></div>
 ${ask===null?'':helpAskRow(ask)}
 <div class="storrow">${ic('q')}<div class="tx"><b>Обучение</b><small>Короткий показ: где что лежит. Книга при этом не меняется</small></div><button class="btn"${busy?' aria-disabled="true"':''}${tip('tour')}>Показать заново</button></div>
 <div class="storrow">${ic('info')}<div class="tx"><b>Версия ${VER}</b><small>Что изменилось в каждой версии</small></div><button class="btn"${tip('version')}>Что нового</button></div>`;
const setBn=(kind,t,act)=>`<div class="banner ${kind}" role="status">${ic(kind==='ok'?'check':kind==='bad'?'warn':'info')}<span class="t">${t}</span>${act?`<button class="btn">${act}</button>`:''}</div>`;
const setRow=(r,{i,n,ro=false,src=true,edit=false,err='',phone=false})=>{
 const off=(c)=>c?' aria-disabled="true"':'';
 if(edit)return `<li style="flex-wrap:wrap"><span class="tx"><input class="inp${err?' err':''}" value="${r[0]}" maxlength="24" aria-label="Название пресета" style="width:100%"${err?' aria-invalid="true"':''}><span class="hint${err?' err':''}">${err||'До 24 знаков. Enter сохраняет, Esc отменяет'}</span></span><button class="btn primary">Сохранить</button><button class="btn">Отмена</button></li>`;
 const acts=`<button class="btn icon ghost" aria-label="Выше"${tip('set-up')}${off(ro||i===0)}>${ic('up')}</button><button class="btn icon ghost" aria-label="Ниже"${tip('set-down')}${off(ro||i===n-1)}>${ic('chev')}</button><button class="btn"${tip('set-rename')}${off(ro)}>Переименовать</button><button class="btn"${tip('set-replace')}${off(ro||!src)}>Заменить значениями фото</button><button class="btn danger icon" aria-label="Удалить пресет «${r[0]}»"${tip('preset-del')}${off(ro)}>${ic('trash')}</button>`;
 return `<li${phone?' style="flex-wrap:wrap"':''}><span class="tx"><b>${r[0]}</b><br><span class="hint" style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${r[1]} значений · ${r[2]}</span></span>${phone?`<div class="row" style="flex-basis:100%;flex-wrap:wrap">${acts}</div>`:acts}</li>`;
};
const setPr=({list=SET_PR,src='IMG_2041 · разворот 3, ячейка 2',ro=false,edit=-1,err='',keep=false,top='',res='',phone=false}={})=>{
 const srcLine=ro?'Книга только для чтения: пресеты не меняются':src?`Источник для «Заменить значениями фото»: ${src}`:'Выберите в книге фото с правками цвета, чтобы заменить им пресет';
 const rows=list.length?`<ul class="list">${list.map((r,i)=>setRow(r,{i,n:list.length,ro,src:!!src,edit:i===edit,err,phone})).join('')}</ul>`:`<div class="banner info">${ic('info')}<span class="t">Своих пресетов пока нет. Настройте цвет у фото и сохраните его в блоке «Цвет»: «Стиль» → «Сохранить как пресет…»</span></div>`;
 return `${setSeg(0)}${top}<span class="hint">${srcLine}</span><div class="field"><span class="lbl">Мои пресеты · ${list.length} из 20</span></div>${rows}<div class="row" style="flex-wrap:wrap"><button class="btn"${tip('set-export')}${list.length?'':' aria-disabled="true"'}>${ic('download')}Сохранить в файл</button><button class="btn"${tip('set-import')}${ro?' aria-disabled="true"':''}>${ic('folder')}Загрузить из файла</button></div>${res?`<span class="hint" role="status">${res}</span>`:''}<label class="check"${tip('set-keep')}><input type="checkbox"${keep?' checked':''}>При применении пресета не менять экспозицию и баланс белого</label><span class="hint">Экспозиция, температура и оттенок остаются как были: они зависят от конкретного кадра. Готовых стилей это не касается</span>`;
};
const setNum=(label,v,hint,err='')=>`<div class="field"><label>${label}</label><div class="row"><input class="inp${err?' err':''}" inputmode="numeric" value="${v}" style="width:88px"${err?' aria-invalid="true"':''} aria-label="${label}"><span class="hint">${hint}</span></div>${err?`<span class="hint err" role="alert">${err}</span>`:''}</div>`;
const setCk=({dark=20,share=50,good=200,med=150,blur=100,e={}}={})=>`${setSeg(1)}<div class="field"><span class="lbl" style="font-size:var(--fs-sm);color:var(--text)"${tip('set-dark')}>Темно для печати</span></div>${setNum('Почти чёрным считается пиксель с яркостью не больше',dark,'из 255 · по умолчанию 20 · допустимо 5…60',e.dark)}${setNum('Предупреждать, если таких пикселей не меньше, %',share,'по умолчанию 50 · допустимо 10…90, шаг 5',e.share)}<div class="field"><span class="lbl" style="font-size:var(--fs-sm);color:var(--text)"${tip('set-dpi')}>Качество фото, dpi</span></div>${setNum('«Хорошо» от',good,'по умолчанию 200 · допустимо 150…300, шаг 10',e.good)}${setNum('«Среднее» от',med,'по умолчанию 150 · от 100, меньше «Хорошо» минимум на 10',e.med)}${setNum('Ниже — заметно размыто',blur,'по умолчанию 100 · от 50, меньше «Среднее» минимум на 10',e.blur)}<span class="hint">Стандартные значения подобраны для печати Фабрики. Меняйте после пробной печати: проверка книги будет считаться по вашим числам. В файл книги числа не пишутся: на другом компьютере предупреждения могут отличаться</span><div class="row"><button class="btn"${tip('set-reset')}>Вернуть по умолчанию</button></div>`;
const setDlg=(body,{h=700,theme='dark',foot='<button class="btn primary">Готово</button>'}={})=>dlgBoard(dlg('Настройки',body,foot,{wide:true}),h).replace(/data-theme="dark"/g,`data-theme="${theme}"`);
const setPhone=(body,tab=3)=>app({w:390,h:844,narrow:true,tabAt:tab,mainH:`<section class="main" style="padding:var(--s3)"><div style="width:100%">${spread({layout:'three',items:[1,2,3],sel:2})}</div></section>`,filmH:film({count:16,cur:3,cap:2}),overlay:drawer('Настройки',`<div style="display:flex;flex-direction:column;gap:var(--s3);padding:0 var(--s4) var(--s3)">${body}</div>`)});
board('Q3','Меню «Настройки»','Логика §48','Окно для того, что относится к человеку и компьютеру, а не к книге: в файл книги не попадает, хранится в браузере. Вход: значок «Настройки» в шапке слева от «?» (на телефоне кнопка в «Книга»). Изменения действуют сразу, кнопки «Сохранить» нет, есть «Готово». Два раздела. «Пресеты цвета»: переименовать, заменить значениями выбранного фото, порядок кнопками ↑ ↓, удалить (с «Вернуть»), перенос файлом (загрузка только добавляет), флажок «не менять экспозицию и баланс белого». «Проверка книги»: порог «Темно для печати» (яркость пикселя и доля) и границы качества фото в dpi, с проверкой порядка. Пороги в книгу не записываются.',[
 frame('Вход: значок «Настройки» в шапке',1440,900,desktop({sel:1,tab:'f',body:bodyFoto({kadr:false,zoom:100}),q:{1:['good','280 dpi']}})),
 frame('Пресеты цвета: три пресета, фото выбрано',900,700,setDlg(setPr())),
 frame('Переименование: название занято',900,700,setDlg(setPr({edit:1,err:'Такое название уже есть'}))),
 frame('Фото в книге не выбрано: «Заменить» неактивна',900,700,setDlg(setPr({src:''}))),
 frame('После замены: «Вернуть»',900,700,setDlg(setPr({top:setBn('ok','Пресет «Мягкая кожа» заменён значениями фото · Вернуть','Вернуть')}))),
 frame('Загрузка файла: добавлено 3, пропущено 2',900,700,setDlg(setPr({list:[...SET_PR,['Вечер',5,'Экспозиция −0,20, Тёплые тона +12'],['Лес',6,'Насыщ. +8, Зелёные +10'],['Зима',4,'Температура −12, Контраст +10']],res:'Добавлено 3, пропущено 2: название занято 1, такой набор уже есть 1'}))),
 frame('Файл не годится',900,700,setDlg(setPr({top:setBn('bad','Это не файл пресетов. Ничего не добавлено')}))),
 frame('Своих пресетов пока нет',900,700,setDlg(setPr({list:[],src:''}))),
 frame('Книга только для чтения: правки пресетов недоступны',900,700,setDlg(setPr({ro:true}))),
 frame('Флажок включён',900,700,setDlg(setPr({keep:true}))),
 frame('Проверка книги: значения по умолчанию',900,820,setDlg(setCk(),{h:820})),
 frame('Проверка книги: ошибки ввода',900,820,setDlg(setCk({dark:80,share:57,good:200,med:195,blur:100,e:{dark:'Введите целое число от 5 до 60',share:'Доля кратна 5: 50, 55, 60…',med:'«Среднее» должно быть меньше «Хорошо» минимум на 10'}}),{h:820})),
 frame('Браузер не даёт сохранить настройки',900,700,setDlg(setPr({top:setBn('bad','Браузер не даёт сохранить настройки. Они действуют только в этом окне')}))),
 frame('Светлая тема: пресеты',900,700,setDlg(setPr(),{theme:'light'})),
 frame('Телефон 390: кнопка «Настройки» в «Книга»',390,844,tourPhone(drawer('Книга',nKniga()+`<div style="display:flex;flex-direction:column;gap:var(--s3);padding:0 var(--s4) var(--s3)"><button class="btn">${ic('settings')}Настройки</button><button class="btn">${ic('q')}Показать обучение</button></div>`),3)),
 frame('Телефон 390: «Настройки», пресеты',390,844,setPhone(setPr({phone:true}))),
 frame('Телефон 390: «Настройки», проверка книги',390,844,setPhone(setCk())),
 frame('Вид: размер интерфейса «Авто»',900,520,setDlg(setView(),{h:520})),
 frame('Вид: «ТВ», интерфейс увеличен в 1,5 раза',900,520,setDlg(setView({cur:'tv',now:'Сейчас интерфейс увеличен в 1,5 раза от обычного'}),{h:520})),
 frame('Вид: окно уже 1040 px, «Крупный» не применяется',900,520,setDlg(setView({cur:'large',now:'Окно уже 1040 px: размер «Крупный» и «ТВ» здесь не применяется'}),{h:520})),
 frame('О приложении: клавиши, обучение, версия (п.8, §54.8)',900,820,setDlg(setAbout(),{h:820})),
 frame('О приложении: обучение недоступно, пока идёт загрузка',900,820,setDlg(setAbout({busy:true}),{h:820})),
 frame('О приложении, Mac: ⌘ и ⌥',900,820,setDlg(setAbout({mac:true}),{h:820})),
 frame('О приложении, светлая тема',900,820,setDlg(setAbout(),{h:820,theme:'light'})),
 frame('Телефон 390: «Настройки», о приложении (без клавиш)',390,844,setPhone(setAbout({phone:true}))),
]);



board('K2','Клавиши (шпаргалка)','Логика §30','Список клавиш — раздел «О приложении» в «Настройки» (с 20.11.2026, §54.8; отдельной кнопки в шапке и отдельного окна нет). Открывается клавишей «?» (Shift+/) сразу на этом разделе или из «Настройки». Показывает только то, что приложение уже умеет; ничего не меняет в книге. На Mac вместо Ctrl и Alt показываются ⌘ и ⌥. На телефоне списка нет (клавиатуры нет), клавиша «?» работает везде, где есть клавиатура.',[
 frame('Настройки → «О приложении»: клавиши',900,820,setDlg(setAbout(),{h:820})),
 frame('Светлая тема',900,820,setDlg(setAbout(),{h:820,theme:'light'})),
 frame('Mac: ⌘ и ⌥',900,820,setDlg(setAbout({mac:true}),{h:820})),
 frame('Телефон 390: раздел без списка клавиш',390,844,setPhone(setAbout({phone:true})))
]);
/* ---------- вывод ---------- */

/* R1: поворот фото на любой угол */
board('R1','Поворот фото','Логика §41, §44','В блоке «Кадр» ползунок «Поворот» −180,0…+180,0° с шагом 0,1° и кнопкой ↶; кнопка «На 90°» остаётся. Второй способ: потянуть по кругу уголок в правом нижнем углу выбранной ячейки (Shift: шаг 5°). Пока двигают, на ячейке видна сетка 3×3 (в печать не идёт). Пустых углов нет: масштаб поднимается сам. В режиме «Целиком» поворот недоступен. Угол хранится в ячейке вместе с кадром, исходный файл не меняется.',[
 frame('Без поворота: уголок у ячейки',1440,900,desktop({sel:1,tab:'f',body:bodyFoto({kadr:true,zoom:100,tilt:0}),q:{1:['good','280 dpi']},extra:tiltHandle})),
 frame('Поворот +2,3°: сетка, масштаб поднят',1440,900,desktop({sel:1,tab:'f',body:bodyFoto({kadr:true,zoom:104,tilt:2.3,zoomNote:'Масштаб 104 % (поднят из-за поворота)'}),q:{1:['good','270 dpi']},extra:tiltGrid+tiltHandle})),
 frame('Любой угол −135,0°: масштаб заметно выше, качество ниже',1440,900,desktop({sel:1,tab:'f',body:bodyFoto({kadr:true,zoom:177,tilt:-135,zoomNote:'Масштаб 177 % (поднят из-за поворота)'}),q:{1:['mid','160 dpi']},extra:tiltGrid+tiltHandle})),
 frame('Режим «Целиком»: поворот недоступен, уголка нет',1440,900,desktop({sel:1,tab:'f',body:bodyFoto({kadr:true,zoom:100,fit:'contain'}),q:{1:['good','280 dpi']}})),
 frame('Светлая тема',1440,900,desktop({theme:'light',sel:1,tab:'f',body:bodyFoto({kadr:true,zoom:104,tilt:2.3,zoomNote:'Масштаб 104 % (поднят из-за поворота)'}),q:{1:['good','270 dpi']},extra:tiltGrid+tiltHandle})),
]);
/* R2: файлы .NEF */
const nefSum=(kind,t)=>plain(900,150,bn(kind,t));
const nefP=(src,extra={})=>desktop({sel:1,tab:'f',body:bodyFoto({kadr:false,zoom:100,file:'DSC_7461.NEF',fileHint:'6016×4016 px · разворот 3, ячейка 1',used:'Это фото уже есть в книге: разворот 3',src,...extra}),q:{1:['good','290 dpi']}});
const rawRun=(cur,total)=>blank(dlg('Экспорт…',`<div class="bar"><i style="width:${Math.round(cur/total*100)}%"></i></div><p style="margin:0">Лист ${cur} из ${total}</p><span class="hint">Фото из NEF проявляются в полном размере: около 6 секунд на кадр</span>`,`<button class="btn">Остановить</button>`,{close:false}),1440,720);
board('R2','Файлы .NEF (RAW Nikon): снимок камеры и проявка RAW','Логика §42, §45','Уровень 1 (сделан): берём встроенный снимок камеры. Уровень 2: проявка RAW через LibRaw в WebAssembly (пакет libraw-wasm, 1,56 МБ, лежит в проекте, без CDN, грузится при первом включении). В панели фото у NEF блок «Источник снимка»: «Снимок камеры» по умолчанию, «Проявка RAW» и кнопка «Для всех NEF книги». На экране проявка в половинном размере (1,4 с на кадр), для печати и экспорта в полном (5,5 с). Проявка темнее камерного JPEG: свет подтягивает цветокоррекция. Файл с именем .nef, внутри которого JPEG, читается как JPG. Экспорта в NEF нет.',[
 frame('Панель «Фото»: NEF, снимок камеры (по умолчанию)',1440,900,nefP('cam')),
 frame('Проявка включена',1440,900,nefP('raw')),
 frame('Проявляется… 2 из 12',1440,900,nefP('busy')),
 frame('Ошибка: камера или сжатие не поддерживаются',1440,900,nefP('fail')),
 frame('Ошибка: не загрузился модуль проявки',1440,900,nefP('nomod')),
 frame('Ошибка: не хватило памяти',1440,900,nefP('mem')),
 frame('Экспорт: лист 3 из 12, есть проявка',1440,720,rawRun(3,12)),
 frame('Телефон 390: панель «Фото», проявка включена',390,844,app({w:390,h:844,narrow:true,tabAt:-1,mainH:`<section class="main" style="padding:var(--s3)"><div style="width:100%">${spread({layout:'three',items:[1,2,3],sel:1})}</div></section>`,overlay:drawer('Фото',`<div style="padding:0 var(--s4) var(--s3);display:flex;flex-direction:column;gap:var(--s3)">${srcBlock('raw')}</div>`)})),
 frame('Светлая тема',1440,900,desktop({theme:'light',sel:1,tab:'f',body:bodyFoto({kadr:false,zoom:100,file:'DSC_7461.NEF',fileHint:'6016×4016 px · разворот 3, ячейка 1',used:'Это фото уже есть в книге: разворот 3',src:'raw'}),q:{1:['good','290 dpi']}})),
 frame('Экспорт готов: часть NEF без проявки',1440,720,blank(dlg('Сохранить: для экрана',`<div class="banner ok">${ic('check')}<span class="t">Сохранено 12 файлов в папку «Зарайск_печать»</span></div><div class="banner warn">${ic('warn')}<span class="t">2 фото из NEF проявлено не полностью: взят снимок камеры</span></div>`,`<button class="btn primary">Готово</button>`),1440,720)),
 frame('Итог импорта: добавлены NEF',900,150,nefSum('info','Добавлено 12 (NEF: 12). Из NEF взят встроенный снимок камеры, это не проявка RAW')),
 frame('Итог импорта: JPG под именем NEF',900,150,nefSum('info','Добавлено 12. DSC_7389.NEF: это JPG под именем NEF, прочитан как JPG')),
 frame('Итог импорта: у одного NEF нет полного снимка',900,150,nefSum('warn','Добавлено 11. DSC_7432.NEF: внутри нет полного снимка, сохраните как JPG')),
 frame('Совет W: снимок из NEF уменьшенный',900,150,nefSum('warn','Из NEF взят уменьшенный снимок: качество ниже обычного: разворот 4')),
 frame('Замеры на ваших NEF (Nikon D750, 24 Мп)',1100,520,plain(1100,520,clrT([
  ['DSC_7432, 7461, 7471','настоящие NEF 6032×4032','Встроенный снимок 6016×4016 читается; проявка проходит'],
  ['DSC_7389 (1,9 МБ)','JPEG с расширением .NEF','Раньше «нет полного снимка», теперь читается как JPG'],
  ['Проявка, половинный размер','3016×2016, 18 МБ','1,4 с на кадр, для экрана'],
  ['Проявка, полный размер','6032×4032, 73 МБ','5,5 с на кадр, для печати и экспорта'],
  ['Цвет проявки','баланс белого камеры, sRGB','Темнее камерного JPEG (115 против 146): свет в «Цвете»'],
  ['Экспорт в NEF','не делается','Сырые данные матрицы из вёрстки не собрать']],['Что','Что внутри','Итог']))),
]);
/* R3: экспорт книги */
const expTile=(k,t,sub,tk,sel,na)=>`<button class="btn choice" aria-pressed="${sel}"${na?' aria-disabled="true"'+tip('export-webp-na'):tip(tk)} style="flex-direction:column;align-items:flex-start;height:auto;min-width:0;padding:var(--s3)"><span class="t"><b>${t}</b></span><span class="hint" style="white-space:normal;text-align:left">${sub}</span></button>`;
const expSeg=(lab,tk,opts,cur)=>`<div class="field"><span class="lbl">${lab}</span></div><div class="seg" role="group" aria-label="${lab}" style="align-self:stretch">${opts.map(([k,l])=>`<button style="flex:1" aria-pressed="${k===cur}"${tip(tk,'top')}>${l}</button>`).join('')}</div>`;
function expDlg({scope='all',fmt='jpg',size='full',webpNA=false,state='form',cur=3,total=18,err=''}={}){
 if(state==='run')return dlg('Экспорт…',`<div class="bar"><i style="width:${Math.round(cur/total*100)}%"></i></div><p style="margin:0">Лист ${cur} из ${total}</p>`,`<button class="btn">Остановить</button>`,{close:false});
 if(state==='conflict')return dlg('Сохранить: для экрана',`<div class="banner warn">${ic('warn')}<span class="t">В папке уже есть такие файлы (18). Заменить их или пропустить?</span></div>`,`<button class="btn">Отмена</button><button class="btn">Пропустить</button><button class="btn primary">Заменить</button>`,{wide:true});
 if(state==='done')return dlg('Сохранить: для экрана',`<div class="banner ok">${ic('check')}<span class="t">Сохранено ${fmt==='pdf'?'Осенний Зарайск.pdf':total+' файлов в папку «Зарайск_экран»'}</span></div>`,`<button class="btn primary">Готово</button>`);
 const heavy=!(fmt==='jpg'&&size==='full');
 const warn=heavy?`<div class="banner warn">${ic('warn')}<span class="t">Фабрика принимает только JPG 300 dpi. Для заказа печати используйте «Для печати»</span></div>`:'';
 const e=err?`<div class="banner bad">${ic('warn')}<span class="t">${err}</span></div>`:'';
 const tiles=`<div class="field"><span class="lbl">Формат</span></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--s2)">${expTile('jpg','JPG','Для печати и обмена','export-jpg',fmt==='jpg')}${expTile('png','PNG','Без потерь, файлы большие','export-png',fmt==='png')}${expTile('pdf','PDF','Одним файлом, страница на лист','export-pdf',fmt==='pdf')}${expTile('webp','WebP','Лёгкий, для интернета','export-webp',fmt==='webp',webpNA)}</div>`;
 return dlg('Сохранить: для экрана',`${expSeg('Что','export-scope',[['all','Вся книга'],['one','Этот разворот']],scope)}<span class="hint">${scope==='all'?'Обложка и 16 разворотов':'Открытый разворот'}</span>${tiles}${expSeg('Размер','export-size',[['full','Полный, 300 dpi'],['screen','Для экрана, 2400 px']],size)}${warn}${e}`,`<button class="btn">Отмена</button><button class="btn primary">${ic('download')}Сохранить</button>`,{wide:true});
}
board('R3','Экспорт книги (шаги пресета «Для экрана»)','Логика §43 · внутри окна «Сохранить…» (V2)','Теперь это пресет «Для экрана» окна «Сохранить…» и пункт «Экспорт этого разворота…» у стрелки рядом с ним. Окно: что (вся книга или разворот), формат (JPG, PNG, PDF, WebP), размер (полный 300 dpi или для экрана 2400 px). «Для печати» не меняется и остаётся единственным путём для Фабрики. AVIF и TIFF не берём (браузер не кодирует), NEF невозможен. Цвет и наклон применяются во всех форматах.',[
 frame('Панель «Книга»: кнопка «Экспорт…»',1440,900,desktop({tab:'k',body:`<div style="display:flex;flex-direction:column;gap:var(--s3);padding:0 var(--s4) var(--s3)"><div class="field"><label>Название</label><input class="inp" value="Осенний Зарайск 2026"></div><button class="btn"${tip('export-open')}>${ic('download')}Экспорт…</button><span class="hint">Для заказа печати: «Сохранить…» → «Для печати»</span></div>`})),
 frame('Окно: JPG, полный размер (по умолчанию)',1440,720,blank(expDlg(),1440,720)),
 frame('Окно: PDF для экрана, предупреждение',1440,720,blank(expDlg({fmt:'pdf',size:'screen'}),1440,720)),
 frame('Окно: PNG, один разворот',1440,720,blank(expDlg({fmt:'png',scope:'one'}),1440,720)),
 frame('Окно: браузер не умеет WebP',1440,720,blank(expDlg({webpNA:true}),1440,720)),
 frame('Ход: лист 7 из 18',1440,720,blank(expDlg({state:'run',cur:7}),1440,720)),
 frame('Готово: файлы в папке',1440,720,blank(expDlg({state:'done',fmt:'webp',size:'screen'}),1440,720)),
 frame('Готово: PDF',1440,720,blank(expDlg({state:'done',fmt:'pdf'}),1440,720)),
 frame('В папке уже есть такие файлы',1440,720,blank(expDlg({state:'conflict'}),1440,720)),
 frame('Ошибка: не хватило памяти',1440,720,blank(expDlg({fmt:'png',err:'Лист 5 не удалось собрать: не хватило памяти. Выберите «Для экрана»'}),1440,720)),
 frame('Телефон 390: окно',390,844,blank(expDlg({fmt:'pdf',size:'screen'}),390,844)),
 frame('Светлая тема',1440,720,blank(expDlg({fmt:'webp',size:'screen'}),1440,720).replace('data-theme="dark"','data-theme="light"')),
]);
/* U1: помощники макета (ЛОГИКА §50) */
board('U1','Помощники макета','Логика §50','Три помощника. «Другая раскладка» — значок «циклом» в плашке разворота слева от копии: каждое нажатие ставит следующую подходящую раскладку на те же фото, плашка называет номер варианта. «Заполнить» — строка над списком «Проверка»: неиспользованные фото встают в пустые ячейки начатых разворотов. Лупа — справа на миниатюре фото, которое уже в книге: ведёт к месту, повторное нажатие к следующему. На узком экране раскладка и заполнение не меняются (§2.1), лупа работает.',[
 frame('Плашка разворота: «Другая раскладка» рядом с копией',1440,900,desktop({layout:'three',items:[1,2,3]})),
 frame('После нажатия: «Раскладка 2 из 5», один шаг назад',1440,900,desktop({layout:'mix',items:[1,2,3,4],banner:bn('info','Раскладка 2 из 5',{undo:true})})),
 frame('Нет фото на развороте: кнопка неактивна',1440,900,desktop({layout:'three',items:[],mainO:{rl:'empty'}})),
 frame('Вариант один: кнопка неактивна',1440,900,desktop({layout:'two',items:[1],mainO:{rl:'one'}})),
 frame('Проверка: строка «Пустых ячеек» с кнопкой «Заполнить»',1440,900,desktop({layout:'four',items:[1,'e',3,'e'],tab:'r',body:bodyChecks(9),topO:{checks:7}})),
 frame('После заполнения: часть ячеек не нашла фото по форме',1440,900,desktop({layout:'four',items:[1,2,3,'e'],tab:'r',body:bodyChecks(2),topO:{checks:7},banner:bn('info','Заполнено ячеек: 7 из 9 · не подошли по форме: 2',{undo:true})})),
 frame('Подходящих по форме фото нет: книга не менялась',1440,900,desktop({layout:'four',items:[1,'e',3,'e'],tab:'r',body:bodyChecks(2),topO:{checks:7},banner:bn('info','Подходящих по форме фото нет')})),
 frame('Лупа на миниатюрах; переход к месту 2 из 3',1440,900,desktop({cur:7,sel:undefined,banner:bn('info','Разворот 7, место 2 из 3')})),
 frame('Планшет: шторка «Фото» с лупой',768,1024,app({w:768,h:1024,narrow:true,tabAt:0,mainH:`<section class="main" style="padding:var(--s4)"><div style="width:100%;position:relative">${spread({layout:'three',items:[1,2,3]})}</div></section>`,filmH:film({count:16,cur:3,cap:5}),overlay:drawer('Фото',nFoto())})),
 frame('Телефон 390: шторка «Фото» с лупой',390,844,app({w:390,h:844,narrow:true,tabAt:0,mainH:`<section class="main" style="padding:var(--s3)"><div style="width:100%">${spread({layout:'three',items:[1,2,3]})}</div></section>`,filmH:film({count:16,cur:3,cap:2}),overlay:drawer('Фото',nFoto())})),
 frame('Светлая тема',1440,900,desktop({theme:'light',layout:'mix',items:[1,2,3,4],banner:bn('info','Раскладка 2 из 5',{undo:true})})),
]);
/* ===== Сохранение и проекты (ЛОГИКА §51): V1 шапка, V2 окно «Сохранить…», V4 дом проекта и хранилища ===== */
const stp=(names,cur)=>`<ol class="steps">${names.map((s,i)=>`<li class="${i<cur?'done':i===cur?'cur':''}"><i></i>${i+1}. ${s}</li>`).join('')}</ol>`;
const note=t=>`<p class="hint" style="margin:0">${t}</p>`;
const rowLbl=t=>`<p style="margin:0;color:var(--text-muted);font:12px var(--font-ui)">${t}</p>`;
const stripTop=(o,w=1440)=>`<div class="app${o.narrow?' narrow':''}" data-theme="${o.theme||'dark'}" style="display:block;width:${w}px;height:var(--topbar-h);--spread-ar:${SW}/${SH}">${topbar(o)}</div>`;
const strip=(rows,w=1440)=>`<div data-theme="dark" style="width:${w}px;background:var(--bg);padding:12px;display:flex;flex-direction:column;gap:6px;box-sizing:border-box;font-family:var(--font-ui)">${rows.map(([l,o,ww])=>rowLbl(l)+stripTop(o,ww||w-24)).join('')}</div>`;
const stripH=n=>12*2+n*(56+28);
const saveMenu=(mv=['cloud','Где хранить проект…','Сейчас только в браузере'],snap='')=>`<div class="menu-pop hub-menu" role="menu" style="right:170px;top:60px">${snap?`<div class="dd-o" role="menuitem" aria-disabled="true"${tip(snap)}>${ic('plus')}<span class="v">Создать снимок…<small>Запомнить макет, чтобы потом к нему вернуться</small></span></div>`:menuItem('plus','Создать снимок…',{sub:'Запомнить макет, чтобы потом к нему вернуться'})}${menuItem('folder','Копия проекта…',{sub:'Проект и все фото одной папкой'})}<div class="dd-sep"></div>${menuItem(mv[0],mv[1],{sub:mv[2]})}</div>`;
const outMenu=()=>`<div class="menu-pop hub-menu" role="menu" style="right:12px;top:60px">${menuItem('print','Для печати…',{sub:'JPG 300 dpi, проверки, паспорт'})}${menuItem('image','Для экрана…',{sub:'JPG, PNG, PDF, WebP'})}${menuItem('image','Этот разворот…',{sub:'Один разворот файлом'})}${menuItem('share','Поделиться…',{sub:'Пакет книги или ссылка на макет'})}</div>`;
const softBanner=`<div class="banner info top" style="border-radius:var(--r2)">${ic('info')}<span class="t">Книга хранится только в браузере: при очистке данных сайта она пропадёт. Сохраните её в папку</span><button class="btn">Сохранить в папку…</button>${btn('close','close')}</div>`;
const accessBanner=`<div class="banner warn top" style="border-radius:var(--r2)">${ic('warn')}<span class="t">Фото не подключены: браузер потерял доступ к папке «Зарайск». Раскладка цела</span><button class="btn">Вернуть доступ</button></div>`;
const missRail=()=>rail({items:photoItems({n:12,used:[],miss:[0,1,2,3,4,5,6,7,8,9,10,11]}),summary:'0 из 41 доступно: нужен доступ к папке'});
board('V1','Шапка проекта: «Сохранить» и «Печать и экспорт»','Логика §51.4, §51.5, §54.2, §54.7','Слева «Все проекты». Справа две кнопки по смыслу (20.11.2026, вариант 3). «Сохранить» — про проект: нажатие и Ctrl+S пишут в место, где проект живёт; стрелка: «Создать снимок…», «Копия проекта…», «Где хранить проект…». «Печать и экспорт» — результат наружу: окно V2; стрелка: «Для печати…», «Для экрана…», «Этот разворот…», «Поделиться…». Подсказка «Сохранить» и подпись состояния называют место. Значка «Ссылка» в шапке нет: ссылка внутри «Поделиться…» (K1, V7). Название книги с карандашом слева (§55.6); плашка формата без числа разворотов (§55.5); на «Сохранить» кружок, пока есть несохранённое (V6).',[
 frame('Десктоп 1440: проект живёт в папке',1440,900,desktop({})),
 frame('Состояния подписи и быстрой кнопки',1440,stripH(16),strip([
  ['Папка · сохранено',{}],
  ['Папка · идёт запись',{save:'Сохраняется…',state:'busy'}],
  ['Папка · есть правки, которых нет на диске',{save:'Не сохранено в папку «Зарайск»',state:'dirty'}],
  ['Папка · браузер потерял доступ',{save:'Нужен доступ к папке',state:'access',access:true}],
  ['Браузер · файла на диске нет',{home:'browser'}],
  ['Яндекс.Диск · сохранено',{home:'cloud'}],
  ['Яндекс.Диск · идёт отправка',{home:'cloud',save:'Отправляется в Яндекс.Диск…',state:'busy'}],
  ['Яндекс.Диск · есть правки, которых нет в облаке',{home:'cloud',save:'Не сохранено в Яндекс.Диск «Зарайск»',state:'dirty'}],
  ['Яндекс.Диск · в очереди: нет сети',{home:'cloud',save:'Не отправлено в Яндекс.Диск «Зарайск» · нет сети',state:'queue',access:true,act:'send'}],
  ['Яндекс.Диск · в очереди: вход истёк',{home:'cloud',save:'Не отправлено · войдите в Яндекс.Диск снова',state:'queue',access:true,act:'connect'}],
  ['Яндекс.Диск · в очереди: нет места',{home:'cloud',save:'Не отправлено · в Яндекс.Диске не хватает места',state:'queue',access:true,act:'send'}],
  ['Яндекс.Диск · не подключён или вход истёк',{home:'cloud',save:'Яндекс.Диск не подключён',state:'access',access:true,act:'connect'}],
  ['Яндекс.Диск · недоступен (нет сети)',{home:'cloud',save:'Яндекс.Диск недоступен',state:'access',access:true,act:'retry'}],
  ['Яндекс.Диск · проекта в облаке нет',{home:'cloud',save:'Проект «Зарайск» не найден в Яндекс.Диске',state:'access',access:true,act:'recreate'}],
  ['Яндекс.Диск · в облаке другая версия',{home:'cloud',save:'В Яндекс.Диске другая версия',state:'conflict',access:true,act:'resolve'}],
  ['Папка · в папке другая версия',{save:'В папке другая версия',state:'conflict',access:true,act:'resolve'}],
  ['Firefox и Safari · «Сохранить» скачивает файл проекта',{home:'download'}],
  ['Ошибка записи',{save:'Ошибка сохранения',state:'err'}]])),
 frame('Стрелка у «Сохранить»: проект только в браузере (снимок, копия, где хранить)',1440,900,desktop({overlay:saveMenu()})),
 frame('Стрелка у «Сохранить»: проект в Яндекс.Диске',1440,900,desktop({overlay:saveMenu(['folder','Скачать на диск…','Проект переедет, прежняя копия останется'])})),
 frame('Стрелка у «Сохранить»: проект в папке',1440,900,desktop({overlay:saveMenu(['cloud','Перенести в Яндекс.Диск…','Проект переедет, прежняя копия останется'])})),
 frame('«Создать снимок…» недоступен: лимит 20 из 20',1440,900,desktop({overlay:saveMenu(undefined,'snap-limit')})),
 frame('«Создать снимок…» недоступен: браузер не хранит снимки',1440,900,desktop({overlay:saveMenu(undefined,'snap-no-idb')})),
 frame('«Создать снимок…» недоступен: книга только для чтения',1440,900,desktop({overlay:saveMenu(undefined,'snap-ro')})),
 frame('Стрелка у «Печать и экспорт»',1440,900,desktop({overlay:outMenu()})),
 frame('Подсказка к проекту только в браузере (один раз)',1440,900,desktop({topO:{home:'browser'},banner:softBanner})),
 frame('Нужен доступ: раскладка цела, фото не подключены',1440,900,desktop({topO:{save:'Нужен доступ к папке',state:'access',access:true},banner:accessBanner,railO:{items:photoItems({n:12,used:[],miss:[0,1,2,3,4,5,6,7,8,9,10,11]}),summary:'0 из 41 доступно: нужен доступ к папке'}})),
 frame('После «Вернуть доступ»',1440,900,desktop({banner:bn('ok','Доступ возвращён, фото подключены: 41 из 41')})),
 frame('Выход в «Все проекты»: запись в Яндекс.Диск не удалась (сервер, сеть, место)',1440,640,blank(dlg('Не удалось сохранить в Яндекс.Диск',`${bnr('bad','Яндекс.Диск не отвечает. Повторите позже')}${note('Выйдите: проект останется в списке, правки сохранятся в браузере. Или повторите сохранение')}`,`<button class="btn">Остаться</button><button class="btn">Выйти</button><button class="btn primary">Повторить и выйти</button>`),1440,640)),
 frame('Выход в «Все проекты»: Яндекс.Диск не подключён',1440,640,blank(dlg('Не удалось сохранить в Яндекс.Диск',`${bnr('bad','Яндекс.Диск не подключён: правки не отправлены')}${note('Выйдите: проект останется в списке, правки сохранятся в браузере. Или подключите Яндекс.Диск: правки отправятся')}`,`<button class="btn">Остаться</button><button class="btn">Выйти</button><button class="btn primary">Подключить Яндекс.Диск</button>`),1440,640)),
 frame('Выход в «Все проекты»: запись не удалась',1440,640,blank(dlg('Не удалось сохранить в папку',`${bnr('bad','Браузер потерял доступ к папке «Зарайск». Последние правки есть только в браузере')}${note('Выйдите: книга останется в списке, правки сохранятся в браузере. Или верните доступ и сохраните в папку')}`,`<button class="btn">Остаться</button><button class="btn">Выйти</button><button class="btn primary">Вернуть доступ и выйти</button>`),1440,640)),
 frame('Ширина 1100: сжимаются подписи, не кнопки',1100,160,strip([['Папка · сохранено',{}],['Нужен доступ',{save:'Нужен доступ к папке',state:'access',access:true}]],1100)),
 frame('Планшет 768 и телефон 390',768,stripH(3),strip([['768',{narrow:true,home:'folder'},744],['390 · папка',{narrow:true,home:'folder'},390],['390 · нужен доступ (подпись скрыта, значок «Сохранить» с подсказкой)',{narrow:true,home:'folder',state:'access'},390]],768)),
 frame('Светлая тема',1440,900,desktop({theme:'light',topO:{theme:'light'}})),
]);

/* ---------- V2: окно «Сохранить…» ---------- */
const presetTile=(i,t,sub,sel)=>`<button class="btn choice" aria-pressed="${!!sel}" style="flex-direction:column;align-items:flex-start;height:auto;padding:var(--s3)"><span class="t" style="display:flex;gap:var(--s2);align-items:center">${ic(i)}<b>${t}</b></span><span class="hint" style="white-space:normal;text-align:left">${sub}</span></button>`;
const presets=(sel,cols=2)=>`<div style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:var(--s2)">${presetTile('print','Для печати в Фабрику','JPG 300 dpi, проверки, паспорт заказа',sel==='print')}${presetTile('image','Для экрана','Показать родным: JPG, PNG, PDF, WebP',sel==='screen')}${presetTile('share','Поделиться','Пакет книги для другого человека или ссылка',sel==='share')}</div>`;
const homeNote='Проект остаётся в папке «Зарайск»: сохранение здесь его не переносит';
const sv=(title,body,foot,o={})=>blank(dlg(title,body,foot,{wide:true,...o}),o.w||1440,o.h||720);
const PR=['Что','Проблемы','Куда','Запись'];
const fnav=(next='Далее',back=true,extra='')=>`${back?'<button class="btn">Назад</button>':'<button class="btn">Отмена</button>'}${extra}<button class="btn primary">${next}</button>`;
const whereSeg=(cur)=>`<div class="seg" role="group" aria-label="Куда"><button aria-pressed="${cur==='disk'}">${ic('folder').replace('class="ic"','class="ic" style="width:16px;height:16px;margin-right:4px"')}Диск</button><button aria-pressed="${cur==='cloud'}">${ic('cloud').replace('class="ic"','class="ic" style="width:16px;height:16px;margin-right:4px"')}Яндекс.Диск</button></div>`;
const cloudRow=(on=true,free='940 ГБ из 1 ТБ')=>on?`<div class="storrow">${ic('cloud')}<div class="tx"><b>Яндекс.Диск</b><small>Папка приложения «Конструктор фотокниг» · свободно ${free}</small></div><span class="badge ok txt">Подключено</span></div>`:`<div class="storrow">${ic('cloud')}<div class="tx"><b>Яндекс.Диск не подключён</b><small>Нужен вход в Яндекс. Доступ только к папке приложения</small></div><button class="btn primary"${tip('storage-connect')}>Подключить в настройках</button></div>`;
const driveTip=bnr('info','Совет: выберите папку внутри «Яндекс Диск» на вашем компьютере, тогда проект появится в облаке сам');
const queueRows=`<div style="display:flex;flex-direction:column;gap:var(--s3);max-width:720px">
 ${bnr('warn','Нет сети. Сохранено на этом устройстве, отправим позже')}
 ${bnr('bad','Нужно войти в Яндекс.Диск снова','<button class="btn">Войти</button>')}
 ${bnr('bad','В Яндекс.Диске не хватает места: нужно 2,4 ГБ, свободно 1,1 ГБ')}
 ${bnr('warn','Файл IMG_4026.NEF слишком большой для хранилища и пропущен. Остальные отправляются')}
 ${bnr('warn','Яндекс.Диск не отвечает. Повторим через минуту','<button class="btn">Повторить сейчас</button>')}
 ${bnr('warn','Остановлено: отправлено 12 из 41. Можно продолжить')}
 ${bnr('bad','Не хватает фото для отправки: 3. Верните доступ к папке с фото','<button class="btn">Вернуть доступ</button>')}
 ${bnr('warn','В облаке есть более новая версия проекта. Выберите, какую оставить')}</div>`;
const cpField=(v,sub)=>`<div class="field"><label>Имя папки</label><input class="inp" value="${v}" maxlength="80" aria-label="Имя папки"><small class="hint">${sub}</small></div>`;
const cpKv=(n,mb)=>`<dl class="kv"><dt>Что войдёт</dt><dd>Данные проекта и ${n} фото (≈ ${mb})</dd></dl>`;
const cpForm=(extra='')=>sv('Сохранить: копия проекта',extra+cpField('Осенний Зарайск_копия','Внутри выбранной папки появится подпапка «Осенний Зарайск_копия»')+cpKv(41,'2,4 ГБ')+driveTip+note(homeNote),`<button class="btn">Отмена</button><button class="btn primary">${ic('folder')}Выбрать папку и сохранить</button>`);
const cpOutcomes=`<div style="display:flex;flex-direction:column;gap:var(--s3);max-width:720px">
 ${bnr('ok','Копия создана: папка «Осенний Зарайск_копия», 41 фото')}
 ${bnr('warn','Копия создана: папка «Осенний Зарайск_копия», 38 фото. Для 3 фото нет файлов: в копию они не вошли')}
 ${bnr('ok','Копия обновлена: новых фото: 2, книга записана')}
 ${bnr('ok','Копия «Осенний Зарайск_копия» уже актуальна: ничего не изменилось')}
 ${bnr('bad','Не хватило места на диске. Копия не создана')}
 ${bnr('bad','Не хватило места на диске. Копия осталась прежней')}
 ${bnr('warn','Остановлено. Папка не создана')}
 ${bnr('warn','Остановлено. Копия осталась прежней')}
 ${bnr('bad','Нет доступа к папке. Копия не создана')}
 ${bnr('bad','Не удалось записать копию. Папка не создана')}</div>`;
board('V2','Окно «Печать и экспорт»: три пресета; копия проекта — в меню «Сохранить»','Логика §51.4, §51.12 · заменяет «Для печати», «Экспорт…», «Поделиться» (C5, R3, K1 показывают их шаги)','Кнопка справа вверху открывает окно. Первый шаг — пресет; «Далее» открывает сценарий пресета: печать (C5), экран (R3), пакет (K1, плюс кнопка «Скопировать ссылку») или копия проекта (кадры ниже). Сочетаний вроде «печать + PNG» нет: для другого формата — «Для экрана». Дом проекта окно не меняет, об этом строка внизу. Переключатель «Диск / Яндекс.Диск» на шаге «Куда» появится в этапе Б (кадры с облаком показывают эту цель).',[
 frame('Шаг 1. Пресет',1440,720,sv('Печать и экспорт',presets('print'),`<span class="hint" style="margin-right:auto">${homeNote} <button class="btn ghost">Перенести проект…</button></span><button class="btn">Отмена</button><button class="btn primary">Далее</button>`)),
 frame('Шаг 1. Пресет: проект в Яндекс.Диске',1440,720,sv('Печать и экспорт',presets('print'),`<span class="hint" style="margin-right:auto">Проект остаётся в Яндекс.Диске «Зарайск»: сохранение здесь его не переносит <button class="btn ghost">Перенести проект…</button></span><button class="btn">Отмена</button><button class="btn primary">Далее</button>`)),
 frame('Шаг 1. Пресет: проект только в браузере',1440,720,sv('Печать и экспорт',presets('print'),`<span class="hint" style="margin-right:auto">Проект остаётся в браузере: сохранение здесь его не переносит <button class="btn ghost">Где хранить проект…</button></span><button class="btn">Отмена</button><button class="btn primary">Далее</button>`)),
 frame('Копия проекта · форма',1440,720,cpForm()),
 frame('Копия проекта · у части фото нет файлов',1440,720,cpForm(bnr('warn','Для 3 фото нет файлов. В копию они не войдут'))),
 frame('Копия проекта · выбрана папка самого проекта',1440,720,cpForm(bnr('bad','Это папка самого проекта, копия в неё не нужна. Выберите другую папку'))),
 frame('Копия проекта · в папке уже есть копия',1440,720,sv('Копия уже есть',bnr('info','В выбранной папке уже есть копия «Осенний Зарайск_копия»')+note('«Обновить» запишет только разницу: новые фото и изменённую книгу. «Сделать новую» создаст рядом другую подпапку'),`<button class="btn">Отмена</button><button class="btn">Сделать новую</button><button class="btn primary">Обновить существующую копию</button>`)),
 frame('Копия проекта · ход',1440,720,sv('Копирую фото…',`<div class="bar"><i style="width:29%"></i></div><p style="margin:0">Фото 12 из 41</p>`,`<button class="btn">Остановить</button>`,{close:false})),
 frame('Копия проекта · готово',1440,720,sv('Копия готова',bnr('ok','Копия создана: папка «Осенний Зарайск_копия», 41 фото')+note(homeNote),`<button class="btn primary">Закрыть</button>`)),
 frame('Копия проекта · браузер без записи в папки',1440,720,sv('Сохранить: копия проекта',bnr('info','Этот браузер не пишет в папки. Для обмена используйте файл проекта'),`<button class="btn">Закрыть</button><button class="btn primary">${ic('save')}Сохранить в файл</button>`)),
 frame('Копия проекта · все исходы',1000,760,plain(1000,760,cpOutcomes)),
 frame('Поделиться · форма (пакет и ссылка)',1440,720,sv('Сохранить: поделиться',`<p style="margin:0">В пакет войдут: <b>16 разворотов, 41 фото, ≈ 2,4 ГБ</b></p><div class="field"><label>Имя папки</label><input class="inp" value="Осенний Зарайск" maxlength="60" aria-label="Имя папки"><small class="hint">Внутри выбранной папки появится «Осенний_Зарайск»: макет, фото и пакет.json. Папку можно заархивировать и передать</small></div><div class="storrow">${ic('link')}<div class="tx"><b>Ссылка на макет без фото</b><small>Для коротких книг (1–3 разворота). Фото по ссылке не передаются</small></div><button class="btn">Скопировать</button></div>`,`<button class="btn">Отмена</button><button class="btn primary">${ic('folder')}Выбрать место и записать</button>`)),
 frame('Этап Б · печать, Куда: Яндекс.Диск подключён',1440,720,sv('Сохранить: для печати',stp(PR,2)+whereSeg('cloud')+cloudRow(true)+note('В облаке будет создана папка «Осенний_Зарайск_печать»: 17 файлов, около 100 МБ')+note(homeNote),fnav())),
 frame('Этап Б · печать, Куда: Яндекс.Диск не подключён',1440,720,sv('Сохранить: для печати',stp(PR,2)+whereSeg('cloud')+cloudRow(false),`<button class="btn">Назад</button><button class="btn primary disabled" aria-disabled="true">Далее</button>`)),
 frame('Этап Б · исходы облака и записи',1000,720,plain(1000,720,queueRows)),
 frame('Телефон 390: пресеты',390,844,sv('Сохранить',presets('print',1),fnav('Далее',false),{w:390,h:844})),
 frame('Телефон 390: Куда (этап Б)',390,844,sv('Сохранить: для печати',stp(PR,2)+whereSeg('cloud')+cloudRow(true,'940 ГБ'),fnav(),{w:390,h:844})),
 frame('Светлая тема',1440,720,sv('Сохранить',presets('screen'),`<span class="hint" style="margin-right:auto">${homeNote}</span>`+fnav('Далее',false)).replace('data-theme="dark"','data-theme="light"')),
]);

/* ---------- V4: дом проекта и хранилища ---------- */
const homeOpt=(i,t,sub,sel,tagTxt='')=>`<button class="btn choice" aria-pressed="${!!sel}" style="align-items:flex-start;height:auto;padding:var(--s3)">${ic(i)}<span style="display:flex;flex-direction:column;gap:2px;text-align:left"><span class="t"><b>${t}</b>${tagTxt?` <span class="badge ok txt">${tagTxt}</span>`:''}</span><span class="hint" style="white-space:normal">${sub}</span></span></button>`;
const homeBody=(sel='folder',picked=true,cloudOn=true)=>`${homeOpt('folder','В папке на диске','Фото копируются в папку проекта. Скопируется ≈ 2,4 ГБ. Свободное место браузер не сообщает: если не хватит, скажем при копировании',sel==='folder','Рекомендуется')}${homeOpt('cloud','В Яндекс.Диске',cloudOn?'Всё хранится в облаке: 41 фото, ≈ 2,4 ГБ. Свободно 940 ГБ из 1 ТБ':'Проект целиком в облаке, открывается с любого компьютера. Сначала подключите Диск в «Настройках»',sel==='cloud')}${homeOpt('browser','Только в браузере','Как сейчас. Очистка данных сайта сотрёт проект',sel==='browser')}${sel==='folder'?`<div class="field"><label>Папка проекта</label><div class="row"><input class="inp" value="${picked?'Документы\\Фотокниги\\Зарайск':''}" placeholder="Папка не выбрана" aria-label="Папка проекта" readonly style="flex:1"><button class="btn">${ic('folder')}Выбрать…</button></div></div>${driveTip}`:''}${sel==='cloud'?`<div class="field"><label>Имя проекта и папки</label><input class="inp" value="Зарайск" maxlength="80" aria-label="Имя проекта и папки"><small class="hint">В папке приложения на Яндекс.Диске появится папка с этим именем</small></div>`:''}`;
const kv=(rows)=>`<dl class="kv">${rows.map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
const foundRow=(t,m,on,dis)=>`<li><label class="check" style="width:100%"><input type="checkbox" ${on?'checked':''} ${dis?'disabled':''}> <span style="flex:1"><b>${t}</b><br><small class="hint">${m}</small></span>${dis?'<span class="badge info txt">Уже в списке</span>':''}</label></li>`;
const stDlg=(body,foot='<button class="btn">Закрыть</button>',close=true)=>blank(dlg('Настройки',setSeg(2)+body,foot,{wide:true,close}),1440,720);
const storConnFull=`<div class="storrow">${ic('cloud')}<div class="tx"><b>Яндекс.Диск</b><small>Подключено · папка приложения «Конструктор фотокниг»</small></div><span class="badge ok txt">Подключено</span></div>${kv([['Свободно','940 ГБ из 1 ТБ'],['Занято проектами','3,1 ГБ (2 проекта)'],['Кеш фото на этом компьютере','1,2 из 3 ГБ'],['Не отправлено','Всё отправлено']])}`;
const qrow=(t,m,badge='',acts='')=>`<li class="storrow">${ic('book')}<div class="tx"><b>${t}</b><small>${m}</small></div>${badge}${acts}</li>`;
const storConn=`<div class="storrow">${ic('cloud')}<div class="tx"><b>Яндекс.Диск</b><small>Подключено · папка приложения</small></div><span class="badge ok txt">Подключено</span></div>${kv([['Владелец','Павел'],['Свободно','940 ГБ из 1 ТБ'],['Папка','app:/ (папка приложения)']])}`;
const tokField=(val='',err='')=>`<ol class="hint" style="margin:0;padding-left:var(--s5);display:flex;flex-direction:column;gap:var(--s1)"><li>Откройте oauth.yandex.ru и создайте приложение с правом «Доступ к папке приложения»</li><li>Получите для него токен</li><li>Вставьте токен сюда: вы вводите его сами, мы его не показываем</li></ol><div class="field"><label>Токен</label><div class="row"><input class="inp${err?' err':''}" type="password" value="${val}" placeholder="Вставьте токен" aria-label="Токен" autocomplete="off" style="flex:1"><button class="btn primary${val?'':' disabled'}"${val?'':' aria-disabled="true"'}>Подключить</button></div></div>`;
const storOff=(val='',err='')=>`<div class="storrow">${ic('cloud')}<div class="tx"><b>Яндекс.Диск не подключён</b><small>Доступ только к папке приложения. Остальной диск мы не видим</small></div></div>${err?bnr('bad',err):''}${tokField(val,err)}`;
const cacheKv=(cache='200 МБ из 3 ГБ',used='≈ 3,1 ГБ (2 проекта)')=>kv([['Свободно','940 ГБ из 1 ТБ'],['Занято проектами',used],['Кеш фото на этом компьютере',cache]]);
const capSeg=(a=1)=>`<div class="field"><span class="lbl">Потолок кеша</span><div class="seg" role="group" aria-label="Потолок кеша"${tip('cache-cap')}>${['1','3','5','10','20'].map((g,i)=>`<button aria-pressed="${i===a}">${g} ГБ</button>`).join('')}</div></div>`;
const cacheBody=(cache,used)=>`<div class="storrow">${ic('cloud')}<div class="tx"><b>Яндекс.Диск</b><small>Подключено · папка приложения</small></div><span class="badge ok txt">Подключено</span></div>${cacheKv(cache,used)}${capSeg(1)}<div class="row" style="flex-wrap:wrap"><button class="btn"${tip('cache-clear')}>Очистить кеш</button><button class="btn">Проекты в Яндекс.Диске…</button><button class="btn">Проверить связь</button><button class="btn danger">Отключить</button></div>`;
const stCache=(msg='',o={})=>stDlg(msg+cacheBody(o.cache,o.used),`<button class="btn primary">Готово</button>`);
/* ---------- Этап В: «Перенести проект…» (§51.18) ---------- */
const mvKv=(now,to,n='Данные и 41 фото (≈ 2,4 ГБ)')=>kv([['Сейчас',now],['Куда',to],['Что перенесётся',n]]);
const mvName=(v='Осенний Зарайск 2026',hint='Внутри выбранной папки появится подпапка с этим именем')=>`<div class="field"><label>Имя проекта и папки</label><input class="inp" value="${v}" aria-label="Имя проекта и папки"><span class="hint">${hint}</span></div>`;
const mvKeep=bnr('info','Прежняя копия останется где была и перестанет обновляться. Мы её не удаляем');
const mvDlg=(body,foot,title='Перенести проект',o={})=>blank(dlg(title,body,foot,{wide:true,...o}),o.w||1440,o.h||720);
const mvToCloud=(extra='',off=false)=>mvDlg(mvKv('Папка «Зарайск»','Яндекс.Диск (папка приложения)')+extra+mvName('Зарайск','В папке приложения на Яндекс.Диске появится папка с этим именем')+mvKeep,`<button class="btn">Отмена</button><button class="btn primary${off?' disabled':''}"${off?' aria-disabled="true"':''}>Перенести в Яндекс.Диск</button>`);
const mvToDisk=(extra='',off=false)=>mvDlg(mvKv('Яндекс.Диск «Зарайск»','Папка на диске: выберите при переносе')+extra+mvName('Зарайск')+bnr('info','Совет: выберите папку внутри «Яндекс Диск» на вашем компьютере, тогда проект появится в облаке сам')+mvKeep,`<button class="btn">Отмена</button><button class="btn primary${off?' disabled':''}"${off?' aria-disabled="true"':''}>${ic('folder')}Выбрать папку и перенести</button>`);
board('V4','Дом проекта и хранилища','Логика §51.1, §51.2, §51.6, §51.7','Дом — место, где проект живёт; быстрое сохранение пишет только туда. Окно выбора дома при создании книги и при «Перенести проект…» (этап В); копирование оригиналов в папку проекта; «Найти проекты в папке…» и «Указать место заново»; раздел «Хранилища» в «Настройках» с Яндекс.Диском: вход, место, кеш, очередь, ошибки, конфликт версий. Облако — этап Б, его экраны показаны сейчас, чтобы дизайн был полным; вход — токеном вручную (§51.13).',[
 frame('Где хранить проект: папка',1440,720,blank(dlg('Где хранить проект?',homeBody('folder'),`<button class="btn">Отмена</button><button class="btn primary">Создать и скопировать фото</button>`,{wide:true}),1440,720)),
 frame('Где хранить проект: Яндекс.Диск подключён',1440,720,blank(dlg('Где хранить проект?',homeBody('cloud'),`<button class="btn">Отмена</button><button class="btn primary">Создать в Яндекс.Диске</button>`,{wide:true}),1440,720)),
 frame('Где хранить проект: Яндекс.Диск не подключён',1440,720,blank(dlg('Где хранить проект?',homeBody('cloud',true,false)+bnr('warn','Яндекс.Диск не подключён',`<button class="btn"${tip('storage-connect')}>Подключить в настройках</button>`),`<button class="btn">Отмена</button><button class="btn primary disabled" aria-disabled="true">Создать в Яндекс.Диске</button>`,{wide:true}),1440,720)),
 frame('Яндекс.Диск: не хватает места (до отправки)',1440,720,blank(dlg('Где хранить проект?',bnr('bad','В Яндекс.Диске не хватает места: нужно ≈ 2,4 ГБ, свободно 1,1 ГБ. Освободите место или выберите другое')+homeBody('cloud'),`<button class="btn">Отмена</button><button class="btn primary">Создать в Яндекс.Диске</button>`,{wide:true}),1440,720)),
 frame('Яндекс.Диск: отправка идёт',1440,720,blank(dlg('Отправляю фото в Яндекс.Диск…',`<div class="bar"><i style="width:29%"></i></div><p style="margin:0">Фото 12 из 41</p>`,`<button class="btn">Остановить</button>`,{close:false,wide:true}),1440,720)),
 frame('Яндекс.Диск: проект создан',1440,720,blank(dlg('Проект создан',bnr('ok','Проект «Зарайск» лежит в Яндекс.Диске: данные и 40 фото')+bnr('warn','Слишком большие для хранилища, пропущены: 1')+note('Теперь «Сохранить» пишет в Яндекс.Диск и отправляет только новое'),`<button class="btn primary">Продолжить</button>`,{wide:true}),1440,720)),
 frame('Яндекс.Диск: сбой при создании',1440,720,blank(dlg('Где хранить проект?',bnr('bad','Нет сети. Проверьте подключение и повторите. Проект не создан')+homeBody('cloud'),`<button class="btn">Отмена</button><button class="btn primary">Создать в Яндекс.Диске</button>`,{wide:true}),1440,720)),
 frame('Яндекс.Диск: исходы сохранения и открытия',1000,760,plain(1000,760,`<div style="display:flex;flex-direction:column;gap:var(--s3);max-width:720px">${bnr('ok','Сохранено в Яндекс.Диск «Зарайск»: 3 новых фото и книга')}${bnr('ok','Уже сохранено в Яндекс.Диск «Зарайск»: ничего не изменилось')}${bnr('warn','Сохранено в Яндекс.Диск «Зарайск»: книга. Слишком большие для хранилища, пропущены: 1')}${bnr('warn','Нет сети. Проверьте подключение и повторите')}${bnr('warn','Войдите в Яндекс.Диск снова','<button class="btn">Подключить в настройках</button>')}${bnr('bad','В хранилище не хватает места')}${bnr('warn','Яндекс.Диск не отвечает. Повторите позже')}${bnr('warn','Яндекс.Диск не подключён: правки не отправлены','<button class="btn">Подключить в настройках</button>')}${bnr('warn','Проект «Зарайск» лежит в Яндекс.Диске, а он не подключён: фото вернутся после подключения','<button class="btn">Подключить в настройках</button>')}${bnr('warn','Яндекс.Диск недоступен: фото вернутся, когда связь появится','<button class="btn">Повторить</button>')}</div>`)),
 frame('Где хранить проект: только браузер',1440,720,blank(dlg('Где хранить проект?',homeBody('browser')+bnr('warn','Очистка данных сайта сотрёт книгу. Сохраните копию позже: кнопка «Сохранить…»'),`<button class="btn">Отмена</button><button class="btn primary">Создать</button>`,{wide:true}),1440,720)),
 frame('Копирование оригиналов',1440,720,blank(dlg('Копирую фото…',`<div class="bar"><i style="width:29%"></i></div><p style="margin:0">Фото 12 из 41 · 0,7 из 2,4 ГБ</p>`,`<button class="btn">Остановить</button>`,{close:false,wide:true}),1440,720)),
 frame('Готово',1440,720,blank(dlg('Проект создан',bnr('ok','Папка «Зарайск» готова: данные и 41 фото (2,4 ГБ)')+note('Теперь «Сохранить» пишет в эту папку'),`<button class="btn primary">Продолжить</button>`,{wide:true}),1440,720)),
 frame('Не хватает места на диске',1440,720,blank(dlg('Не удалось скопировать',bnr('bad','Не хватило места: скопировано 19 из 41 фото')+note('Выберите другую папку или освободите место. Копия не создана'),`<button class="btn">Закрыть</button><button class="btn primary">Выбрать другую папку</button>`,{wide:true}),1440,720)),
 frame('Перенести: из папки в Яндекс.Диск',1440,720,mvToCloud()),
 frame('Перенести: из Яндекс.Диска на диск',1440,720,mvToDisk()),
 frame('Перенести: догружаю фото (кнопка неактивна)',1440,720,mvToDisk(`<div class="bar"><i style="width:29%"></i></div><p style="margin:0" role="status">Догружаю фото: 12 из 41</p>`,true)),
 frame('Перенести: загрузка остановлена',1440,720,mvToDisk(bnr('info','Загрузка остановлена: 12 из 41','<button class="btn">Продолжить загрузку</button>'),true)),
 frame('Перенести: Яндекс.Диск не подключён',1440,720,mvToCloud(bnr('warn','Яндекс.Диск не подключён','<button class="btn">Подключить в настройках</button>'),true)),
 frame('Перенести: не хватает места на Диске',1440,720,mvToCloud(bnr('bad','В Яндекс.Диске не хватает места: нужно ≈ 2,4 ГБ, свободно 1,1 ГБ. Освободите место или выберите другое'))),
 frame('Перенести: фото без файлов',1440,720,mvToCloud(bnr('warn','Для 2 фото нет файлов. В новый дом они не войдут'))),
 frame('Перенести: конфликт версий в старом доме',1440,420,mvDlg(bnr('warn','В Яндекс.Диске записана другая версия. Сначала решите, какая версия верна','<button class="btn">Решить</button>'),`<button class="btn primary">Понятно</button>`,'Перенести проект',{h:420})),
 frame('Перенести: ход',1440,720,mvDlg(`<div class="bar"><i style="width:29%"></i></div><p style="margin:0">Отправляю фото в Яндекс.Диск: 12 из 41</p>`,`<button class="btn">Остановить</button>`,'Переношу проект…',{close:false})),
 frame('Перенести: готово (на Яндекс.Диск)',1440,720,mvDlg(bnr('ok','Проект «Зарайск» теперь в Яндекс.Диске: данные и 41 фото')+bnr('info','Прежняя копия осталась в папке «Зарайск» на диске. Она больше не обновляется. Удалите её сами, когда убедитесь, что всё на месте'),`<button class="btn primary">Продолжить</button>`,'Проект перенесён')),
 frame('Перенести: готово (на диск)',1440,720,mvDlg(bnr('ok','Проект «Зарайск» теперь в папке «Зарайск»: данные и 41 фото')+bnr('warn','Слишком большие для хранилища, пропущены: 1')+bnr('info','Прежняя копия осталась в Яндекс.Диске (папка «Зарайск»). Она больше не обновляется. Убрать её в корзину можно в окне «Из Яндекс.Диска…»'),`<button class="btn primary">Продолжить</button>`,'Проект перенесён')),
 frame('Перенести: остановлено и сбои',1000,420,plain(1000,420,`<div style="display:flex;flex-direction:column;gap:var(--s3);max-width:720px">${bnr('warn','Остановлено. Проект остался в прежнем месте')}${bnr('bad','Нет сети. Проверьте подключение и повторите. Проект остался в прежнем месте')}${bnr('bad','Не хватило места: записано 19 из 41 фото. Выберите другую папку или освободите место. Проект остался в прежнем месте')}${bnr('warn','Войдите в Яндекс.Диск снова. Проект остался в прежнем месте','<button class="btn">Подключить в настройках</button>')}</div>`)),
 frame('Перенести: из Яндекс.Диска, у прежней копии открыт доступ по ссылке',1440,760,mvToDisk(bnr('warn','К прежней копии в Яндекс.Диске открыт доступ по ссылке. После переноса копия не обновляется, а ссылка продолжит работать. Закрыть доступ можно сейчас в «Поделиться» или позже в самом Яндекс.Диске'))),
 frame('Перенести: готово, доступ к прежней копии остался открытым',1440,760,mvDlg(bnr('ok','Проект «Зарайск» теперь в папке «Зарайск»: данные и 41 фото')+bnr('warn','Доступ по ссылке к прежней копии «Зарайск» остался открытым: по ней видны старые файлы. Закройте его в Яндекс.Диске')+bnr('info','Прежняя копия осталась в Яндекс.Диске (папка «Зарайск»). Она больше не обновляется. Убрать её в корзину можно в окне «Из Яндекс.Диска…»'),`<button class="btn primary">Продолжить</button>`,'Проект перенесён',{h:760})),
 frame('Перенести: телефон 390, доступ открыт',390,844,mvDlg(mvKv('Яндекс.Диск «Зарайск»','Папка на диске')+bnr('warn','К прежней копии в Яндекс.Диске открыт доступ по ссылке. После переноса копия не обновляется, а ссылка продолжит работать')+mvKeep,`<button class="btn">Отмена</button><button class="btn primary">Перенести</button>`,'Перенести проект',{w:390,h:844})),
 frame('Скачать на диск: у проекта уже другой дом',1000,420,plain(1000,420,`<div style="display:flex;flex-direction:column;gap:var(--s3);max-width:720px">${bnr('info','Проект открыт из папки «Зарайск»: копия в Яндекс.Диске осталась от прежнего переноса и больше не обновляется')}</div>`)),
 frame('Перенести: телефон 390',390,844,mvDlg(mvKv('Папка «Зарайск»','Яндекс.Диск')+mvKeep,`<button class="btn">Отмена</button><button class="btn primary">Перенести</button>`,'Перенести проект',{w:390,h:844})),
 frame('Найти проекты в папке: поиск идёт',1440,720,blank(dlg('Ищем проекты в папке «Фотокниги»',`<div class="bar"><i style="width:46%"></i></div><p style="margin:0">Просмотрено 42 папки, найдено 3</p>${note('Ничего не копируется и не меняется: только читаем пакет.json')}`,`<button class="btn">Остановить</button>`,{close:false}),1440,720)),
 frame('Найти проекты в папке: есть пропущенные',1440,720,blank(dlg('Найдено в папке «Фотокниги»',`<ul class="list" style="gap:var(--s2)">${foundRow('Осенний Зарайск 2026','30×20 · 16 разворотов · Фотокниги\Зарайск',false,true)}${foundRow('Отпуск в Карелии','30×30 · 20 разворотов · Фотокниги\Карелия',true)}</ul>${bnr('warn','Пропущено 1: «Фотокниги\Старое» не похоже на проект (нет файла книги рядом с пакет.json)')}`,`<button class="btn">Закрыть</button><button class="btn primary">Добавить 1</button>`,{wide:true}),1440,720)),
 frame('Найти проекты в папке: результат',1440,720,blank(dlg('Найдено в папке «Фотокниги»',`<ul class="list" style="gap:var(--s2)">${foundRow('Осенний Зарайск 2026','30×20 · 16 разворотов · Фотокниги\\Зарайск',false,true)}${foundRow('Отпуск в Карелии','30×30 · 20 разворотов · Фотокниги\\Карелия',true)}${foundRow('Дом у реки','21×30 · 18 разворотов · Фотокниги\\Дом_у_реки',true)}</ul>`,`<button class="btn">Закрыть</button><button class="btn primary">Добавить 2</button>`,{wide:true}),1440,720)),
 frame('Найти проекты: ничего нет',1440,420,blank(dlg('Найдено в папке «Музыка»',bnr('info','Проектов не найдено. Выберите папку, где лежат папки проектов'),`<button class="btn">Закрыть</button><button class="btn primary">Выбрать другую папку</button>`,{wide:true}),1440,420)),
 frame('Указать место заново: папка не найдена',1440,720,blank(dlg('Папка проекта не найдена',bnr('warn','Папка «Дом_у_реки» не найдена. Её могли переместить или переименовать')+note('Укажите новую папку: проверим, что в ней та же книга'),`<button class="btn">Отмена</button><button class="btn primary">${ic('folder')}Указать папку</button>`,{wide:true}),1440,720)),
 frame('Указать место: та же книга / другая книга',1000,360,plain(1000,360,`<div style="max-width:720px;display:flex;flex-direction:column;gap:var(--s3)">${bnr('ok','Это та же книга: «Дом у реки», 18 разворотов. Место обновлено')}${bnr('bad','В этой папке другая книга: «Отпуск в Карелии». Выберите другую папку','<button class="btn">Указать папку</button>')}${bnr('bad','В этой папке нет проекта. Нужна папка с файлом пакета')}</div>`)),
 frame('Настройки · Хранилища: не подключено',1440,720,stDlg(storOff(),`<button class="btn">Закрыть</button>`)),
 frame('Настройки · Хранилища: токен введён',1440,720,stDlg(storOff('••••••••••••••••'),`<button class="btn">Закрыть</button>`)),
 frame('Настройки · Хранилища: проверяем токен',1440,720,stDlg(`<div class="bar"><i style="width:100%;opacity:.4"></i></div><p style="margin:0" role="status">Проверяю токен…</p>`,`<button class="btn disabled" aria-disabled="true">Закрыть</button>`,false)),
 frame('Настройки · Хранилища: токен не принят',1440,720,stDlg(storOff('','Яндекс не принял токен. Проверьте, что он скопирован целиком и у приложения есть доступ к папке приложения'),`<button class="btn">Закрыть</button>`)),
 frame('Настройки · Хранилища: нет доступа к папке приложения',1440,720,stDlg(storOff('','У токена нет доступа к папке приложения. Выдайте право «Доступ к папке приложения» и вставьте новый токен'),`<button class="btn">Закрыть</button>`)),
 frame('Настройки · Хранилища: нет сети',1440,720,stDlg(storOff('','Нет сети. Токен не проверен'),`<button class="btn">Закрыть</button>`)),
 frame('Настройки · Хранилища: подключено',1440,720,stDlg(storConn,`<button class="btn danger">Отключить</button><button class="btn">Проверить связь</button><button class="btn primary">Готово</button>`)),
 frame('Настройки · Хранилища: отправка идёт',1440,720,stDlg(storConnFull+`<div class="field"><span class="lbl">Отправка проекта «Осенний Зарайск 2026»</span><div class="bar"><i style="width:29%"></i></div><p style="margin:0">Фото 12 из 41 · 0,7 из 2,4 ГБ · осталось около 6 минут</p></div>`,`<button class="btn">Остановить</button><button class="btn primary">Готово</button>`)),
 frame('Настройки · Хранилища: есть неотправленное',1440,720,stDlg(bnr('warn','Не отправлено: 2 проекта. Они лежат в этом браузере и уйдут, когда появится связь')+storConnFull.replace('Всё отправлено','2 проекта')+`<ul class="list" style="gap:var(--s2)">${qrow('Осенний Зарайск 2026','Нет сети · с 14:20 · открыт сейчас','<span class="badge warn txt">Не отправлено</span>','<button class="btn"'+tip('yd-send')+'>Отправить сейчас</button>')}${qrow('Свадьба','Яндекс.Диск не отвечает · с вчера 21:05 · 3 повтора','<span class="badge warn txt">Не отправлено</span>','<span class="hint">Откройте проект, чтобы отправить</span>')}</ul>`,`<button class="btn primary">Готово</button>`)),
 frame('Настройки · Хранилища: вход истёк',1440,720,stDlg(bnr('bad','Нужно войти в Яндекс.Диск снова. Правки ждут в очереди и не потеряются')+storOff(),`<button class="btn">Закрыть</button>`)),
 frame('Настройки · Хранилища: отключить',1440,720,stDlg(bnr('warn','Токен будет стёрт из этого браузера. Проекты в Яндекс.Диске останутся, но открыть их отсюда будет нельзя, пока вы не подключитесь снова')+note('Сам токен мы отозвать не можем: его отзывают на id.yandex.ru → «Доступ к данным»')+note('Проекты с домом «Яндекс.Диск» сначала получат другой дом: папку или браузер'),`<button class="btn">Отмена</button><button class="btn danger">Отключить</button>`)),
 frame('Настройки · Хранилища: кеш и проекты',1440,720,stCache()),
 frame('Настройки · Хранилища: считаем проекты',1440,720,stCache('',{used:'Считаю…'})),
 frame('Настройки · Хранилища: проекты не посчитать',1440,720,stCache(bnr('warn','Не удалось посчитать: нет сети','<button class="btn">Повторить</button>'),{used:'—'})),
 frame('Настройки · Хранилища: Диск не отдал файл',1440,720,stCache(bnr('warn','Не удалось посчитать: Яндекс.Диск не отдал файл','<button class="btn">Повторить</button>'),{used:'—'})),
 frame('Настройки · Хранилища: кеш выше потолка',1440,720,stCache(bnr('warn','Открытая книга занимает 4,1 ГБ, это больше потолка в 3 ГБ. Её фото остаются в кеше, остальное вытеснено'),{cache:'4,1 ГБ из 3 ГБ'})),
 frame('Настройки · Хранилища: кеш очищен',1440,720,stCache(bnr('ok','Кеш очищен: убрано 1,2 ГБ. Фото открытой книги остались'),{cache:'200 МБ из 3 ГБ'})),
 frame('Настройки · Хранилища: в кеше только открытая книга',1440,720,stCache(bnr('info','Убирать нечего: в кеше только фото открытой книги'),{cache:'200 МБ из 3 ГБ'})),
 frame('Настройки · Хранилища: кеш пуст',1440,720,stCache(bnr('info','Кеш пуст'),{cache:'0 КБ из 3 ГБ'})),
 frame('Настройки · Хранилища: Диск отключён, кеш остался',1440,720,stDlg(storOff()+kv([['Кеш фото на этом компьютере','1,2 ГБ из 3 ГБ']])+`<div class="row"><button class="btn"${tip('cache-clear')}>Очистить кеш</button></div>`,`<button class="btn primary">Готово</button>`)),
 frame('Телефон 390: хранилища, кеш и проекты',390,844,blank(dlg('Настройки',setSeg(2)+cacheBody(),`<button class="btn primary">Готово</button>`,{wide:true}),390,844)),
 frame('Облачный проект открыт: фото загружаются',1440,900,desktop({layout:'three',items:['l','l','l'],topO:{home:'cloud'},railO:{summary:'12 из 41 фото загружено',loading:{i:12,n:41},items:photoItems({n:12,used:[]})}})),
 frame('Первый разворот готов, остальное грузится',1440,900,desktop({layout:'three',items:[1,2,3],topO:{home:'cloud'},railO:{summary:'28 из 41 фото загружено',loading:{i:28,n:41},items:photoItems({n:12,used:[0,1,2]})}})),
 frame('Светлая тема: загрузка идёт',1440,900,desktop({theme:'light',layout:'three',items:['l',2,'l'],topO:{home:'cloud'},railO:{summary:'12 из 41 фото загружено',loading:{i:12,n:41},items:photoItems({n:12,used:[1]})}})),
 frame('Загрузка: нет сети, вход истёк, Диск не отдал фото',1000,420,plain(1000,420,`<div style="display:grid;grid-template-columns:repeat(2,300px);gap:var(--s4);justify-content:center"><div style="width:300px;border:1px solid var(--line);border-radius:var(--r2)">${loadbar({i:12,n:41,st:'net'})}</div><div style="width:300px;border:1px solid var(--line);border-radius:var(--r2)">${loadbar({i:12,n:41,st:'auth'})}</div><div style="width:300px;border:1px solid var(--line);border-radius:var(--r2)">${loadbar({i:12,n:41,st:'stop'})}</div><div style="width:300px;border:1px solid var(--line);border-radius:var(--r2)">${loadbar({i:12,n:41,st:'server'})}</div><div style="width:300px;border:1px solid var(--line);border-radius:var(--r2)">${loadbar({i:12,n:41,st:'dl'})}</div></div>`)),
 frame('Проверка книги: фото ещё загружаются',1000,260,plain(1000,260,`<ul class="list" style="max-width:720px"><li>${lvb('i')}<span class="tx">Фото ещё загружается: разворот 2, ячейка 1</span></li><li>${lvb('i')}<span class="tx">Фото ещё загружается: разворот 2, ячейка 2</span></li></ul>`)),
 frame('Загрузка идёт: действия ждут',1000,300,plain(1000,300,`<div style="display:flex;flex-direction:column;gap:var(--s4);align-items:flex-start;max-width:720px"><div class="row"><button class="btn disabled" aria-disabled="true">${ic('layout')}Собрать автоматически</button><button class="btn disabled" aria-disabled="true">Заполнить</button><button class="btn disabled" aria-disabled="true">${ic('download')}Сохранить…</button></div><div class="tip static" role="presentation">${TP['wait-photos'][0]} (12 из 41)</div></div>`)),
 frame('Загрузка: исходы',1000,620,plain(1000,620,`<div style="display:flex;flex-direction:column;gap:var(--s3);max-width:760px">${bnr('ok','Из Яндекс.Диска подключено 41 фото')}${bnr('ok','Фото взяты из кеша')}${bnr('warn','Нет сети: загружено 12 из 41. Остальные подгрузятся, когда вы нажмёте «Продолжить»','<button class="btn">Продолжить</button>')}${bnr('warn','Яндекс.Диск не принял запрос: войдите в него снова. Загружено 12 из 41','<button class="btn">Подключить в настройках</button>')}${bnr('warn','Яндекс.Диск не отвечает. Загружено 12 из 41','<button class="btn">Продолжить</button>')}${bnr('warn','В Яндекс.Диске нет файлов: 3')}${bnr('warn','Не удалось прочитать фото: 2')}${bnr('warn','В браузере не хватило места для кеша: фото открываются, но при следующем открытии скачаются снова. Освободите место или уменьшите потолок кеша','<button class="btn">Открыть хранилища</button>')}${bnr('info','Загрузка остановлена: 12 из 41','<button class="btn">Продолжить</button>')}</div>`)),
 frame('Телефон 390: фото загружаются',390,844,app({w:390,h:844,narrow:true,tabAt:-1,topbarO:{narrow:true,home:'cloud'},banner:bnr('info','Загружаю из Яндекс.Диска: 12 из 41','<button class="btn">Остановить</button>'),mainH:`<section class="main" style="padding:var(--s3)"><div style="width:100%">${spread({layout:'three',items:['l','l','l']})}</div></section>`,filmH:film({count:16,cur:3,cap:2})})),
 frame('Конфликт версий: Яндекс.Диск',1440,720,blank(dlg('Правки есть и здесь, и в облаке',`<dl class="kv"><dt>Здесь</dt><dd>несохранённые правки · 16 разворотов</dd><dt>В Яндекс.Диске</dt><dd>вчера в 21:05 · правка 12 · 15 разворотов</dd></dl>${note('Ничего не стирается: версия, которую вы не выберете, ляжет в папку «_версии» проекта')}`,`<button class="btn">Отмена</button><button class="btn">Взять из облака</button><button class="btn primary">Оставить здесь</button>`,{wide:true}),1440,720)),
 frame('Конфликт версий: проект в папке',1440,720,blank(dlg('Правки есть и здесь, и в папке',`<dl class="kv"><dt>Здесь</dt><dd>несохранённые правки · 16 разворотов</dd><dt>В папке</dt><dd>вчера в 21:05 · правка 12 · 15 разворотов</dd></dl>${note('Ничего не стирается: версия, которую вы не выберете, ляжет в папку «_версии» проекта')}`,`<button class="btn">Отмена</button><button class="btn">Взять из папки</button><button class="btn primary">Оставить здесь</button>`,{wide:true}),1440,720)),
 frame('Конфликт версий: облачную книгу прочитать не удалось',1440,720,blank(dlg('Правки есть и здесь, и в облаке',`<dl class="kv"><dt>Здесь</dt><dd>несохранённые правки · 16 разворотов</dd><dt>В Яндекс.Диске</dt><dd>вчера в 21:05 · правка 12</dd></dl>${bnr('warn','Книгу в облаке прочитать не удалось: число разворотов неизвестно')}${note('Ничего не стирается: версия, которую вы не выберете, ляжет в папку «_версии» проекта')}`,`<button class="btn">Отмена</button><button class="btn disabled" aria-disabled="true">Взять из облака</button><button class="btn primary">Оставить здесь</button>`,{wide:true}),1440,720)),
 frame('Конфликт версий: исходы',1000,560,plain(1000,560,`<div style="display:flex;flex-direction:column;gap:var(--s3);max-width:720px">${bnr('ok','Сохранено в Яндекс.Диск «Зарайск»: ваша версия заменила облачную, прежняя лежит в «_версии»')}${bnr('ok','Открыта версия из Яндекс.Диска. Ваша прежняя лежит в «_версии»')}${bnr('warn','В Яндекс.Диске другая версия проекта: автоотправка остановлена','<button class="btn">Разобраться</button>')}${bnr('warn','В Яндекс.Диске другая версия: правки не отправлены. Они сохранены в браузере')}${bnr('bad','Не удалось сохранить прежнюю версию в «_версии»: ничего не заменено','<button class="btn">Повторить</button>')}</div>`)),
 frame('Создать заново: вопрос',1440,720,blank(dlg('Создать проект заново?',`<p style="margin:0">Папки «Зарайск» нет в Яндекс.Диске: её убрали или переименовали. Создам новую из книги и фото, открытых на этой странице.</p>${kv([['Фото на странице','41 (≈ 2,4 ГБ)'],['Свободно в Яндекс.Диске','940 ГБ из 1 ТБ']])}${note('Если вернуть старую папку из Корзины Яндекс.Диска, она останется отдельным проектом')}`,`<button class="btn">Отмена</button><button class="btn primary">Создать</button>`,{wide:true}),1440,720)),
 frame('Создать заново: на странице нет фото',1440,720,blank(dlg('Создать проект заново?',`<p style="margin:0">Папки «Зарайск» нет в Яндекс.Диске.</p>${bnr('warn','Фото на странице нет, проект создастся только с книгой. Если папку убрали случайно, верните её из Корзины Яндекс.Диска')}`,`<button class="btn">Отмена</button><button class="btn primary">Создать только с книгой</button>`,{wide:true}),1440,720)),
 frame('Создать заново: исходы',1000,460,plain(1000,460,`<div style="display:flex;flex-direction:column;gap:var(--s3);max-width:720px">${bnr('warn','Проект «Зарайск» не найден в Яндекс.Диске','<button class="btn">Создать заново</button>')}${bnr('ok','Проект «Зарайск» создан заново в Яндекс.Диске: книга и 41 фото')}${bnr('warn','Проект «Зарайск» создан заново в Яндекс.Диске: книга и 38 фото. Не хватает файлов: 3')}${bnr('bad','Нет сети. Проверьте подключение и повторите. Проект не создан')}</div>`)),
 frame('Телефон 390: настройки, хранилища',390,844,blank(dlg('Настройки',setSeg(2)+storConn,`<button class="btn primary">Готово</button>`,{wide:true}),390,844)),
 frame('Светлая тема',1440,720,blank(dlg('Где хранить проект?',homeBody('folder'),`<button class="btn">Отмена</button><button class="btn primary">Создать и скопировать фото</button>`,{wide:true}),1440,720).replace('data-theme="dark"','data-theme="light"')),
]);

/* ---------- V5: фото в проекте и папка проекта; Яндекс.Диск как родной (ЛОГИКА §51.10) ---------- */
const mini=(t)=>bnr('ok',t);
const rowChk=(t,m,badge='')=>`<li><span style="flex:1"><b>${t}</b><br><small class="hint">${m}</small></span>${badge}</li>`;
const addSummary=(rows)=>kv(rows);
const addDlg=(body,foot,title='Добавить фото из папки',o={})=>blank(dlg(title,body,foot,{wide:true,...o}),o.w||1440,o.h||720);
const ydRow=(t,m,badge='',acts='')=>`<li class="storrow wrap">${ic('book')}<div class="tx"><b>${t}</b><small>${m}</small></div>${badge}<div class="acts">${acts}</div></li>`;
const ydActs='<button class="btn">Открыть</button><button class="btn">Скачать на диск</button><button class="btn"'+tip('yd-rename')+'>Переименовать</button><button class="btn icon ghost" aria-label="Удалить"'+tip('yd-delete')+'>'+ic('trash')+'</button>';
const ydTop=(path)=>`<div class="row" style="align-items:center"><span class="hint">Яндекс.Диск ›</span><b>${path}</b><span class="sp"></span><span class="hint">Свободно 940 ГБ</span></div>`;
const phCard=(n,m,sel)=>`<li class="storrow">${ic('image')}<div class="tx"><b>${n}</b><small>${m}</small></div>${sel?'':'<button class="btn icon ghost" aria-label="Убрать"'+tip('photos-remove')+'>'+ic('trash')+'</button>'}</li>`;
board('V5','Фото и папка проекта; Яндекс.Диск как родной','Логика §51.10','Папка проекта — источник правды. «Добавить фото из папки…» сначала показывает итог (новых, уже есть, повторы, объём) и копирует только новое. Новые файлы, положенные в `photos/` вручную, попадают в список сами; пропавшие не стираются из книги, а получают метку и вопрос. Убрать фото: из проекта и из папки (файл уходит в `photos/_убрано/`) или только из проекта; стоящее в разворотах сначала очищают. «Сохранить» пишет разность: без правок ничего не записывается. Яндекс.Диск: обзор проектов и фото, создание, добавление, удаление (в корзину Диска) прямо из конструктора; подключение — в «Настройках».',[
 frame('Меню «Добавить фото»',1000,480,plain(1000,480,`<div style="position:relative;width:340px;margin-bottom:260px"><button class="btn">${ic('folder')}Добавить фото${ic('chev')}</button><div class="menu-pop" role="menu" style="top:calc(100% + 4px);left:0;position:absolute">${menuItem('folder','Из папки…',{sub:'Копируем в папку проекта только новые'})}${menuItem('image','Файлы…',{sub:'Выбрать отдельные фото'})}<div class="dd-sep"></div><div class="dd-o" role="menuitem"${tip('photos-check')}>${ic('cycle')}<span class="v">Проверить папку проекта<small>Новые и пропавшие фото</small></span></div><div class="dd-o" role="menuitem"${tip('clean-removed')}>${ic('trash')}<span class="v">Очистить «_убрано»…<small>Файлы, убранные из проекта</small></span></div></div></div>`)),
 frame('Итог перед добавлением: есть новые',1440,720,addDlg(addSummary([['Папка','Фото_Зарайск_ещё (27 файлов)'],['Новых','24'],['Уже в проекте','3 · пропускаем'],['Повторы по содержимому','1 · пропускаем'],['Скопируется','≈ 0,9 ГБ']])+note('Фото попадут в список. В развороты они не ставятся'),`<button class="btn">Отмена</button><button class="btn primary">Добавить 24</button>`)),
 frame('Итог: нового нет',1440,420,addDlg(bnr('info','Новых фото нет: все 27 уже есть в проекте'),`<button class="btn primary">Понятно</button>`,'Добавить фото из папки',{h:420})),
 frame('Копирование новых',1440,720,addDlg(`<div class="bar"><i style="width:46%"></i></div><p style="margin:0">Фото 11 из 24 · 0,4 из 0,9 ГБ</p>`,`<button class="btn">Остановить</button>`,'Добавляю фото…',{close:false})),
 frame('Готово',1440,720,addDlg(bnr('ok','Добавлено 24 фото (0,9 ГБ). Пропущено: 3 уже были, 1 повтор')+note('Они лежат в папке проекта: «Сохранить» ничего лишнего не перепишет'),`<button class="btn primary">Готово</button>`,'Фото добавлены')),
 frame('Не хватило места',1440,720,addDlg(bnr('bad','Не хватило места: скопировано 9 из 24 фото. Эти 9 в проекте, остальные можно добавить позже')+note('Освободите место и снова выберите ту же папку: уже скопированное пропустим'),`<button class="btn">Закрыть</button><button class="btn primary">Выбрать другую папку</button>`,'Не удалось добавить')),
 frame('Новые файлы в папке проекта: подхвачены сами',1440,300,plain(1440,300,`<div style="width:100%;max-width:960px">${bnr('ok','В папке проекта новых фото: 5. Добавлены в список')}</div>`)),
 frame('Пропали из папки: вопрос',1440,720,addDlg(`<p style="margin:0">Из папки проекта пропали 2 фото. Книга не менялась.</p><ul class="list" style="gap:var(--s2)">${rowChk('IMG_4021.jpg','Стоит в 2 разворотах')}${rowChk('IMG_4033.jpg','В разворотах не стоит')}</ul><p class="hint" style="margin:0">Фото, стоящие в разворотах, остаются в проекте: верните файл в папку или очистите ячейки</p>`,`<button class="btn">Оставить как есть</button><button class="btn primary" aria-disabled="false">Убрать из проекта (1)</button>`,'Фото пропали из папки')),
 frame('Метка «Нет файла» в списке',1000,420,plain(1000,420,`<ul class="list" style="gap:var(--s2);width:100%;max-width:640px">${phCard('IMG_4021.jpg','Нет файла в папке проекта')}${phCard('IMG_4022.jpg','6000×4000 · 8,1 МБ')}</ul>`)),
 frame('Убрать фото: два варианта',1440,720,addDlg(`<p style="margin:0">Фото IMG_4021.jpg уйдёт из проекта.</p><div class="field"><button class="btn choice" aria-pressed="true" style="height:auto;padding:var(--s3);text-align:left"><span><b>Из проекта и из папки</b><br><span class="hint" style="white-space:normal">Файл уйдёт в photos/_убрано/ при ближайшем сохранении. Вернуть можно вручную</span></span></button><button class="btn choice" aria-pressed="false" style="height:auto;padding:var(--s3);text-align:left"><span><b>Только из проекта</b><br><span class="hint" style="white-space:normal">Файл останется в папке и при проверке снова появится в списке</span></span></button></div>`,`<button class="btn">Отмена</button><button class="btn danger">Убрать</button>`,'Убрать фото')),
 frame('Убрать фото: стоит в разворотах',1440,420,addDlg(bnr('warn','Фото IMG_4021.jpg стоит в 2 местах. Сначала очистите эти ячейки: кнопка «Найти на развороте» на карточке фото покажет, где оно стоит'),`<button class="btn primary">Понятно</button>`,'Убрать фото',{h:420})), frame('Сохранить: записана разность',1000,260,plain(1000,260,`<div style="display:flex;flex-direction:column;gap:var(--s3);align-items:flex-start">${mini('Сохранено в папку «Зарайск»: 3 новых фото и книга')}${mini('Уже сохранено: ничего не изменилось')}</div>`)),
 frame('Повтор по содержимому',1440,300,plain(1440,300,`<div style="width:100%;max-width:960px">${bnr('info','Пропущено повторов: 3. Эти фото уже есть под другими именами, второй раз не копируем')}</div>`)),
 frame('Очистить «_убрано»: папка',1440,720,addDlg(`<p style="margin:0">В photos/_убрано 14 файлов (0,5 ГБ). Они удалятся насовсем, вернуть будет нельзя.</p><ul class="list" style="gap:var(--s2)">${foundRow('_убрано','14 файлов · 0,5 ГБ',true)}${foundRow('_версии','3 копии книги · 0,1 МБ',false)}</ul>`,`<button class="btn">Отмена</button><button class="btn danger">Удалить 14 файлов</button>`,'Очистить служебные папки')),
 frame('Очистить «_убрано»: Яндекс.Диск',1440,720,addDlg(`<p style="margin:0">В photos/_убрано 14 файлов (0,5 ГБ). Они уйдут в корзину Яндекс.Диска, оттуда их можно вернуть.</p><ul class="list" style="gap:var(--s2)">${foundRow('_убрано','14 файлов · 0,5 ГБ',true)}</ul>`,`<button class="btn">Отмена</button><button class="btn danger">Убрать 14 файлов в корзину</button>`,'Очистить служебные папки')),
 frame('Очистить «_убрано»: пусто',1440,420,addDlg(bnr('info','В «_убрано» пусто: чистить нечего'),`<button class="btn primary">Понятно</button>`,'Очистить служебные папки',{h:420})),
 frame('Очистить «_убрано»: исходы',1000,300,plain(1000,300,`<div style="display:flex;flex-direction:column;gap:var(--s3);max-width:720px">${bnr('ok','Очищено: убрано 14 файлов (0,5 ГБ)')}${bnr('warn','Убрано 9 из 14. Остальные остались','<button class="btn">Повторить</button>')}</div>`)),
 frame('Яндекс.Диск: проекты',1440,720,addDlg(ydTop('Конструктор фотокниг')+`<ul class="list" style="gap:var(--s2)">${ydRow('Осенний Зарайск 2026','16 разворотов · 2,4 ГБ · вчера в 21:05','',ydActs)}${ydRow('Свадьба','24 разворота · 0,7 ГБ · 12 октября','',ydActs)}</ul>`,`<button class="btn">${ic('plus')}Создать проект из текущей книги</button><button class="btn primary">Закрыть</button>`,'Из Яндекс.Диска')),
 frame('Яндекс.Диск: проекты, телефон 390',390,760,addDlg(ydTop('Конструктор фотокниг')+`<ul class="list" style="gap:var(--s2)">${ydRow('Осенний Зарайск 2026','16 разворотов · 2,4 ГБ · вчера в 21:05','<span class="badge info txt">Открыт сейчас</span>',ydActs)}${ydRow('Свадьба','24 разворота · 0,7 ГБ · 12 октября','',ydActs)}</ul>`,`<button class="btn">${ic('plus')}Создать проект из текущей книги</button><button class="btn primary">Закрыть</button>`,'Из Яндекс.Диска',{w:390,h:760})),
 frame('Яндекс.Диск: проекты на новом компьютере',1440,720,addDlg(ydTop('Конструктор фотокниг')+`<ul class="list" style="gap:var(--s2)">${ydRow('Осенний Зарайск 2026','16 разворотов · 2,4 ГБ · вчера в 21:05','<span class="badge info txt">Открыт сейчас</span>','<button class="btn disabled" aria-disabled="true">Открыт</button><button class="btn disabled" aria-disabled="true"'+tip('yd-rename-busy')+'>Переименовать</button><button class="btn icon ghost disabled" aria-disabled="true" aria-label="Удалить">'+ic('trash')+'</button>')}${ydRow('Свадьба','24 разворота · 0,7 ГБ · 12 октября','',ydActs)}${ydRow('Поездка','Не удалось прочитать','<span class="badge warn txt">Не открыть</span>','')}</ul>`,`<button class="btn">${ic('plus')}Создать проект из текущей книги</button><button class="btn primary">Закрыть</button>`,'Из Яндекс.Диска')),
 frame('Яндекс.Диск: переименовать',1440,420,addDlg(`<div class="field"><label>Новое название</label><input class="inp" value="Свадьба 2025" aria-label="Новое название"></div>`+note('Изменится название книги и имя папки в Яндекс.Диске. Имя занято — добавим _2'),`<button class="btn">Отмена</button><button class="btn primary">Переименовать</button>`,'Переименовать проект',{h:420})),
 frame('Яндекс.Диск: список не получен',1440,420,addDlg(bnr('warn','Не удалось получить список: нет сети','<button class="btn">Повторить</button>'),`<button class="btn primary">Закрыть</button>`,'Из Яндекс.Диска',{h:420})),
 frame('Яндекс.Диск: проектов нет',1440,420,addDlg(bnr('info','В Яндекс.Диске проектов нет. Первый появится после «Сохранить…» → «В Яндекс.Диске»'),`<button class="btn primary">Закрыть</button>`,'Из Яндекс.Диска',{h:420})),
 frame('Яндекс.Диск: удалить проект',1440,720,addDlg(bnr('warn','Проект «Свадьба» уйдёт в корзину Яндекс.Диска. Оттуда его можно вернуть в течение 30 дней'),`<button class="btn">Отмена</button><button class="btn danger">В корзину</button>`,'Удалить проект')),
 frame('Яндекс.Диск: удалить нельзя (у проекта здесь дом «Яндекс.Диск»)',1440,420,addDlg(bnr('warn','Проект «Свадьба» привязан к этому браузеру: у него дом «Яндекс.Диск». Сначала выберите другой дом, иначе книга останется без места'),`<button class="btn primary">Понятно</button>`,'Удалить проект',{h:420})),
 frame('Яндекс.Диск не подключён',1440,420,addDlg(bnr('info','Яндекс.Диск не подключён. Его подключают в «Настройках»','<button class="btn primary">Подключить в настройках</button>'),`<button class="btn primary">Закрыть</button>`,'Из Яндекс.Диска',{h:420})),
 frame('Телефон 390: итог перед добавлением',390,844,addDlg(addSummary([['Новых','24'],['Уже в проекте','3'],['Скопируется','0,9 ГБ']]),`<button class="btn">Отмена</button><button class="btn primary">Добавить 24</button>`,'Добавить фото',{w:390,h:844})),
 frame('Светлая тема',1440,720,addDlg(addSummary([['Новых','24'],['Уже в проекте','3 · пропускаем'],['Скопируется','0,9 ГБ']]),`<button class="btn">Отмена</button><button class="btn primary">Добавить 24</button>`).replace('data-theme="dark"','data-theme="light"')),
]);
const GROUPS=[['Сохранение и проекты',['V1','V2','V3','V4','V5','V6','V7','V8']],['Рабочий экран',['A1','A2','A3','A4','A5','A7','A6','O1','U1']],['Обложка',['B1','B2','J2']],['Книга и файлы',['C1','C2','N1','S1','P1','P2','P3','P4','C3','C4','C5','C6','K1']],['Панели и холст',['H1','H2','J1','L1','M1','K2','T1','T2','T3','Q1','Q2','Q3']],['Фото и экспорт',['R1','R2','R3']],['Листалка и форматы',['I2','I1']],['Адаптация под экраны',['Z1','Z2','Z3','Z4','Z5','Z6']],['Система',['D2','D1','E1','F1','G1','W1','X1','X2']]];
/* ---------- §55: автосохранение, кружок, доступ к проекту в облаке ---------- */
const autoBlock=({on=true,min='2',err='',dis=''}={})=>`<div class="field"><span class="lbl" style="font-size:var(--fs-sm);color:var(--text)"${tip('set-autosave')}>Автосохранение</span></div>
 <label class="check"${dis?' aria-disabled="true"':''}><input type="checkbox"${on&&!dis?' checked':''}${dis?' disabled':''}>Сохранять проект автоматически</label>
 <div class="field"><label>Каждые, минут</label><div class="row"><input class="inp${err?' err':''}" inputmode="numeric" value="${min}" style="width:88px"${on&&!dis?'':' disabled'}${err?' aria-invalid="true"':''} aria-label="Каждые, минут"><span class="hint">от 1 до 60 · по умолчанию 2</span></div>${err?`<span class="hint err" role="alert">${err}</span>`:''}</div>
 <span class="hint">${dis||'Проект записывается туда, где он лежит: в папку или в Яндекс.Диск. Кеш браузера пишется всегда, поэтому правки не пропадут, даже если закрыть вкладку'}</span>
 <div class="row"><button class="btn"${tip('set-reset')}${dis?' aria-disabled="true"':''}>Вернуть по умолчанию</button></div>`;
const autoDlg=(o={},theme='dark')=>blank(dlg('Настройки',setSeg(2)+autoBlock(o)+'<hr style="border:0;border-top:1px solid var(--line);width:100%">'+storConn,'<button class="btn primary">Готово</button>',{wide:true}),1440,720).replace('data-theme="dark"',`data-theme="${theme}"`);
const URL_SAMPLE='https://disk.yandex.ru/d/Ab3kL9xQw2Zpm';
const SH_WHO='Любой, у кого есть ссылка, сможет открыть папку проекта и скачать книгу и все фото. Закрыть доступ можно здесь же';
const shCloud=(st)=>{
 const row=(small,btn='')=>`<div class="storrow">${ic('link')}<div class="tx"><b>Ссылка на проект в Яндекс.Диске</b><small>${small}</small></div>${btn}</div>`;
 const open=`<div class="field"><input class="inp" readonly value="${URL_SAMPLE}" aria-label="Ссылка на проект"></div><div class="row"><button class="btn primary">${ic('link')}Скопировать ссылку</button><button class="btn"${tip('share-cloud-close')}>Закрыть доступ</button></div>`;
 const appRow=`<div class="storrow">${ic('link')}<div class="tx"><b>Ссылка для конструктора</b><small>Открывает книгу в этом приложении: без входа в Яндекс, даже на телефоне</small></div><button class="btn"${tip('share-cloud-app')}>Скопировать</button></div>`;
 const go=(t)=>`<div class="row"><button class="btn primary"${tip('share-cloud-link')}>${ic('link')}${t}</button></div>`;
 const OPEN_SMALL='Доступ открыт: по ссылке можно смотреть папку проекта и скачивать файлы без входа';
 if(st==='closed')return row(SH_WHO)+go('Открыть доступ и скопировать ссылку');
 if(st==='dirty')return row(SH_WHO)+bnr('info','Есть несохранённые изменения: перед открытием доступа проект будет сохранён в Яндекс.Диск')+go('Сохранить, открыть доступ и скопировать ссылку');
 if(st==='open')return row(OPEN_SMALL)+open+appRow;
 if(st==='copied')return row(OPEN_SMALL)+bnr('ok','Ссылка скопирована')+open+appRow;
 if(st==='nocopy')return row('Доступ открыт')+bnr('warn','Скопируйте адрес из поля: браузер не дал записать его в буфер')+open+appRow;
 if(st==='closed-ok')return row('Любой, у кого есть ссылка, сможет открыть папку проекта и скачать книгу и все фото')+bnr('ok','Доступ закрыт. Прежняя ссылка больше не работает')+go('Открыть доступ и скопировать ссылку');
 if(st==='check')return row('Проверяю доступ…')+`<div class="row"><button class="btn primary" aria-disabled="true">${ic('link')}Открыть доступ и скопировать ссылку</button></div>`;
 if(st==='net')return row(SH_WHO)+bnr('warn','Нет связи с Яндекс.Диском. Доступ не изменён')+`<div class="row"><button class="btn">Повторить</button></div>`;
 if(st==='auth')return row(SH_WHO)+bnr('warn','Яндекс.Диск не подключён','<button class="btn">Подключить в настройках</button>');
 if(st==='lost')return row('')+bnr('bad','Проект не найден в Яндекс.Диске','<button class="btn">Создать заново</button>');
 if(st==='busy')return row(SH_WHO)+bnr('warn','Яндекс.Диск не отвечает. Повторите позже')+`<div class="row"><button class="btn">Повторить</button></div>`;
 if(st==='savefail')return row(SH_WHO)+bnr('bad','Проект не сохранён: в Яндекс.Диске не хватает места. Доступ не открыт')+`<div class="row"><button class="btn primary" aria-disabled="true">${ic('link')}Сохранить, открыть доступ и скопировать ссылку</button></div>`;
 return `<div class="storrow">${ic('cloud')}<div class="tx"><b>Ссылка на проект в Яндекс.Диске</b><small>Доступна для проектов в Яндекс.Диске</small></div><button class="btn">Где хранить проект…</button></div>`;
};
const JS_LINK=`<div class="storrow">${ic('link')}<div class="tx"><b>Ссылка на макет без фото</b><small>Для коротких книг (1–3 разворота). Фото по ссылке не передаются</small></div><button class="btn">Скопировать</button></div>`;
const shPack=`<p style="margin:0">В пакет войдут: <b>16 разворотов, 41 фото, ≈ 2,4 ГБ</b></p><div class="field"><label>Имя папки</label><input class="inp" value="Осенний Зарайск" maxlength="60" aria-label="Имя папки"><small class="hint">Внутри выбранной папки появится «Осенний_Зарайск»: макет, фото и пакет.json. Папку можно заархивировать и передать</small></div>`;
const shFoot=`<button class="btn">Отмена</button><button class="btn primary">${ic('folder')}Выбрать место и записать</button>`;
const shDlg=(st,{js=false,w=1440,h=860,theme}={})=>{const o=sv('Сохранить: поделиться',shCloud(st)+(js?JS_LINK:'')+'<hr style="border:0;border-top:1px solid var(--line);width:100%">'+shPack,shFoot,{w,h});return theme?o.replace('data-theme="dark"',`data-theme="${theme}"`):o;};
board('V6','Автосохранение и кружок «есть несохранённое»','Логика §55.1, §55.2, §55.3','Настройка в «Настройки» → «Хранилища» → «Автосохранение»: переключатель и число минут (1–60, по умолчанию 2). Таймер записывает проект туда, где он лежит (папка, Яндекс.Диск, файл с выданным правом) без сообщений. Проект, который нигде не записан, остаётся в кеше браузера: кеш пишется всегда, через 1,5 с после правки, и от настройки не зависит. На кнопке «Сохранить» горит кружок, пока есть несохранённое; доступное имя кнопки добавляет «есть несохранённые изменения». Автосохранение выключено — кружок и подпись «Не сохранено в …» остаются до нажатия «Сохранить».',[
 frame('Настройки → Хранилища: автосохранение включено, 2 минуты',1440,720,autoDlg()),
 frame('Автосохранение выключено: поле минут неактивно',1440,720,autoDlg({on:false})),
 frame('Неверное число',1440,720,autoDlg({min:'0',err:'Введите целое число от 1 до 60'})),
 frame('Книга только для чтения: автосохранения нет',1440,720,autoDlg({dis:'Книга открыта только для чтения: сохранять нечего'})),
 frame('Светлая тема',1440,720,autoDlg({min:'5'},'light')),
 frame('Телефон 390: блок «Автосохранение»',390,844,blank(dlg('Настройки',setSeg(2)+autoBlock({min:'2'}),'<button class="btn primary">Готово</button>',{wide:true}),390,844)),
 frame('Шапка: кружок на «Сохранить» при каждом состоянии, где есть несохранённое',1440,stripH(7),strip([
  ['Папка · сохранено: кружка нет',{}],
  ['Папка · есть правки: кружок',{save:'Не сохранено в папку «Зарайск»',state:'dirty'}],
  ['Яндекс.Диск · есть правки: кружок',{home:'cloud',save:'Не сохранено в Яндекс.Диск «Зарайск»',state:'dirty'}],
  ['Яндекс.Диск · не отправлено: кружок',{home:'cloud',save:'Не отправлено в Яндекс.Диск «Зарайск» · нет сети',state:'queue',access:true,act:'send'}],
  ['Проект только в браузере: кружок до выбора места',{home:'browser',save:'Есть в браузере, в файл не сохранено',state:'dirty'}],
  ['Ошибка записи: кружок',{save:'Ошибка сохранения',state:'err'}],
  ['Телефон 390 · кружок на значке',{narrow:true,save:'Не сохранено в папку «Зарайск»',state:'dirty'},390]])),
 frame('Светлая тема: кружок',1440,100,`<div data-theme="light" style="width:1440px;background:var(--bg);padding:12px;box-sizing:border-box;font-family:var(--font-ui)"><div class="app" data-theme="light" style="display:block;width:1416px;height:var(--topbar-h);--spread-ar:${SW}/${SH}">${topbar({save:'Не сохранено в папку «Зарайск»',state:'dirty'})}</div></div>`),
]);
board('V7','«Поделиться»: доступ к проекту в Яндекс.Диске','Логика §55.4','Если проект лежит в Яндекс.Диске, первым блоком идёт «Ссылка на проект в Яндекс.Диске»: «Открыть доступ и скопировать ссылку» — согласие на публикацию папки проекта (книга и все фото) всем, у кого есть ссылка. Открытый доступ показывает адрес, «Скопировать ссылку» и «Закрыть доступ». Несохранённое перед открытием записывается. Ссылки на макет без фото у такого проекта нет; у проекта в папке или в браузере блок предлагает «Где хранить проект…», а ссылка на макет остаётся. Получатель видит страницу Яндекс.Диска с папкой проекта; открыть книгу в конструкторе по этой ссылке пока нельзя.',[
 frame('Доступ закрыт',1440,860,shDlg('closed')),
 frame('Есть несохранённое: сначала запись',1440,860,shDlg('dirty')),
 frame('Доступ открыт',1440,860,shDlg('open')),
 frame('Ссылка скопирована',1440,860,shDlg('copied')),
 frame('Буфер не принял: адрес в поле',1440,860,shDlg('nocopy')),
 frame('Доступ закрыт: прежняя ссылка не работает',1440,860,shDlg('closed-ok')),
 frame('Проверяю доступ',1440,860,shDlg('check')),
 frame('Нет связи: доступ не изменён',1440,860,shDlg('net')),
 frame('Яндекс.Диск не подключён',1440,860,shDlg('auth')),
 frame('Сервер не отвечает',1440,860,shDlg('busy')),
 frame('Проект не найден в Яндекс.Диске',1440,860,shDlg('lost')),
 frame('Не удалось сохранить перед открытием: доступ не открыт',1440,860,shDlg('savefail')),
 frame('Проект в папке или в браузере: блок предлагает переехать, ссылка на макет остаётся',1440,860,shDlg('nocloud',{js:true})),
 frame('Телефон 390: доступ открыт',390,844,sv('Сохранить: поделиться',shCloud('open'),'<button class="btn">Закрыть</button>',{w:390,h:844})),
 frame('Светлая тема: доступ открыт',1440,860,shDlg('open',{theme:'light'})),
]);

/* ---------- §56: открыть книгу по ссылке на папку в Яндекс.Диске ---------- */
const YD_LINK='https://disk.yandex.ru/d/Ab3kL9xQw2Zpm';
const ydField=(v='',err='')=>`<div class="field"><label>Ссылка на папку</label><input class="inp${err?' err':''}" value="${v}" placeholder="https://disk.yandex.ru/d/…"${err?' aria-invalid="true"':''} aria-label="Ссылка на папку Яндекс.Диска">${err?`<span class="hint err" role="alert">${err}</span>`:''}</div><span class="hint">Ссылку присылает тот, кто открыл доступ в «Поделиться». Открывайте только ссылки от тех, кому доверяете</span>`;
const ydFoot=(main='Проверить',off=false)=>`<button class="btn">Отмена</button><button class="btn primary"${off?' aria-disabled="true"':''}>${main}</button>`;
const ydDlg=(body,foot,{w=1440,h=720,theme,close=true}={})=>{const o=sv('Открыть по ссылке Яндекс.Диска',body,foot,{w,h,close});return theme?o.replace('data-theme="dark"',`data-theme="${theme}"`):o;};
const ydAsk=(big=false)=>`<div class="storrow">${ic('book')}<div class="tx"><b>Осенний Зарайск</b><small>35 фото, ${big?'1,3 ГБ':'412 МБ'}. Будет скачано в браузер, на Диске ничего не меняется</small></div></div>${big?bnr('info','Это много: на телефоне и по мобильной сети лучше дождаться Wi-Fi'):''}<span class="hint">Откроется как новая книга: правки на Диск не уходят. Фото в браузере не запоминаются, после перезагрузки нужна эта же ссылка</span>`;
const ydRun=(t,pct)=>`<div class="bar"><i style="width:${pct}%"></i></div><p style="margin:0">${t}</p>`;
const ydErr=(t,retry=false)=>ydField(YD_LINK)+bnr('warn',t,retry?'<button class="btn">Повторить</button>':'');
board('V8','Открыть книгу по ссылке на папку в Яндекс.Диске','Логика §56','Новый способ получить книгу: ссылка на папку проекта из «Поделиться» (§55.4). Пункт «По ссылке Яндекс.Диска…» стоит в меню открытия проекта рядом с «Пакет книги…», в том числе на телефоне, или ссылка из «Поделиться» с #yd= открывает то же окно с уже вставленным адресом. Вход в Яндекс не нужен, Диск не подключается. Сначала проверка ссылки, потом размер и согласие, потом скачивание с кнопкой «Остановить»; книга открывается как новая копия, наполовину ничего не открывается. Ошибки не меняют ничего. В «Поделиться» при открытом доступе добавлена строка «Ссылка для конструктора».',[
 frame('Шаг 1. Ссылка: пусто',1440,720,ydDlg(ydField(),ydFoot('Проверить',true))),
 frame('Шаг 1. Ссылка вставлена',1440,720,ydDlg(ydField(YD_LINK),ydFoot())),
 frame('Не ссылка Яндекс.Диска (без сети)',1440,720,ydDlg(ydField('https://example.com/book','Это не ссылка Яндекс.Диска. Вставьте адрес вида disk.yandex.ru/d/…'),ydFoot())),
 frame('Шаг 2. Проверяю ссылку',1440,720,ydDlg(ydRun('Проверяю ссылку…',20),'<button class="btn">Отмена</button>',{close:false})),
 frame('Шаг 3. Размер и согласие',1440,720,ydDlg(ydAsk(),ydFoot('Скачать и открыть'))),
 frame('Шаг 3. Много: предупреждение про Wi-Fi',1440,720,ydDlg(ydAsk(true),ydFoot('Скачать и открыть'))),
 frame('Шаг 4. Скачивание',1440,720,ydDlg(ydRun('Читаю книгу: 12 из 35',34),'<button class="btn">Остановить</button>',{close:false})),
 frame('Итог: книга открыта (баннер на экране)',1440,160,`<div class="app no-panel" data-theme="dark" style="width:1440px;padding:12px;box-sizing:border-box;display:block">${bnr('ok','Готовая книга открыта: Осенний Зарайск')}</div>`),
 frame('Итог: не нашлось части фото',1440,160,`<div class="app no-panel" data-theme="dark" style="width:1440px;padding:12px;box-sizing:border-box;display:block">${bnr('warn','Готовая книга открыта: Осенний Зарайск. Не найдено 2 фото','<button class="btn">Указать папку</button>')}</div>`),
 frame('Ссылка не работает: доступ закрыт или папку удалили',1440,720,ydDlg(ydErr('Ссылка не работает: доступ закрыт или папку удалили. Попросите прислать новую'),ydFoot())),
 frame('В папке нет проекта',1440,720,ydDlg(ydErr('В этой папке нет проекта конструктора. Нужна ссылка на папку проекта'),ydFoot())),
 frame('Нет связи: ничего не открыто',1440,720,ydDlg(ydErr('Нет связи с Яндекс.Диском. Ничего не открыто',true),ydFoot())),
 frame('Диск не отвечает',1440,720,ydDlg(ydErr('Яндекс.Диск не отвечает. Повторите позже',true),ydFoot())),
 frame('Диск ограничил скачивание',1440,720,ydDlg(ydErr('Яндекс.Диск ограничил скачивание по этой ссылке. Попробуйте позже',true),ydFoot())),
 frame('Файлы не скачались',1440,720,ydDlg(ydErr('Не удалось скачать файлы по ссылке. Попробуйте ещё раз или скачайте папку с Диска и откройте её через «Открыть пакет»',true),ydFoot())),
 frame('Остановлено человеком',1440,160,`<div class="app no-panel" data-theme="dark" style="width:1440px;padding:12px;box-sizing:border-box;display:block">${bnr('info','Остановлено. Книга не открыта')}</div>`),
 frame('Телефон 390: согласие',390,844,ydDlg(ydAsk(true),ydFoot('Скачать и открыть'),{w:390,h:844})),
 frame('Телефон 390: ошибка',390,844,ydDlg(ydErr('Нет связи с Яндекс.Диском. Ничего не открыто',true),ydFoot(),{w:390,h:844})),
 frame('Светлая тема: согласие',1440,720,ydDlg(ydAsk(),ydFoot('Скачать и открыть'),{theme:'light'})),
 frame('«Поделиться»: строка «Ссылка для конструктора» при открытом доступе',1440,860,shDlg('open')),
]);
/* ---------- §57: инструкция внутри приложения ---------- */
const HELP_TOC=[['0','Начало',['Что это за программа','Из чего состоит рабочий экран','Первый запуск и обучение']],['1','Книга',['Создать новую книгу','Форматы и число разворотов']],['3','Разворот',['Выбрать раскладку разворота','Поля и зазоры между фото','Подвинуть кадр и повернуть фото']],['8','Печать',['Сохранить книгу для печати']]];
const helpPage=({w=1440,h=900,theme='dark',phone=false}={})=>{
 const toc=`<nav aria-label="Содержание" style="${phone?'padding:var(--s3);border-bottom:1px solid var(--line)':'width:280px;flex:none;padding:var(--s4);border-right:1px solid var(--line);overflow:hidden'}">${HELP_TOC.map(([n,t,items])=>`<div style="font-weight:600;margin:var(--s3) 0 var(--s1)">${n}. ${t}</div>${phone&&n!=='0'?'':items.map((x,i)=>`<div style="padding:2px 0 2px var(--s3);font-size:var(--fs-sm);${n==='3'&&i===0?'color:var(--accent);font-weight:600':'color:var(--text-muted)'}">${n}.${i+1} ${x}</div>`).join('')}`).join('')}</nav>`;
 const shot=`<div style="position:relative;border:1px solid var(--line);border-radius:var(--r1);background:var(--surface);height:${phone?150:260}px;margin:var(--s3) 0;display:grid;place-items:center;color:var(--text-muted);font-size:var(--fs-sm)">Снимок экрана: вкладка «Макеты»<span style="position:absolute;left:30%;top:32%;width:24px;height:24px;border-radius:50%;background:var(--accent);color:var(--text-on-accent);display:grid;place-items:center;font-weight:700">1</span></div>`;
 const art=`<article style="flex:1;padding:${phone?'var(--s3)':'var(--s5) var(--s6)'};max-width:46rem;overflow:hidden"><h1 style="font-size:${phone?'1.3rem':'1.6rem'};margin:0 0 var(--s2)">3.1 Выбрать раскладку разворота</h1><p style="color:var(--text-muted);margin:0">Раскладка — расположение ячеек на развороте.</p><h3 style="margin:var(--s4) 0 var(--s2)">Шаги</h3><ol style="padding-left:1.3rem;line-height:1.6"><li>Откройте вкладку «Макеты».</li><li>Нажмите раскладку, которая подходит.</li><li>Перетащите фото из колонки «Фото» в ячейку.</li></ol>${shot}<div style="color:var(--text-muted);font-size:var(--fs-sm)">Рисунок 1. Вкладка «Макеты»: раскладки</div></article>`;
 return `<div data-theme="${theme}" style="width:${w}px;height:${h}px;background:var(--bg);color:var(--text);font-family:var(--font-ui);display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box"><header style="display:flex;align-items:center;gap:var(--s3);padding:0 var(--s4);height:var(--topbar-h);border-bottom:1px solid var(--line);flex:none"><b>Инструкция</b><span style="color:var(--text-muted);font-size:var(--fs-sm)">версия ${VER}</span></header><div style="display:flex;flex:1;min-height:0;${phone?'flex-direction:column':''}">${toc}${art}</div></div>`;
};
board('X1','Инструкция внутри приложения','Логика §57','Кнопка «Открыть» в «Настройки» → «О приложении» открывает инструкцию отдельной страницей в новой вкладке. Страница лежит в приложении, работает без сети и совпадает с его версией. Вид: содержание слева (на телефоне сверху), тема справа, тема оформления по системе. Если страница не нашлась или браузер не дал открыть вкладку, под шапкой появляется сообщение.',[
 frame('«Настройки» → «О приложении»: строка «Инструкция»',900,820,setDlg(setAbout(),{h:820})),
 frame('Страница инструкции, 1440, тёмная',1440,900,helpPage()),
 frame('Страница инструкции, светлая',1440,900,helpPage({theme:'light'})),
 frame('Телефон 390: содержание сверху, тема ниже',390,844,helpPage({w:390,h:844,phone:true})),
 frame('Телефон 390: «О приложении»',390,844,setPhone(setAbout({phone:true}))),
 frame('Страница не нашлась: сообщение под шапкой',1440,900,desktop({banner:bn('warn','Инструкция не нашлась. Обновите приложение')})),
 frame('Браузер не дал открыть вкладку',1440,900,desktop({banner:bn('warn','Браузер не дал открыть вкладку. Разрешите всплывающие окна для этого сайта')})),
]);
const qbtn=()=>`<button class="btn icon ghost" aria-label="${TP['help-ctx'][0]}"${tip('help-ctx')}>${ic('q')}</button>`;
const dlgQ=(title,body,foot,o)=>dlg(title,body,foot,o).replace('</h3>','</h3>'+qbtn());
const helpAskDlg=({err='',retry=false,sheet=false,chk=false}={})=>`<div class="scrim${sheet?' sheet':''}" style="z-index:30"><div class="dialog" role="dialog" aria-modal="true" aria-label="Перейти к инструкции?"><div class="dh"><h3>Перейти к инструкции?</h3>${btn('close','close')}</div><div class="db">${err?`<div class="banner bad">${ic('warn')}<span class="t">${err}</span></div>`:`<p style="margin:0">Откроется тема «Создать новую книгу» (глава «Книга») в новой вкладке. Это окно останется как есть</p><label class="check"><input type="checkbox"${chk?' checked':''}>Больше не спрашивать</label><span class="hint">Вернуть вопрос можно в «Настройки» → «О приложении»</span>`}</div><div class="df">${err?(retry?'<button class="btn">Закрыть</button><button class="btn primary">Попробовать снова</button>':'<button class="btn primary">Закрыть</button>'):'<button class="btn">Не сейчас</button><button class="btn primary">Открыть инструкцию</button>'}</div></div></div>`;
const helpAskRow=(on=true)=>`<div class="storrow">${ic('q')}<div class="tx"><b>Спрашивать перед переходом к инструкции</b><small>Когда нажимаете «?» у окна. Если выключить, инструкция откроется сразу</small></div><label class="check"><input type="checkbox"${on?' checked':''} aria-label="Спрашивать перед переходом к инструкции"></label></div>`;
const newFoot='<button class="btn">Отмена</button><button class="btn primary">Создать</button>';
const newQ=(extra='',theme='dark')=>blank(dlgQ('Новая книга',newBody(16,'none'),newFoot)+extra,1440,720).replace(/data-theme="dark"/g,`data-theme="${theme}"`);
const phoneQ=(extra)=>setPhone(setAbout({phone:true})).replace('<h2>Настройки</h2>','<h2>Настройки</h2>'+qbtn()).replace(/<\/div>\s*$/,extra+'</div>');
board('X2','Подсказка «?» у окон','Логика §58','В шапке окон и ящиков слева от ✕ стоит «?». Нажатие спрашивает «Перейти к инструкции?» (с названием темы и главы) и открывает нужную тему в новой вкладке. Окно под вопросом остаётся как есть, введённые поля не теряются. Вопрос отключается флажком «Больше не спрашивать» или строкой в «Настройки» → «О приложении». Без вопроса «?» открывает тему сразу.',[
 frame('Окно «Новая книга»: кнопка «?» слева от ✕',1440,720,newQ()),
 frame('Нажали «?»: вопрос поверх окна',1440,720,newQ(helpAskDlg())),
 frame('Вопрос, флажок «Больше не спрашивать» отмечен',1440,720,newQ(helpAskDlg({chk:true}))),
 frame('Вопрос, светлая тема',1440,720,newQ(helpAskDlg(),'light')),
 frame('Страница не нашлась: сообщение в вопросе',1440,720,newQ(helpAskDlg({err:'Инструкция не нашлась. Обновите приложение'}))),
 frame('Браузер не дал открыть вкладку: «Попробовать снова»',1440,720,newQ(helpAskDlg({err:'Браузер не дал открыть вкладку. Разрешите всплывающие окна для этого сайта',retry:true}))),
 frame('«Настройки» → «О приложении»: строка «Спрашивать…» включена',900,860,setDlg(setAbout({ask:true}),{h:860})),
 frame('Строка выключена: «?» открывает тему сразу',900,860,setDlg(setAbout({ask:false}),{h:860})),
 frame('Телефон 390: «?» в шапке ящика',390,844,phoneQ('')),
 frame('Телефон 390: вопрос выезжает снизу',390,844,phoneQ(helpAskDlg({sheet:true}))),
]);
/* ---------- §60: адаптация под экраны (доски Z1–Z6). Схематичные раскладки; шапка, вкладки, лента и панели — настоящие компоненты ---------- */
const zSpread=(o={})=>spread({layout:'three',items:[1,2,3],guides:'min',...o});
const zMainPad=(inner,pad='var(--s3)')=>`<section class="main" style="padding:${pad}"><div style="width:100%;position:relative">${inner}</div></section>`;
const zVtabs=(at=0)=>`<nav class="ad-vtabs" role="tablist" aria-label="Инструменты">${[['image','Фото'],['layout','Разворот'],['text','Текст'],['book','Книга']].map(([i,l],k)=>`<button class="tab" role="tab" aria-selected="${k===at}" aria-label="${l}">${ic(i)}<span>${l}</span></button>`).join('')}</nav>`;
const zSide=(title,body,w=320)=>`<div class="ad-sidesheet" role="dialog" aria-label="${title}" style="width:${w}px"><div class="dhead"><h2>${title}</h2>${btn('close','close')}</div><div class="pbody">${body}</div></div>`;
/* §60.13: левая панель на L и M-горизонтально сворачивается в рейку 72 px */
const zFlip=s=>s.replace('class="ic"','class="ic" style="transform:scaleX(-1)"');
const zLeft=(sel,title,body)=>leftPanel(sel,title,body).replace('</h2></div>',`</h2>${zFlip(btn('panel','hide-left'))}</div>`);
// Планшет альбомно: четыре раздела шторки (без «Фона»), как в приложении (§2.1, §60.13)
const z4t=(h)=>h.replace(/<button class="ltab"[^>]*aria-label="Фон"[^>]*>.*?<\/button>/g,'').replace(/aria-label="Макеты"/g,'aria-label="Разворот"');
const zRailMini=(sel='ph')=>`<aside class="rail ad-railmini" aria-label="Инструменты, левая панель свёрнута">${zFlip(btn('panel','show-left'))}<div class="ltabs" role="tablist" aria-label="Инструменты">${LT.map(([k,i,l,tk])=>`<button class="ltab" role="tab" aria-selected="${k===sel}" aria-label="${l}"${tip(tk,'right')}>${ic(i)}</button>`).join('')}</div></aside>`;
const zApp=(w,h,cls,style,inner,theme='dark')=>`<div class="app ${cls}" data-theme="${theme}" style="width:${w}px;height:${h}px;--spread-ar:${SW}/${SH};${style}">${inner}</div>`;
/* схема раскладки для Z1: дет — какие блоки есть */
const wf=({w,h,rail=0,panel=0,tabs=0,film=1,side=0,sheet=0,safe=0,k=''})=>{
 const top=`<i class="wt" style="left:0;top:0;right:0;height:${Math.round(h*.09)}px"></i>`;
 const T=Math.round(h*.09),F=film?Math.round(h*.16):0,B=tabs?Math.round(h*.09):0;
 const L=rail?Math.round(w*rail):0,R=panel?Math.round(w*panel):0;
 let x='';
 if(rail)x+=`<i class="wr" style="left:0;top:${T+2}px;width:${L-2}px;bottom:${F+B+2}px"></i>`;
 x+=`<i class="wc" style="left:${L}px;top:${T+2}px;right:${R}px;bottom:${F+B+2}px"><b style="width:76%;height:${Math.round((h-T-F-B)*.42)}px"></b></i>`;
 if(panel)x+=`<i class="wr" style="right:0;top:${T+2}px;width:${R-2}px;bottom:${F+B+2}px"></i>`;
 if(film)x+=`<i class="wfl" style="left:0;right:0;bottom:${B}px;height:${F}px"></i>`;
 if(tabs)x+=`<i class="wb" style="left:0;right:0;bottom:0;height:${B}px"></i>`;
 if(sheet)x+=`<i class="ws" style="left:0;right:0;bottom:${B}px;height:${Math.round(h*sheet)}px"></i>`;
 if(side)x+=`<i class="ws" style="right:0;top:${T}px;bottom:${F?F:0}px;width:${Math.round(w*side)}px"></i>`;
 if(safe)x+=`<i class="wsafe"></i>`;
 return `<span class="wfbox" style="width:${w}px;height:${h}px">${top}${x}</span>`;
};
const zCls=[
 ['S','до 599','телефон вертикально',wf({w:84,h:170,tabs:1,sheet:.38}),'нижние вкладки, шторка снизу до 50 %'],
 ['S-низкий','высота ≤ 500','телефон горизонтально',wf({w:170,h:86,rail:.1,film:1,side:.38}),'рейка слева, шторка справа 320'],
 ['M','600–1040','планшет вертикально',wf({w:116,h:156,tabs:1,sheet:.34}),'как S, шторка до 45 %'],
 ['M','600–1040','планшет горизонтально',wf({w:170,h:122,rail:.3,side:.28}),'панель слева, свойства выезжают'],
 ['L','1041–1439','ноутбук, окно ПК',wf({w:200,h:130,rail:.22,panel:.19}),'две панели, «Только холст»'],
 ['XL','1440–1919','ПК, эталон',wf({w:220,h:138,rail:.21,panel:.18}),'как сейчас (доска A1)'],
 ['XXL','от 1920','монитор 4K, ТВ',wf({w:220,h:124,rail:.21,panel:.18,safe:1}),'та же раскладка, масштаб k']
];
const zRuler=`<div class="ad-ruler" role="img" aria-label="Шкала ширины: 0, 600, 1040, 1440, 1920">${[['S','0–599'],['M','600–1040'],['L','1041–1439'],['XL','1440–1919'],['XXL','1920 →']].map(([a,b],i)=>`<span class="b b${i}"><b>${a}</b><small>${b}</small></span>`).join('')}</div>`;
const zTable=`<table class="ad-tab"><thead><tr><th>Класс</th><th>Ширина, px</th><th>Экраны</th><th>Раскладка</th><th>Зона нажатия</th></tr></thead><tbody>${[
 ['S','до 599','телефон вертикально','вкладки внизу, шторка снизу 50 % (до 85 %)','44'],
 ['S-низкий','высота ≤ 500','телефон горизонтально','рейка вкладок слева, шторка справа 320','44'],
 ['M','600–1040','планшет, узкое окно','вертикально как S (шторка 45 %); горизонтально панель слева + выезжающие свойства','44'],
 ['L','1041–1439','ноутбук, планшет 1180–1366','две панели; справа сворачивается; «Только холст»','44 на сенсорных, 32 на мыши'],
 ['XL','1440–1919','ПК','эталон, как сейчас','32 мышь'],
 ['XXL','от 1920','4K-монитор','интерфейс масштабируется целиком: k = ширина / 1920 (1…2,5)','32 × k'],
 ['ТВ','XXL + «Размер интерфейса: ТВ»','телевизор','×1,5, безопасное поле 5 %, рамка фокуса 4 px, стрелки и Enter','48 эффективных']
].map(r=>`<tr>${r.map((c,i)=>`<td${i===0?' class="k"':''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
board('Z1','Классы экранов и пороги','Логика §60.2, §60.3','Семь классов вместо двух. Пороги 600, 1040 (прежняя), 1440 и 1920 взяты из шкалы Material 3 и подогнаны к приложению: 1040 остаётся границей «правка ограничена» (§2.1). Схемы показывают, какие блоки где стоят: шапка сверху, холст, лента разворотов, панели и вкладки.',[
 frame('Шкала ширины и схемы раскладок',1440,330,`<div class="ad-wrap" data-theme="dark">${zRuler}<div class="ad-wfs">${zCls.map(([k,w,d,sch,n])=>`<figure class="ad-wfig">${sch}<figcaption><b>${k}</b> ${w}<small>${d}. ${n}</small></figcaption></figure>`).join('')}</div></div>`),
 frame('Таблица классов',1440,500,`<div class="ad-wrap" data-theme="dark">${zTable}</div>`)
]);

/* Z2: телефон */
const zSheet=(h)=>drawer('Фото',nFoto({noSel:false})).replace('class="drawer"',`class="drawer" style="max-height:calc(${h}% - var(--tabs-h))"`);
const zPhone=(h,title,body,pct)=>app({w:390,h:844,narrow:true,tabAt:0,mainH:zMainPad(zSpread({sel:2}),pct<60?'var(--s3) var(--s3) 284px':'var(--s3)'),filmH:film({count:16,cur:3,cap:2}),overlay:drawer(title,body).replace('class="drawer"',`class="drawer" style="max-height:calc(${pct}% - var(--tabs-h))"`)});
board('Z2','Класс S: телефон вертикально и горизонтально','Логика §60.3, §60.5','Вертикально: шторка по умолчанию до 50 % высоты (было 70 %), чтобы холст оставался виден (так у Adobe Express); «ручка» растягивает её до 85 %. Горизонтально (высота ≤ 500): вкладки встают вертикальной рейкой слева, шторка выезжает справа, лента тонкая, всё прижато к безопасным полям экрана. Шапка и вкладки — настоящие.',[
 frame('Телефон 390×844: шторка «Фото» до 50 %',390,844,zPhone(50,'Фото',nFoto(),50)),
 frame('Телефон 390×844: шторка растянута до 85 % за «ручку»',390,844,zPhone(85,'Разворот',nRazv(),85)),
 frame('Телефон 390×844, светлая тема: шторка до 50 %',390,844,app({w:390,h:844,theme:'light',narrow:true,tabAt:0,mainH:zMainPad(zSpread({sel:2}),'var(--s3) var(--s3) 284px'),filmH:film({count:16,cur:3,cap:2}),overlay:drawer('Фото',nFoto()).replace('class="drawer"','class="drawer" style="max-height:calc(50% - var(--tabs-h))"')})),
 frame('Телефон горизонтально 844×390: рейка слева, шторка справа',844,390,zApp(844,390,'narrow low','--film-k:.62;grid-template-columns:72px minmax(0,1fr);grid-template-rows:var(--topbar-h) minmax(0,1fr) auto;grid-template-areas:\'top top\' \'vt main\' \'vt film\';padding-left:env(safe-area-inset-left)',`${topbar({narrow:true})}${zVtabs(0).replace('class="ad-vtabs"','class="ad-vtabs" style="grid-area:vt"')}${zMainPad(zSpread({sel:2}),'var(--s2) calc(320px + var(--s2)) var(--s2) var(--s2)')}${film({count:16,cur:3,cap:4})}${zSide('Фото',nFoto())}`)),
 frame('Телефон горизонтально 667×375: шторка закрыта, на холсте весь разворот',667,375,zApp(667,375,'narrow low','--film-k:.62;grid-template-columns:72px minmax(0,1fr);grid-template-rows:var(--topbar-h) minmax(0,1fr) auto;grid-template-areas:\'top top\' \'vt main\' \'vt film\'',`${topbar({narrow:true})}${zVtabs(-1).replace('class="ad-vtabs"','class="ad-vtabs" style="grid-area:vt"')}${zMainPad(zSpread({}),'var(--s2)')}${film({count:16,cur:3,cap:3})}`)),
 frame('Телефон 320×640: самый узкий',320,640,app({w:320,h:640,narrow:true,tabAt:1,mainH:zMainPad(zSpread({sel:2}),'var(--s3) var(--s3) 190px'),filmH:film({count:16,cur:3,cap:2}),overlay:drawer('Разворот',nRazv()).replace('class="drawer"','class="drawer" style="max-height:calc(50% - var(--tabs-h))"')}))
]);

/* Z3: планшет */
board('Z3','Класс M: планшет вертикально и горизонтально','Логика §60.3, §60.5, §60.4','Вертикально (768×1024): вкладки и шторка как на телефоне, но шторка ниже (45 %) и фото лежат сеткой по пять. Горизонтально (1024×768): слева постоянная панель 320 с вкладками-значками, как на ПК; правая панель «Свойства» выезжает поверх холста, когда выбрана ячейка. Лента внизу остаётся: слева она отняла бы ширину у широкого разворота. Левая панель сворачивается значком в шапке в рейку 72 (§60.13), правая выезжает и сдвигает холст. Правка по-прежнему ограничена (§2.1, вопрос 1).',[
 frame('Планшет вертикально 768×1024: шторка до 45 %, фото по пять',768,1024,`<div class="ad-m5">${app({w:768,h:1024,narrow:true,tabAt:0,banner:nBanner,mainH:zMainPad(zSpread({sel:2}),'var(--s4) var(--s4) 330px'),filmH:film({count:16,cur:3,cap:5}),overlay:drawer('Фото',nFoto()).replace('class="drawer"','class="drawer" style="max-height:calc(45% - var(--tabs-h))"')})}</div>`),
 frame('Планшет вертикально 768×1024: окно по центру, кнопки закреплены',768,1024,app({w:768,h:1024,narrow:true,tabAt:-1,mainH:zMainPad(zSpread({}),'var(--s4)'),filmH:film({count:16,cur:3,cap:5}),overlay:dlg('Новая книга',newBody(16,'none')+'<p class="hint" style="margin:0">Размеры считаются сразу. Поменять формат готовой книги можно позже в «Книга» → «Формат»</p>',newFoot)})),
 frame('Планшет горизонтально 1024×768: панель слева, свойства выезжают справа',1024,768,zApp(1024,768,'narrow ad-ml','grid-template-columns:320px minmax(0,1fr);grid-template-rows:var(--topbar-h) minmax(0,1fr) auto;grid-template-areas:\'top top\' \'rail main\' \'film film\'',`${topbar({narrow:true})}${z4t(zLeft('ph','Фото',nFoto()))}${zMainPad(zSpread({sel:2}),'var(--s4) calc(280px + var(--s4)) var(--s4) var(--s4)')}${film({count:16,cur:3,cap:6})}${zSide('Ячейка',nRazv(),280)}`)),
 frame('Планшет горизонтально 1024×768, ничего не выбрано: выезжающей панели нет',1024,768,zApp(1024,768,'narrow ad-ml','grid-template-columns:320px minmax(0,1fr);grid-template-rows:var(--topbar-h) minmax(0,1fr) auto;grid-template-areas:\'top top\' \'rail main\' \'film film\'',`${topbar({narrow:true})}${z4t(zLeft('ph','Фото',nFoto({noSel:true})))}${zMainPad(zSpread({}),'var(--s4)')}${film({count:16,cur:3,cap:6})}`)),
 frame('Планшет горизонтально 1024×768: левая панель свёрнута в рейку 72, холст шире',1024,768,zApp(1024,768,'narrow ad-ml','--panel-w:72px;grid-template-columns:72px minmax(0,1fr);grid-template-rows:var(--topbar-h) minmax(0,1fr) auto;grid-template-areas:\'top top\' \'rail main\' \'film film\'',`${topbar({narrow:true})}${z4t(zRailMini('ph'))}${zMainPad(zSpread({sel:2}),'var(--s4) calc(280px + var(--s4)) var(--s4) var(--s4)')}${film({count:16,cur:3,cap:6})}${zSide('Ячейка',nRazv(),280)}`)),
 frame('Планшет вертикально 768×1024, светлая тема',768,1024,`<div class="ad-m5">${app({w:768,h:1024,theme:'light',narrow:true,tabAt:3,mainH:zMainPad(zSpread({sel:2}),'var(--s4) var(--s4) 330px'),filmH:film({count:16,cur:3,cap:5}),overlay:drawer('Книга',nKniga()).replace('class="drawer"','class="drawer" style="max-height:calc(45% - var(--tabs-h))"')})}</div>`)
]);

/* Z4: ноутбук и ПК */
board('Z4','Классы L и XL: узкий ПК, свёрнутая панель, «Только холст»','Логика §60.3, §60.7','L (1041–1439) и XL (1440–1919) остаются как на ПК сейчас: левая панель, холст, правая панель, лента. На L правая панель сворачивается кнопкой в плавающей полосе, левая — значком в своей шапке в рейку 72 (§60.13). Режим «Только холст» (клавиша F, как «Минимизировать интерфейс» в Figma): панели и лента убраны, на холсте плавающие стрелки и кнопка «Вернуть панели».',[
 frame('L 1100×760: две панели (как A1), в шапке левой панели значок «Свернуть»',1100,760,app({w:1100,h:760,railH:rail({}).replace('</h2><button',`</h2>${zFlip(btn('panel','hide-left'))}<button`),filmH:film({count:16,cur:3,cap:5}),mainH:main(zSpread({}),{cur:3,n:16}),panelH:spreadProps()})),
 frame('L 1100×760: правая панель свёрнута, холст шире',1100,760,app({w:1100,h:760,cls:'no-panel',railH:rail({}),filmH:film({count:16,cur:3,cap:6}),mainH:main(zSpread({}),{cur:3,n:16}).replace('</section>',`<div class="float" style="top:var(--s2);right:var(--s3);margin-top:48px">${btn('panel','hide-panel')}</div></section>`),panelH:''})),
 frame('L 1100×760: левая панель свёрнута в рейку 72 (правая открыта)',1100,760,zApp(1100,760,'','--panel-w:72px',`${topbar({})}${zRailMini('ph')}${main(zSpread({}),{cur:3,n:16})}${film({count:16,cur:3,cap:6})}${spreadProps()}`)),
 frame('L 1100×760: правая панель свёрнута, остаётся кнопка «Показать панель»',1100,760,zApp(1100,760,'no-panel','grid-template-columns:var(--panel-w) minmax(0,1fr);grid-template-areas:\'top top\' \'ban ban\' \'rail main\' \'film film\'',`${topbar({})}${zLeft('ph','Фото',nFoto())}<section class="main" aria-label="Разворот" style="padding:var(--s7) var(--s6)"><div style="width:min(100%,1200px);position:relative">${zSpread({})}</div><div class="float br"><button class="btn"${tip('show-panel')}>${ic('panel')}Показать панель</button></div></section>${film({count:16,cur:3,cap:6})}`)),
 frame('L 1100×760: «Только холст»',1100,760,zApp(1100,760,'no-panel','grid-template-columns:minmax(0,1fr);grid-template-rows:var(--topbar-h) minmax(0,1fr);grid-template-areas:\'top\' \'main\'',`${topbar({only:true})}<section class="main" aria-label="Разворот" style="padding:var(--s7) var(--s6)"><div style="width:min(100%,1200px);position:relative">${zSpread({})}</div><button class="arrow l" aria-label="${TP.prev[0]}">${ic('back')}</button><button class="arrow r" aria-label="${TP.next[0]}">${ic('forward')}</button><div class="float" style="left:var(--s3);top:var(--s3)"><button class="btn"${tip('only-off')}>${ic('panel')}Вернуть панели <kbd class="ad-k">F</kbd></button></div><div class="float br"><span class="cnt">Разворот 3 из 16</span></div></section>`)),
 frame('XL 1440×900: эталон',1440,900,desktop({}))
]);

/* Z5: большие экраны и ТВ */
const zBig=(w,h,theme='dark')=>zApp(w,h,'','',`${topbar({})}${rail({})}${main(zSpread({}),{cur:3,n:16,w:'min(100%,1600px)'})}${film({count:16,cur:3,cap:10})}${spreadProps()}`,theme);
const zScale=`<div class="ad-wrap" data-theme="dark"><table class="ad-tab"><thead><tr><th>Экран (CSS-пиксели)</th><th>Коэффициент k</th><th>Эффективный размер</th><th>Что на экране</th></tr></thead><tbody>${[
 ['1440×900','1','1440×900','эталон'],['1920×1080','1','1920×1080','интерфейс прежний, холст шире'],['2560×1440','1,33','1920×1080','всё на треть крупнее'],['3840×2160 (4K, масштаб системы 100 %)','2','1920×1080','всё вдвое крупнее: как на мониторе 1080p'],['5120×2880','2,5 (предел)','2048×1152','без дальнейшего роста']
].map(r=>`<tr>${r.map((c,i)=>`<td${i===0?' class="k"':''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table><p class="ad-note">Формула: k = ширина окна / 1920, не меньше 1 и не больше 2,5. Ширина разворота на холсте ограничена 1600·k. Браузеры на телевизорах часто сами отдают 1920 CSS-пикселей — тогда k = 1, режим «ТВ» включают вручную.</p></div>`;
board('Z5','Большие экраны: 1920, 4K и режим «ТВ»','Логика §60.3, §60.6','На 1920 и шире интерфейс масштабируется целиком, чтобы 4K-монитор и телевизор не показывали мелкие панели. Режим «ТВ» (Настройки → «Вид» → «Размер интерфейса») добавляет ×1,5, зоны нажатия 48 эффективных px, безопасное поле 5 %, толстую рамку фокуса и управление стрелками. Главный сценарий на ТВ — просмотр и листалка.',[
 frame('XXL 1920×1080: раскладка XL, холст шире',1920,1080,zBig(1920,1080)),
 frame('Как растёт интерфейс: k = ширина / 1920',1440,420,zScale),
	frame('Режим «ТВ»: редактор, 1280×720 эффективных (экран 1920×1080, ×1,5): одна панель, крупные текст и зоны, рамка фокуса',1280,720,`<div class="ad-tvwrap">${zApp(1280,720,'narrow ad-tv','--hit:48px;--topbar-h:64px;--film-k:1.1;padding:36px 64px;background:var(--bg);grid-template-columns:360px minmax(0,1fr);grid-template-rows:var(--topbar-h) minmax(0,1fr) auto;grid-template-areas:\'top top\' \'rail main\' \'film film\'',`${topbar({narrow:true})}${leftPanel('ph','Фото',nFoto({noSel:true})).replace('role="tab" aria-selected="true"','role="tab" aria-selected="true" data-focus="1"')}${zMainPad(zSpread({}),'var(--s4)')}${film({count:16,cur:3,cap:4})}`)}<i class="ad-safe" aria-hidden="true"><small>безопасное поле 5 %</small></i></div>`),
 frame('Режим «ТВ»: листалка книги, большие стрелки и кнопки на 48',1280,720,`<div class="ad-tvwrap"><div class="app ad-tv" data-theme="dark" style="width:1280px;height:720px;--hit:48px;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr);grid-template-areas:none;place-items:center;padding:36px 64px;background:var(--canvas-bg)"><div style="width:min(78%,900px)">${zSpread({guides:''})}</div><button class="arrow l" aria-label="Назад" style="left:calc(5% + 8px);width:64px;height:64px">${ic('back')}</button><button class="arrow r" aria-label="Вперёд" data-focus="1" style="right:calc(5% + 8px);width:64px;height:64px">${ic('forward')}</button><div class="float" style="left:calc(5% + 8px);top:calc(5% + 8px)"><button class="btn">${ic('close')}Закрыть</button></div><div class="float" style="bottom:calc(5% + 8px);left:50%;transform:translateX(-50%)"><span class="cnt">Разворот 3 из 16</span></div></div><i class="ad-safe" aria-hidden="true"><small>безопасное поле 5 %</small></i></div>`)
]);

/* Z6: окна */
const zLong='<p class="hint" style="margin:0">Размеры считаются сразу. Формат готовой книги можно сменить позже в «Книга» → «Формат». Если фото слишком мелкие для печати, приложение предупредит на проверке.</p><p class="hint" style="margin:0">Прослойка и число разворотов определяют корешок. Корешок 12 мм подходит для 16 разворотов.</p>';
board('Z6','Окна: нижняя панель закреплена','Логика §60.1, §60.5','Шапка окна и кнопки внизу не прокручиваются вместе с содержимым: «Создать» и «Отмена» всегда на виду, даже на телефоне с адресной строкой и в альбомной ориентации. Прокручивается середина окна. Если окно помещается целиком, вид прежний.',[
 frame('Телефон 390×664 (Safari с адресной строкой): окно листом, кнопки внизу',390,664,app({w:390,h:664,narrow:true,tabAt:-1,mainH:zMainPad(zSpread({}),'var(--s3)'),filmH:film({count:16,cur:3,cap:2}),overlay:dlg('Новая книга',newBody(16,'none')+zLong,newFoot).replace('class="scrim"','class="scrim sheet"')})),
 frame('Телефон 390×664, светлая тема',390,664,app({w:390,h:664,theme:'light',narrow:true,tabAt:-1,mainH:zMainPad(zSpread({}),'var(--s3)'),filmH:film({count:16,cur:3,cap:2}),overlay:dlg('Новая книга',newBody(16,'none')+zLong,newFoot).replace('class="scrim"','class="scrim sheet"')})),
 frame('Телефон горизонтально 667×375: окно по центру, кнопки закреплены',667,375,zApp(667,375,'narrow low','--film-k:.62;grid-template-columns:72px minmax(0,1fr);grid-template-rows:var(--topbar-h) minmax(0,1fr) auto;grid-template-areas:\'top top\' \'vt main\' \'vt film\'',`${topbar({narrow:true})}${zVtabs(-1).replace('class="ad-vtabs"','class="ad-vtabs" style="grid-area:vt"')}${zMainPad(zSpread({}),'var(--s2)')}${film({count:16,cur:3,cap:3})}${dlg('Новая книга',newBody(16,'none')+zLong,newFoot)}`)),
 frame('Планшет 768×1024: окно по центру',768,1024,app({w:768,h:1024,narrow:true,tabAt:-1,mainH:zMainPad(zSpread({}),'var(--s4)'),filmH:film({count:16,cur:3,cap:5}),overlay:dlg('Новая книга',newBody(16,'none'),newFoot)})),
 frame('Проверка: окно с длинным списком на 390×664, кнопка «Закрыть» закреплена',390,664,app({w:390,h:664,narrow:true,tabAt:-1,mainH:zMainPad(zSpread({}),'var(--s3)'),filmH:film({count:16,cur:3,cap:2}),overlay:dlg('Проверка печати',bodyChecks(0)+bodyChecks(0),'<button class="btn primary">Закрыть</button>').replace('class="scrim"','class="scrim sheet"')}))
]);
function render(){
 const nav=document.getElementById('nav'),root=document.getElementById('boards');
 const byId=Object.fromEntries(BOARDS.map(b=>[b.id,b]));
 const used=new Set(GROUPS.flatMap(g=>g[1]));
 const rest=BOARDS.filter(b=>!used.has(b.id)).map(b=>b.id);
 const groups=GROUPS.map(([t,ids])=>[t,ids.filter(id=>byId[id])]).concat(rest.length?[['Прочее',rest]]:[]);
 const order=groups.flatMap(g=>g[1]).map(id=>byId[id]);
 nav.innerHTML=groups.map(([t,ids])=>`<div class="ng"><h2>${t}</h2>${ids.map(id=>`<a href="#${id}"><b>${id}</b><span>${byId[id].title}</span></a>`).join('')}</div>`).join('');
 const only=new URLSearchParams(location.search).get('b');
 root.innerHTML=order.filter(b=>!only||b.id===only).map(b=>`<section class="board" id="${b.id}"><header><h2><span>${b.id}</span> ${b.title}</h2><p class="lg">${b.logic}</p><p>${b.desc}</p></header>
 <div class="frames">${b.frames.map(f=>`<figure class="frame"><figcaption>${f.label} <small>${f.w}×${f.h}</small></figcaption><div class="fit" data-w="${f.w}" data-h="${f.h}"><div class="stage" style="width:${f.w}px;height:${f.h}px">${f.html}</div></div></figure>`).join('')}</div></section>`).join('');
 fit();placeTour();if(document.fonts&&document.fonts.ready)document.fonts.ready.then(placeTour);
 if('IntersectionObserver' in window){
  const links=[...nav.querySelectorAll('a')];
  const io=new IntersectionObserver(es=>{es.forEach(e=>{if(e.isIntersecting){links.forEach(a=>a.removeAttribute('aria-current'));const a=nav.querySelector('a[href="#'+e.target.id+'"]');if(a){a.setAttribute('aria-current','true');a.scrollIntoView({block:'nearest'})}}})},{rootMargin:'-20% 0px -70% 0px'});
  root.querySelectorAll('.board').forEach(b=>io.observe(b));
 }
}
function fit(){
 const one=document.body.classList.contains('real');
 document.querySelectorAll('.fit').forEach(el=>{
  const w=+el.dataset.w,h=+el.dataset.h,st=el.firstElementChild;
  const k=one?1:Math.min(1,el.clientWidth/w);
  st.style.transform=`scale(${k})`;st.style.transformOrigin='0 0';
  el.style.height=h*k+'px';el.style.maxWidth=(w*k)+'px';
 });
}
window.addEventListener('resize',fit);
document.addEventListener('DOMContentLoaded',()=>{
 render();
 const t=document.getElementById('zoom');
 t.addEventListener('click',()=>{const r=document.body.classList.toggle('real');t.setAttribute('aria-pressed',r);t.textContent=r?'Масштаб: 100% (прокрутка)':'Масштаб: по ширине';fit();});
});
})();
