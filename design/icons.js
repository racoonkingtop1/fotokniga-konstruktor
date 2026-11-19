/* Набор значков (контур 24×24). Единственное место: холст и приложение берут его отсюда.
   Использование: ICONS[имя] — содержимое <svg viewBox="0 0 24 24">. */
(function(root){
"use strict";
const ICONS={
browser:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M6 6.5h.5M9 6.5h.5"/>',
cloud:'<path d="M7 18a4 4 0 01-.5-8A6 6 0 0118 8.5 4.5 4.5 0 0117.5 18z"/>',projects:'<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',drive:'<rect x="3" y="13" width="18" height="7" rx="2"/><path d="M5 13l3-8h8l3 8M17 16.5h.5"/>',
cycle:'<path d="M17 4l3 3-3 3M4 11V9a2 2 0 012-2h14M7 20l-3-3 3-3M20 13v2a2 2 0 01-2 2H4"/>',search:'<circle cx="11" cy="11" r="6"/><path d="M16 16l5 5"/>',
settings:'<path d="M4 6h8M16 6h4M4 12h3M11 12h9M4 18h10M18 18h2"/><circle cx="14" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="16" cy="18" r="2"/>',
back:'<path d="M15 5l-7 7 7 7"/>',bg:'<path d="M12 3a9 9 0 100 18c1.4 0 2-1 1.6-2-.5-1.2.2-2.5 1.6-2.5H17a4 4 0 004-4c0-5-4-9.5-9-9.5z"/><circle cx="7.5" cy="11" r=".8"/><circle cx="11" cy="7" r=".8"/><circle cx="16" cy="8" r=".8"/>',forward:'<path d="M9 5l7 7-7 7"/>',undo:'<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>',redo:'<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>',
plus:'<path d="M12 5v14M5 12h14"/>',first:'<path d="M6 5v14"/><path d="M18 6l-8 6 8 6V6z"/>',last:'<path d="M18 5v14"/><path d="M6 6l8 6-8 6V6z"/>',play:'<path d="M8 5l11 7-11 7V5z"/>',pause:'<path d="M8 5v14M16 5v14"/>',flip:'<path d="M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2z"/><path d="M12 6v14"/>',copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>',
trash:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',contrast:'<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>',eyeoff:'<path d="M3 3l18 18M10.6 5.1A9.7 9.7 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 4M6.5 6.5A16.5 16.5 0 0 0 2 12s4 7 10 7a9.6 9.6 0 0 0 4.2-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
rotate:'<path d="M20 11a8 8 0 10-2.3 5.7"/><path d="M20 4v7h-7"/>',swap:'<path d="M7 7h13l-3-3M17 17H4l3 3"/>',crop:'<path d="M6 2v16h16M2 6h16v16"/>',
text:'<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',check:'<path d="M5 12l5 5 9-10"/>',image:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 9"/>',
folder:'<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>',warn:'<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>',
info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.5"/>',close:'<path d="M6 6l12 12M18 6L6 18"/>',chev:'<path d="M6 9l6 6 6-6"/>',up:'<path d="M6 15l6-6 6 6"/>',
layout:'<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M12 4v16M12 12h9"/>',book:'<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z"/><path d="M4 21V5"/>',
print:'<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v6H7z"/>',share:'<path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 13v6h14v-6"/>',link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',save:'<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',download:'<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>',
more:'<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',panel:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
keys:'<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.5M10 10h.5M14 10h.5M18 10h.5M7 14h10"/>',list:'<path d="M8 6h12M8 12h12M8 18h12M4 6h.5M4 12h.5M4 18h.5"/>',q:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 114 2c-1 .8-1.5 1.2-1.5 2.5M12 17v.5"/>',
sort:'<path d="M7 5v14M3 15l4 4 4-4M17 19V5M13 9l4-4 4 4"/>',lock:'<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',minus:'<path d="M5 12h14"/>',
'split-v':'<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M12 5v14"/>','split-h':'<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3 12h18"/>',grid:'<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M9 4v16M15 4v16M3 9.3h18M3 14.7h18"/>',
'align-left':'<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>','align-center':'<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>','align-right':'<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>',merge:'<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M9 12h6M12 9l3 3-3 3" stroke-dasharray="0"/>'};
if(typeof module!=="undefined"&&module.exports)module.exports=ICONS;else root.ICONS=ICONS;
})(typeof window!=="undefined"?window:globalThis);
