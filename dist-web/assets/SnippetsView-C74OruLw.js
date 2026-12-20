import{a as e,c as t,s as n,t as r}from"./index-C3ZvPHQ5.js";var i=t(n(),1),a=r(),o=`open-flow:snippets:v1`,s=120,c=4e3,l=3145728,u=2e3,d=[{value:`exact`,label:`Exact`,hint:`Expands when the spoken utterance matches the trigger exactly.`},{value:`prefix`,label:`Prefix`,hint:`Expands when an utterance starts with the trigger phrase.`},{value:`contains`,label:`Contains`,hint:`Expands whenever the trigger phrase appears anywhere in dictation.`}],f=new Set([`exact`,`prefix`,`contains`]),p=[{id:`linkedin`,trigger:`my LinkedIn`,expansion:`https://www.linkedin.com/in/your-name/`,description:`Share your profile link instantly`,matchMode:`exact`},{id:`intro-email`,trigger:`intro email`,expansion:`Hey! Thanks for connecting — would love to find 20 minutes to chat later this week. Let me know what times work best for you.`,description:`Friendly outreach opener`,matchMode:`exact`},{id:`rewrite-prompt`,trigger:`rewrite prompt`,expansion:`Rewrite this to be clearer, warmer, and more concise while keeping all key facts:`,description:`Quick AI editing instruction`,matchMode:`prefix`}];function m(e){return typeof e==`object`&&!!e}function h(e){return e.replace(/^[\s\u200B-\u200D\uFEFF]+|[\s\u200B-\u200D\uFEFF]+$/g,``)}function g(e){return h(e).toLowerCase()}function _(e){return e.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,` `).replace(/\s+/g,` `).trim()}function ee(e){let t=new Set,n=[];for(let r of e.split(`,`)){let e=h(r);if(!e)continue;let i=e.toLowerCase();t.has(i)||(t.add(i),n.push(e))}return n}function v(){return typeof crypto<`u`&&typeof crypto.randomUUID==`function`?crypto.randomUUID():`snip-${Date.now()}-${Math.random().toString(36).slice(2,9)}`}function y(e){if(!m(e))return null;let t=h(typeof e.trigger==`string`?e.trigger:typeof e.phrase==`string`?e.phrase:``),n=typeof e.expansion==`string`?e.expansion:typeof e.content==`string`?e.content:typeof e.replacement==`string`?e.replacement:``;if(!t||n.trim().length===0)return null;let r=typeof e.description==`string`?h(e.description):``,i=Array.isArray(e.aliases)?e.aliases.filter(e=>typeof e==`string`).map(h).filter(Boolean):[],a=typeof e.matchMode==`string`&&f.has(e.matchMode)?e.matchMode:`exact`,o=Date.now(),s=typeof e.createdAt==`number`&&Number.isFinite(e.createdAt)?e.createdAt:o,c=typeof e.updatedAt==`number`&&Number.isFinite(e.updatedAt)?e.updatedAt:s;return{id:typeof e.id==`string`&&e.id.trim()?e.id:v(),trigger:t,expansion:n,description:r,aliases:i,matchMode:a,enabled:typeof e.enabled!=`boolean`||e.enabled,usageCount:typeof e.usageCount==`number`&&Number.isFinite(e.usageCount)?e.usageCount:0,createdAt:s,updatedAt:c}}function b(){try{if(typeof window>`u`||!window.localStorage)return[];let e=window.localStorage.getItem(o);if(!e)return[];let t=JSON.parse(e);return Array.isArray(t)?t.map(y).filter(e=>e!==null):[]}catch{return[]}}function x(e){try{if(typeof window>`u`||!window.localStorage)return;window.localStorage.setItem(o,JSON.stringify(e))}catch{}}async function te(e){let t=ne(),n=t?[t.openflow,t.openFlow,t.electronAPI,t.api,t.electron].filter(m):[];for(let t of n){let n=t.clipboard;if(m(n)&&typeof n.writeText==`function`)try{return await n.writeText(e),!0}catch{}}if(typeof navigator<`u`&&navigator.clipboard?.writeText)try{return await navigator.clipboard.writeText(e),!0}catch{}if(typeof document<`u`&&document.body){let t=document.createElement(`textarea`);t.value=e,t.setAttribute(`readonly`,``),t.style.position=`fixed`,t.style.top=`0`,t.style.left=`0`,t.style.opacity=`0`,t.style.pointerEvents=`none`,document.body.appendChild(t),t.select();try{return t.setSelectionRange(0,e.length),document.execCommand(`copy`)}catch{return!1}finally{document.body.removeChild(t)}}return!1}function ne(){if(typeof window<`u`)return window}function re(){let t=ne(),n=t?[t.openflow,t.openFlow,t.electronAPI,t.api,t.electron].filter(m):[];for(let t of n)if(typeof t.invoke==`function`){let n=t.invoke;return{hasIpc:!0,isWebShim:t.isWebShim===!0,list:async()=>{let t=await n(e.SNIPPETS_LIST);return Array.isArray(t)?t.map(y).filter(e=>e!==null):[]},add:async t=>{let r=y(await n(e.SNIPPETS_ADD,t));if(r)return r;let i=Date.now();return{id:v(),trigger:t.trigger,expansion:t.expansion,description:t.description??``,aliases:t.aliases??[],matchMode:t.matchMode??`exact`,enabled:t.enabled??!0,usageCount:0,createdAt:i,updatedAt:i}},update:async(t,r)=>y(await n(e.SNIPPETS_UPDATE,t))??{...r,...t,updatedAt:Date.now()},remove:async t=>{let r=await n(e.SNIPPETS_DELETE,t);return typeof r!=`boolean`||r}}}for(let e of n){let t=e.snippets;if(m(t)&&typeof t.list==`function`){let n=t.list,r=typeof t.upsert==`function`?t.upsert:null,i=typeof t.add==`function`?t.add:null,a=typeof t.update==`function`?t.update:null,o=typeof t.delete==`function`?t.delete:typeof t.remove==`function`?t.remove:null;return{hasIpc:!0,isWebShim:e.isWebShim===!0,list:async()=>{let e=await n();return Array.isArray(e)?e.map(y).filter(e=>e!==null):[]},add:async e=>{let t=Date.now(),n=i??r;if(n){let t=y(await n({trigger:e.trigger,expansion:e.expansion,content:e.expansion,description:e.description??``,aliases:e.aliases??[],matchMode:e.matchMode??`exact`,enabled:e.enabled??!0}));if(t)return t}return{id:v(),trigger:e.trigger,expansion:e.expansion,description:e.description??``,aliases:e.aliases??[],matchMode:e.matchMode??`exact`,enabled:e.enabled??!0,usageCount:0,createdAt:t,updatedAt:t}},update:async(e,t)=>{let n=a??r;if(n){let r=e.trigger??t.trigger,i=e.expansion??t.expansion,a=y(await n({id:t.id,trigger:r,expansion:i,content:i,description:e.description??t.description,aliases:e.aliases??t.aliases,matchMode:e.matchMode??t.matchMode,enabled:e.enabled??t.enabled}));if(a)return a}return{...t,...e,updatedAt:Date.now()}},remove:async e=>{if(!o)return!0;let t=await o(e);return typeof t!=`boolean`||t}}}}return{hasIpc:!1,isWebShim:!1,list:async()=>b(),add:async e=>{let t=Date.now(),n={id:v(),trigger:e.trigger,expansion:e.expansion,description:e.description??``,aliases:e.aliases??[],matchMode:e.matchMode??`exact`,enabled:e.enabled??!0,usageCount:0,createdAt:t,updatedAt:t};return x([n,...b()]),n},update:async(e,t)=>{let n={...t,...e,updatedAt:Date.now()};return x(b().map(e=>e.id===t.id?n:e)),n},remove:async e=>{let t=b(),n=t.filter(t=>t.id!==e);return x(n),n.length!==t.length}}}function ie(e,t){let n;try{n=JSON.parse(e)}catch{return{error:`Invalid JSON syntax. Please check the file and try again.`}}let r=[];if(Array.isArray(n))r=n;else if(m(n)&&Array.isArray(n.snippets))r=n.snippets;else if(m(n)&&(`trigger`in n||`phrase`in n)&&(`expansion`in n||`content`in n||`replacement`in n))r=[n];else if(m(n))r=Object.entries(n).map(([e,t])=>({trigger:e,expansion:t}));else return{error:`Unsupported JSON structure. Expected an array of snippets or trigger map.`};let i=new Set,a=[],o=0,l=0;for(let e of r){if(!m(e)){l+=1;continue}let n=typeof e.trigger==`string`?e.trigger:typeof e.phrase==`string`?e.phrase:``,r=typeof e.expansion==`string`?e.expansion:typeof e.content==`string`?e.content:typeof e.replacement==`string`?e.replacement:``,u=h(n).slice(0,s);if(!u||r.trim().length===0){l+=1;continue}let d=r.slice(0,c),p=g(u);if(t.has(p)||i.has(p)){o+=1;continue}i.add(p);let _=typeof e.matchMode==`string`&&f.has(e.matchMode)?e.matchMode:`exact`,ee=Array.isArray(e.aliases)?e.aliases.filter(e=>typeof e==`string`).map(h).filter(Boolean):[];a.push({trigger:u,expansion:d,description:typeof e.description==`string`?h(e.description):``,aliases:ee,matchMode:_,enabled:typeof e.enabled!=`boolean`||e.enabled})}return{validItems:a,duplicateCount:o,skippedInvalidCount:l}}function ae(e,t){let n=_(e);if(!n)return null;for(let r of t){if(!r.enabled)continue;let t=[r.trigger,...r.aliases];for(let i of t){let t=_(i);if(t){if(r.matchMode===`exact`&&n===t)return{snippet:r,matchedPhrase:i,expandedText:r.expansion};if(r.matchMode===`prefix`&&(n===t||n.startsWith(`${t} `))){let n=t.split(` `).map(e=>e.replace(/[.*+?^${}()|[\]\\]/g,`\\$&`)).join(`[\\s\\p{P}]+`),a=RegExp(`^[\\s\\p{P}]*${n}(?:[\\s\\p{P}]+(.*))?$`,`iu`).exec(e)?.[1]?.trim()??``;return{snippet:r,matchedPhrase:i,expandedText:a?`${r.expansion} ${a}`:r.expansion}}if(r.matchMode===`contains`&&` ${n} `.includes(` ${t} `)){let t=i.replace(/[.*+?^${}()|[\]\\]/g,`\\$&`),n=/^[\p{L}\p{N}_]/u.test(i),a=/[\p{L}\p{N}_]$/u.test(i),o=`${n?`(?<![\\p{L}\\p{N}_])`:``}${t}${a?`(?![\\p{L}\\p{N}_])`:``}`,s=new RegExp(o,`giu`);return{snippet:r,matchedPhrase:i,expandedText:s.test(e)?e.replace(s,()=>r.expansion):r.expansion}}}}}return null}function oe({text:e,query:t}){let n=t.trim();if(!n)return a.jsx(a.Fragment,{children:e});let r=e.toLowerCase(),i=n.toLowerCase(),o=[],s=0;for(;s<e.length;){let t=r.indexOf(i,s);if(t===-1){o.push(e.slice(s));break}t>s&&o.push(e.slice(s,t)),o.push(a.jsx(`mark`,{className:`of-snip-highlight`,children:e.slice(t,t+n.length)},`${t}-${s}`)),s=t+n.length}return a.jsx(a.Fragment,{children:o})}function se(){return a.jsxs(`svg`,{width:`14`,height:`14`,viewBox:`0 0 18 18`,fill:`none`,"aria-hidden":`true`,children:[a.jsx(`circle`,{cx:`8`,cy:`8`,r:`4.75`,stroke:`currentColor`,strokeWidth:`1.5`}),a.jsx(`path`,{d:`M11.75 11.75L15 15`,stroke:`currentColor`,strokeWidth:`1.5`,strokeLinecap:`round`})]})}function ce(){return a.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:a.jsx(`path`,{d:`M8 3.25v9.5M3.25 8h9.5`,stroke:`currentColor`,strokeWidth:`1.7`,strokeLinecap:`round`})})}function le(){return a.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:a.jsx(`path`,{d:`M8 10.5V3.25M5.25 5.75L8 3l2.75 2.75M3 11.75v1a1 1 0 001 1h8a1 1 0 001-1v-1`,stroke:`currentColor`,strokeWidth:`1.45`,strokeLinecap:`round`,strokeLinejoin:`round`})})}function ue(){return a.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:a.jsx(`path`,{d:`M8 2.75v7.25M5.25 7.5L8 10.25l2.75-2.75M3 11.75v1a1 1 0 001 1h8a1 1 0 001-1v-1`,stroke:`currentColor`,strokeWidth:`1.45`,strokeLinecap:`round`,strokeLinejoin:`round`})})}function de(){return a.jsxs(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:[a.jsx(`rect`,{x:`5.25`,y:`5.25`,width:`8`,height:`8`,rx:`1.5`,stroke:`currentColor`,strokeWidth:`1.35`}),a.jsx(`path`,{d:`M10.75 5.25V3.75a1 1 0 00-1-1h-6a1 1 0 00-1 1v6a1 1 0 001 1h1.5`,stroke:`currentColor`,strokeWidth:`1.35`,strokeLinecap:`round`})]})}function et(){return a.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:a.jsx(`path`,{d:`M3.5 8.5l3 3 6-6.5`,stroke:`currentColor`,strokeWidth:`1.65`,strokeLinecap:`round`,strokeLinejoin:`round`})})}function tt(){return a.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:a.jsx(`path`,{d:`M11.4 2.6a1.4 1.4 0 012 2L5.5 12.5 2.75 13.25l.75-2.75 7.9-7.9z`,stroke:`currentColor`,strokeWidth:`1.4`,strokeLinecap:`round`,strokeLinejoin:`round`})})}function nt(){return a.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:a.jsx(`path`,{d:`M2.75 4.25h10.5M6 4.25V3a.75.75 0 01.75-.75h2.5A.75.75 0 0110 3v1.25M12 4.25l-.6 8.1a1.25 1.25 0 01-1.25 1.15H5.85a1.25 1.25 0 01-1.25-1.15L4 4.25`,stroke:`currentColor`,strokeWidth:`1.4`,strokeLinecap:`round`,strokeLinejoin:`round`})})}function rt(){return a.jsx(`svg`,{width:`13`,height:`13`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:a.jsx(`path`,{d:`M4.5 3.25l8 4.75-8 4.75V3.25z`,stroke:`currentColor`,strokeWidth:`1.4`,strokeLinejoin:`round`})})}function S(){return a.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:a.jsx(`path`,{d:`M4 4l8 8M12 4l-8 8`,stroke:`currentColor`,strokeWidth:`1.6`,strokeLinecap:`round`})})}function it({entries:e,initialEntries:t,loading:n,onLoad:r,onAdd:f,onUpdate:m,onDelete:_,addSnippetRequest:y,onAddSnippetRequestHandled:ne,className:it=``}={}){let C=i.useId(),w=e!==void 0,T=i.useMemo(()=>re(),[]),[ot,E]=i.useState(()=>e||t||(T.hasIpc||r?[]:b())),[st,ct]=i.useState(!w&&!t),[D,lt]=i.useState(`all`),[O,ut]=i.useState(`all`),[k,A]=i.useState(``),[dt,en]=i.useState(`newest`),[j,M]=i.useState(()=>new Set),[tn,nn]=i.useState(()=>new Set),[N,rn]=i.useState(null),an=i.useRef(null),on=i.useRef(!1),[P,sn]=i.useState(!1),[F,cn]=i.useState(``),[I,L]=i.useState(null),[R,ln]=i.useState(!1),[z,B]=i.useState(null),[un,V]=i.useState(!1),[dn,er]=i.useState(!1),[tr,H]=i.useState(null),[U,nr]=i.useState(null),[rr,ir]=i.useState(null),[W,ar]=i.useState(!1),[G,or]=i.useState(null),[sr,cr]=i.useState(!1),lr=i.useRef(null),ur=i.useRef(null),dr=i.useRef(null),K=i.useRef(!0),ei=i.useRef(null);i.useEffect(()=>(K.current=!0,()=>{K.current=!1}),[]);let q=e??ot,ti=n??st,J=i.useCallback((e,t)=>{or({id:Date.now(),kind:e,text:t})},[]);i.useEffect(()=>{if(!G)return;let e=window.setTimeout(()=>{or(e=>e?.id===G.id?null:e)},4e3);return()=>window.clearTimeout(e)},[G]),i.useEffect(()=>{if(!N)return;let e=window.setTimeout(()=>{rn(e=>e===N?null:e)},1800);return()=>window.clearTimeout(e)},[N]);let ni=i.useCallback(async()=>{if(!w){ct(!0);try{let e=r?await r():await T.list();if(!K.current)return;E(e),!r&&!T.hasIpc&&x(e)}catch{K.current&&J(`error`,`Failed to load snippets.`)}finally{K.current&&ct(!1)}}},[T,w,r,J]);i.useEffect(()=>{!w&&!t?ni():ct(!1)},[t,w,ni]),i.useEffect(()=>{if(w||t||T.hasIpc&&!T.isWebShim||r||typeof window>`u`)return;let e=e=>{e.key===o&&(T.isWebShim?ni():E(b()))};return window.addEventListener(`storage`,e),()=>window.removeEventListener(`storage`,e)},[T.hasIpc,T.isWebShim,t,w,ni,r]);let Y=i.useCallback(e=>{L({mode:`add`,editingId:null,trigger:e?.trigger??``,expansion:e?.expansion??``,description:e?.description??``,aliasesText:``,matchMode:e?.matchMode??`exact`,enabled:!0})},[]),ri=i.useCallback(e=>{L({mode:`edit`,editingId:e.id,trigger:e.trigger,expansion:e.expansion,description:e.description,aliasesText:e.aliases.join(`, `),matchMode:e.matchMode,enabled:e.enabled})},[]);i.useEffect(()=>{y&&ei.current!==y.nonce&&(ei.current=y.nonce,Y({trigger:y.trigger,expansion:y.expansion,description:y.description,matchMode:y.matchMode}),ne?.())},[y,ne,Y]);let ii=I!==null;i.useEffect(()=>{if(!ii)return;let e=window.setTimeout(()=>{ur.current?.focus()},10);return()=>window.clearTimeout(e)},[ii]),i.useEffect(()=>{let e=e=>{let t=e.metaKey||e.ctrlKey,n=e.target,r=n!==null&&(n.tagName===`INPUT`||n.tagName===`TEXTAREA`||n.tagName===`SELECT`||n.isContentEditable);if(e.key===`Escape`){if(z){R||B(null);return}if(I){R||L(null);return}if(un){W||V(!1);return}if(j.size>0){M(new Set);return}k&&document.activeElement===lr.current&&A(``)}else I||z||un||(t&&e.key.toLowerCase()===`f`||e.key===`/`&&!t&&!r?(e.preventDefault(),lr.current?.focus()):t&&e.key.toLowerCase()===`n`&&(e.preventDefault(),Y()))};return window.addEventListener(`keydown`,e),()=>window.removeEventListener(`keydown`,e)},[z,un,W,R,I,Y,k,j.size]);let ai=i.useMemo(()=>{let e=0,t=0;for(let n of q)n.enabled?e+=1:t+=1;return{all:q.length,active:e,paused:t}},[q]),oi=i.useMemo(()=>new Set(q.map(e=>g(e.trigger))),[q]),X=i.useMemo(()=>{let e=k.trim().toLowerCase(),t=[...q.filter(t=>D===`active`&&!t.enabled||D===`paused`&&t.enabled||O!==`all`&&t.matchMode!==O?!1:!e||t.trigger.toLowerCase().includes(e)||t.expansion.toLowerCase().includes(e)||t.description.toLowerCase().includes(e)||t.aliases.some(t=>t.toLowerCase().includes(e)))];switch(dt){case`oldest`:t.sort((e,t)=>e.createdAt-t.createdAt);break;case`alphabetical`:t.sort((e,t)=>e.trigger.localeCompare(t.trigger)||e.expansion.localeCompare(t.expansion));break;case`most-used`:t.sort((e,t)=>t.usageCount-e.usageCount||t.updatedAt-e.updatedAt);break;default:t.sort((e,t)=>t.updatedAt-e.updatedAt||t.createdAt-e.createdAt)}return t},[D,q,O,k,dt]);i.useEffect(()=>{let e=new Set(X.map(e=>e.id));M(t=>{if(t.size===0)return t;let n=!1,r=new Set;for(let i of t)e.has(i)?r.add(i):n=!0;return n?r:t})},[X]);let Z=i.useMemo(()=>{if(!P||!F.trim())return null;let e=ae(F,q);if(e)return{status:`matched`,...e};let t=ae(F,q.map(e=>({...e,enabled:!0})));return t?{status:`paused`,...t}:{status:`none`}},[q,P,F]),si=i.useCallback((e,t,n)=>{M(r=>{let i=new Set(r);if(n&&an.current!==null){let e=Math.min(an.current,t),n=Math.max(an.current,t);for(let t=e;t<=n;t+=1){let e=X[t];e&&i.add(e.id)}}else i.has(e)?i.delete(e):i.add(e);return i}),an.current=t},[X]),ci=X.length>0&&X.every(e=>j.has(e.id)),li=i.useCallback(()=>{M(ci?new Set:new Set(X.map(e=>e.id)))},[ci,X]),ui=i.useCallback(e=>{nn(t=>{let n=new Set(t);return n.has(e)?n.delete(e):n.add(e),n})},[]),di=i.useCallback(async e=>{let t=await te(e.expansion);K.current&&(t?rn(e.id):J(`error`,`Could not copy snippet text to clipboard.`))},[J]),ea=i.useCallback(async e=>{let t;if(f){let n=await f(e),r=Date.now();t=n??{id:v(),trigger:e.trigger,expansion:e.expansion,description:e.description??``,aliases:e.aliases??[],matchMode:e.matchMode??`exact`,enabled:e.enabled??!0,usageCount:0,createdAt:r,updatedAt:r}}else t=await T.add(e);return w||E(e=>{let n=[t,...e];return!f&&!T.hasIpc&&x(n),n}),t},[T,w,f]),Q=i.useCallback(async(e,t)=>{let n;return n=m?await m(e)??{...t,...e,updatedAt:Date.now()}:await T.update(e,t),w||E(e=>{let r=e.map(e=>e.id===t.id?n:e);return!m&&!T.hasIpc&&x(r),r}),n},[T,w,m]),ta=i.useCallback(async e=>{if(_){if(await _(e)===!1)return!1}else if(!await T.remove(e))return!1;return w||E(t=>{let n=t.filter(t=>t.id!==e);return!_&&!T.hasIpc&&x(n),n}),!0},[T,w,_]),na=i.useCallback(async e=>{try{await Q({id:e.id,enabled:!e.enabled},e),J(`info`,e.enabled?`Paused “${e.trigger}”.`:`Activated “${e.trigger}”.`)}catch{J(`error`,`Failed to update “${e.trigger}”.`)}},[Q,J]),ra=i.useCallback(async()=>{if(!I||R)return;let e=h(I.trigger),t=I.expansion,n=h(I.description),r=ee(I.aliasesText);if(!e){J(`error`,`Please enter a voice trigger phrase.`),ur.current?.focus();return}if(t.trim().length===0){J(`error`,`Please enter the expanded text for this snippet.`);return}if(t.length>c){J(`error`,`Expansion exceeds ${c.toLocaleString()} characters.`);return}let i=g(e);if(q.find(e=>e.id!==I.editingId&&g(e.trigger)===i))J(`error`,`A snippet triggered by “${e}” already exists.`);else{ln(!0);try{if(I.mode===`add`){if(await ea({trigger:e,expansion:t,description:n,aliases:r,matchMode:I.matchMode,enabled:I.enabled}),!K.current)return;J(`success`,`Added snippet “${e}”.`)}else if(I.editingId){let i=q.find(e=>e.id===I.editingId);if(!i){L(null);return}if(await Q({id:i.id,trigger:e,expansion:t,description:n,aliases:r,matchMode:I.matchMode,enabled:I.enabled},i),!K.current)return;J(`success`,`Updated snippet “${e}”.`)}L(null)}catch{K.current&&J(`error`,`Could not save snippet. Please try again.`)}finally{K.current&&ln(!1)}}},[q,R,I,ea,Q,J]),ia=i.useCallback(async()=>{if(z&&!R){ln(!0);try{if(z.kind===`single`)await ta(z.entry.id)?J(`success`,`Deleted snippet “${z.entry.trigger}”.`):J(`error`,`Failed to delete “${z.entry.trigger}”.`);else{let e=0,t=0;for(let n of z.entries)await ta(n.id)?e+=1:t+=1;M(new Set),t>0?J(`error`,`Deleted ${e}, failed to delete ${t} snippets.`):J(`success`,`Deleted ${e} ${e===1?`snippet`:`snippets`}.`)}if(!K.current)return;B(null)}catch{K.current&&J(`error`,`Failed to delete selected snippets.`)}finally{K.current&&ln(!1)}}},[z,R,ta,J]),aa=i.useCallback(async e=>{let t=X.filter(t=>j.has(t.id)&&t.enabled!==e);if(t.length!==0)try{await Promise.all(t.map(t=>Q({id:t.id,enabled:e},t))),M(new Set),J(`success`,`${e?`Activated`:`Paused`} ${t.length} ${t.length===1?`snippet`:`snippets`}.`)}catch{J(`error`,`Failed to update some selected snippets.`)}},[X,Q,j,J]),oa=i.useCallback(()=>{let e=q.map(e=>({trigger:e.trigger,expansion:e.expansion,description:e.description,aliases:e.aliases,matchMode:e.matchMode,enabled:e.enabled})),t=new Blob([JSON.stringify(e,null,2)],{type:`application/json;charset=utf-8`}),n=URL.createObjectURL(t),r=document.createElement(`a`);r.href=n,r.download=`open-flow-snippets.json`,document.body.appendChild(r),r.click(),r.remove(),window.setTimeout(()=>URL.revokeObjectURL(n),1e3),J(`info`,`Exported ${q.length} ${q.length===1?`snippet`:`snippets`}.`)},[q,J]),sa=i.useCallback(async e=>{if(H(null),ir(null),!e.name.toLowerCase().endsWith(`.json`))H(`Incorrect file type. Please choose a .json file.`);else if(e.size>l)H(`File is too large (max 3 MB).`);else try{let t=ie(typeof e.text==`function`?await e.text():await new Response(e).text(),oi);if(`error`in t){H(t.error);return}if(t.validItems.length===0&&t.duplicateCount===0){H(`No valid snippets were found in this JSON file.`);return}if(t.validItems.length>u){H(`Cannot import more than ${u.toLocaleString()} snippets at once.`);return}nr(t)}catch{H(`Could not read the selected JSON file.`)}},[oi]),ca=i.useCallback(async()=>{if(U&&U.validItems.length!==0&&!W){ar(!0);try{let e=0;for(let t of U.validItems)await ea(t),e+=1;if(!K.current)return;ir(e),J(`success`,`Imported ${e} ${e===1?`snippet`:`snippets`}.`)}catch{K.current&&H(`Import interrupted while saving snippets. Please try again.`)}finally{K.current&&ar(!1)}}},[U,W,ea,J]),$=i.useMemo(()=>X.filter(e=>j.has(e.id)),[X,j]),la=I?.expansion.length??0,ua=la>c,da=I!==null&&h(I.trigger).length>0&&I.expansion.trim().length>0&&!ua;return a.jsxs(`div`,{className:`of-snip-root ${it}`,children:[a.jsx(`style`,{children:at}),a.jsxs(`header`,{className:`of-snip-header`,children:[a.jsxs(`div`,{children:[a.jsx(`h1`,{className:`of-snip-title`,children:`Snippets`}),a.jsx(`p`,{className:`of-snip-subtitle`,children:`Save text you dictate or type often — say a trigger phrase to drop it in instantly.`})]}),a.jsxs(`div`,{className:`of-snip-header-actions`,children:[a.jsxs(`button`,{type:`button`,className:`of-snip-btn ${P?`is-active`:``}`,"aria-expanded":P,onClick:()=>sn(e=>!e),children:[a.jsx(rt,{}),a.jsx(`span`,{children:`Test trigger`})]}),a.jsxs(`button`,{type:`button`,className:`of-snip-btn`,onClick:()=>{H(null),nr(null),ir(null),V(!0)},children:[a.jsx(le,{}),a.jsx(`span`,{children:`Import JSON`})]}),q.length>0&&a.jsxs(`button`,{type:`button`,className:`of-snip-btn`,onClick:oa,children:[a.jsx(ue,{}),a.jsx(`span`,{children:`Export`})]}),a.jsxs(`button`,{type:`button`,className:`of-snip-btn of-snip-btn-primary`,onClick:()=>Y(),"data-testid":`snippets-add-new-button`,children:[a.jsx(ce,{}),a.jsx(`span`,{children:`Add snippet`})]})]})]}),G&&a.jsxs(`div`,{role:`status`,"aria-live":`polite`,className:`of-snip-toast is-${G.kind}`,children:[a.jsx(`span`,{children:G.text}),a.jsx(`button`,{type:`button`,className:`of-snip-toast-close`,"aria-label":`Dismiss notification`,onClick:()=>or(null),children:a.jsx(S,{})})]}),P&&a.jsxs(`section`,{className:`of-snip-tester`,"aria-label":`Snippet trigger simulator`,children:[a.jsxs(`div`,{className:`of-snip-tester-top`,children:[a.jsx(`label`,{htmlFor:`${C}-tester-input`,className:`of-snip-tester-label`,children:`Test a spoken phrase`}),a.jsx(`input`,{id:`${C}-tester-input`,type:`text`,className:`of-snip-input`,placeholder:`Try saying or typing e.g. "my LinkedIn" or "rewrite prompt make this shorter"`,value:F,onChange:e=>cn(e.target.value)})]}),Z&&a.jsxs(`div`,{className:`of-snip-tester-result`,children:[Z.status===`matched`&&a.jsxs(a.Fragment,{children:[a.jsxs(`div`,{className:`of-snip-tester-status is-matched`,children:[`Matched `,a.jsxs(`strong`,{children:[`“`,Z.matchedPhrase,`”`]}),` (`,Z.snippet.matchMode,`)`]}),a.jsx(`pre`,{className:`of-snip-tester-output`,children:Z.expandedText})]}),Z.status===`paused`&&a.jsxs(`div`,{className:`of-snip-tester-status is-paused`,children:[`Matches paused snippet `,a.jsxs(`strong`,{children:[`“`,Z.snippet.trigger,`”`]}),` — enable it below to activate expansion.`]}),Z.status===`none`&&a.jsx(`div`,{className:`of-snip-tester-status is-none`,children:`No active snippet matched that phrase.`})]})]}),!ti&&q.length===0&&!sr&&a.jsxs(`section`,{className:`of-snip-banner`,"aria-label":`Snippets quick start`,children:[a.jsx(`button`,{type:`button`,className:`of-snip-banner-dismiss`,"aria-label":`Dismiss quick start`,onClick:()=>cr(!0),children:a.jsx(S,{})}),a.jsxs(`h2`,{className:`of-snip-banner-title`,children:[`The stuff `,a.jsx(`em`,{children:`you`}),` shouldn’t have to re-type.`]}),a.jsx(`p`,{className:`of-snip-banner-desc`,children:`Save emails, links, signatures, or AI prompts — then speak the short trigger to expand them anywhere. Click an example below to customize it:`}),a.jsx(`div`,{className:`of-snip-examples`,children:p.map(e=>a.jsxs(`button`,{type:`button`,className:`of-snip-example-row`,onClick:()=>Y(e),children:[a.jsxs(`span`,{className:`of-snip-example-trigger`,children:[`“`,e.trigger,`”`]}),a.jsx(`span`,{className:`of-snip-arrow`,"aria-hidden":`true`,children:`→`}),a.jsx(`span`,{className:`of-snip-example-expansion`,children:e.expansion})]},e.id))}),a.jsx(`div`,{className:`of-snip-banner-cta`,children:a.jsxs(`button`,{type:`button`,className:`of-snip-btn of-snip-btn-primary`,onClick:()=>Y(),children:[a.jsx(ce,{}),a.jsx(`span`,{children:`Add new snippet`})]})})]}),a.jsxs(`section`,{className:`of-snip-card`,children:[a.jsxs(`div`,{className:`of-snip-controls-top`,children:[a.jsx(`div`,{className:`of-snip-tabs`,role:`tablist`,"aria-label":`Snippets status filter`,children:[{id:`all`,label:`All`,count:ai.all},{id:`active`,label:`Active`,count:ai.active},{id:`paused`,label:`Paused`,count:ai.paused}].map(e=>{let t=D===e.id;return a.jsxs(`button`,{type:`button`,role:`tab`,"aria-selected":t,className:`of-snip-tab ${t?`is-active`:``}`,onClick:()=>lt(e.id),children:[a.jsx(`span`,{children:e.label}),a.jsx(`span`,{className:`of-snip-tab-count`,children:e.count})]},e.id)})}),$.length>0?a.jsxs(`div`,{className:`of-snip-bulk-bar`,role:`toolbar`,"aria-label":`Bulk snippet actions`,children:[a.jsxs(`span`,{className:`of-snip-bulk-count`,children:[$.length,` selected`]}),a.jsx(`button`,{type:`button`,className:`of-snip-btn of-snip-btn-sm`,onClick:()=>void aa(!0),children:`Activate`}),a.jsx(`button`,{type:`button`,className:`of-snip-btn of-snip-btn-sm`,onClick:()=>void aa(!1),children:`Pause`}),a.jsxs(`button`,{type:`button`,className:`of-snip-btn of-snip-btn-sm of-snip-btn-danger`,onClick:()=>B({kind:`bulk`,entries:$}),children:[a.jsx(nt,{}),a.jsxs(`span`,{children:[`Delete (`,$.length,`)`]})]}),a.jsx(`button`,{type:`button`,className:`of-snip-btn of-snip-btn-sm`,onClick:()=>M(new Set),children:`Clear`})]}):a.jsxs(`div`,{className:`of-snip-tools`,children:[a.jsxs(`div`,{className:`of-snip-search-wrap`,children:[a.jsx(`span`,{className:`of-snip-search-icon`,children:a.jsx(se,{})}),a.jsx(`input`,{ref:lr,type:`search`,className:`of-snip-search-input`,placeholder:`Search snippets… (/)`,"aria-label":`Search snippets`,value:k,onChange:e=>A(e.target.value)}),k&&a.jsx(`button`,{type:`button`,className:`of-snip-search-clear`,"aria-label":`Clear search`,onClick:()=>A(``),children:a.jsx(S,{})})]}),a.jsxs(`select`,{"aria-label":`Sort snippets`,className:`of-snip-select`,value:dt,onChange:e=>en(e.target.value),children:[a.jsx(`option`,{value:`newest`,children:`Newest first`}),a.jsx(`option`,{value:`oldest`,children:`Oldest first`}),a.jsx(`option`,{value:`alphabetical`,children:`Alphabetical (A–Z)`}),a.jsx(`option`,{value:`most-used`,children:`Most used`})]})]})]}),a.jsxs(`div`,{className:`of-snip-mode-bar`,children:[a.jsxs(`div`,{className:`of-snip-mode-pills`,role:`group`,"aria-label":`Filter by match mode`,children:[a.jsx(`button`,{type:`button`,className:`of-snip-pill-btn ${O===`all`?`is-active`:``}`,onClick:()=>ut(`all`),children:`All modes`}),d.map(e=>a.jsx(`button`,{type:`button`,className:`of-snip-pill-btn ${O===e.value?`is-active`:``}`,onClick:()=>ut(e.value),children:e.label},e.value))]}),X.length>0&&a.jsxs(`label`,{className:`of-snip-select-all`,children:[a.jsx(`input`,{type:`checkbox`,checked:ci,onChange:li}),a.jsxs(`span`,{children:[`Select all (`,X.length,`)`]})]})]}),ti?a.jsx(`div`,{className:`of-snip-loading`,"aria-busy":`true`,children:Array.from({length:4}).map((e,t)=>a.jsx(`div`,{className:`of-snip-skeleton-row`},t))}):X.length===0?a.jsxs(`div`,{className:`of-snip-empty`,children:[a.jsx(`p`,{className:`of-snip-empty-title`,children:k.trim()||O!==`all`||D!==`all`?`No matching snippets found`:`No snippets yet`}),a.jsx(`p`,{className:`of-snip-empty-desc`,children:k.trim()||O!==`all`||D!==`all`?`Try clearing your search or switching filter tabs.`:`Create voice-activated shortcuts for email templates, links, signatures, or prompts.`}),(k.trim()||O!==`all`||D!==`all`)&&a.jsx(`button`,{type:`button`,className:`of-snip-btn`,onClick:()=>{A(``),ut(`all`),lt(`all`)},children:`Reset filters`})]}):a.jsx(`ul`,{className:`of-snip-list`,"aria-label":`Voice snippets`,children:X.map((e,t)=>{let n=j.has(e.id),r=tn.has(e.id),i=e.expansion.length>140||e.expansion.includes(`
`),o=N===e.id;return a.jsxs(`li`,{className:`of-snip-row ${n?`is-selected`:``} ${e.enabled?``:`is-paused`}`,children:[a.jsxs(`div`,{className:`of-snip-row-left`,children:[a.jsx(`input`,{type:`checkbox`,className:`of-snip-checkbox`,"aria-label":`Select snippet ${e.trigger}`,checked:n,onMouseDown:e=>{on.current=e.shiftKey},onChange:()=>{let n=on.current;on.current=!1,si(e.id,t,n)}}),a.jsxs(`div`,{className:`of-snip-row-body`,children:[a.jsxs(`div`,{className:`of-snip-row-head`,children:[a.jsxs(`span`,{className:`of-snip-trigger-chip`,children:[`“`,a.jsx(oe,{text:e.trigger,query:k}),`”`]}),a.jsx(`span`,{className:`of-snip-arrow`,"aria-hidden":`true`,children:`→`}),a.jsx(`span`,{className:`of-snip-badge of-snip-badge-mode`,children:e.matchMode}),!e.enabled&&a.jsx(`span`,{className:`of-snip-badge is-muted`,children:`Paused`}),e.usageCount>0&&a.jsxs(`span`,{className:`of-snip-badge is-muted`,children:[e.usageCount,` `,e.usageCount===1?`use`:`uses`]})]}),a.jsx(`div`,{className:`of-snip-expansion ${r?`is-expanded`:``}`,children:a.jsx(oe,{text:e.expansion,query:k})}),i&&a.jsx(`button`,{type:`button`,className:`of-snip-expand-link`,onClick:()=>ui(e.id),children:r?`Show less`:`Show full expansion`}),(e.description||e.aliases.length>0)&&a.jsxs(`div`,{className:`of-snip-meta-line`,children:[e.description&&a.jsx(`span`,{className:`of-snip-desc`,children:a.jsx(oe,{text:e.description,query:k})}),e.aliases.map(e=>a.jsxs(`span`,{className:`of-snip-alias-chip`,children:[`aka “`,a.jsx(oe,{text:e,query:k}),`”`]},e))]})]})]}),a.jsxs(`div`,{className:`of-snip-row-actions`,children:[a.jsx(`button`,{type:`button`,className:`of-snip-icon-btn ${o?`is-copied`:``}`,"aria-label":`Copy expansion for ${e.trigger}`,title:o?`Copied!`:`Copy expansion`,onClick:()=>void di(e),children:o?a.jsx(et,{}):a.jsx(de,{})}),a.jsx(`button`,{type:`button`,role:`switch`,"aria-checked":e.enabled,"aria-label":`${e.enabled?`Pause`:`Activate`} ${e.trigger}`,title:e.enabled?`Active`:`Paused`,className:`of-snip-switch ${e.enabled?`is-on`:``}`,onClick:()=>void na(e),children:a.jsx(`span`,{className:`of-snip-switch-thumb`})}),a.jsx(`button`,{type:`button`,className:`of-snip-icon-btn`,"aria-label":`Edit ${e.trigger}`,title:`Edit`,onClick:()=>ri(e),children:a.jsx(tt,{})}),a.jsx(`button`,{type:`button`,className:`of-snip-icon-btn is-danger`,"aria-label":`Delete ${e.trigger}`,title:`Delete`,onClick:()=>B({kind:`single`,entry:e}),children:a.jsx(nt,{})})]})]},e.id)})})]}),I&&a.jsx(`div`,{className:`of-snip-modal-backdrop`,role:`presentation`,onMouseDown:e=>{e.target===e.currentTarget&&!R&&L(null)},children:a.jsxs(`div`,{className:`of-snip-modal`,role:`dialog`,"aria-modal":`true`,"aria-labelledby":`${C}-modal-title`,children:[a.jsxs(`div`,{className:`of-snip-modal-header`,children:[a.jsx(`h2`,{id:`${C}-modal-title`,className:`of-snip-modal-title`,children:I.mode===`add`?`Add snippet`:`Edit snippet`}),a.jsx(`button`,{type:`button`,className:`of-snip-icon-btn`,"aria-label":`Close modal`,onClick:()=>!R&&L(null),children:a.jsx(S,{})})]}),a.jsxs(`form`,{className:`of-snip-modal-form`,onSubmit:e=>{e.preventDefault(),ra()},onKeyDown:e=>{e.key===`Enter`&&(e.metaKey||e.ctrlKey)&&(e.preventDefault(),ra())},children:[a.jsxs(`div`,{className:`of-snip-field-grid`,children:[a.jsxs(`div`,{className:`of-snip-field`,children:[a.jsx(`label`,{htmlFor:`${C}-trigger`,className:`of-snip-label`,children:`Voice trigger`}),a.jsx(`input`,{ref:ur,id:`${C}-trigger`,type:`text`,className:`of-snip-input`,placeholder:`e.g. my calendar link`,maxLength:s,value:I.trigger,onChange:e=>L(t=>t&&{...t,trigger:e.target.value})})]}),a.jsxs(`div`,{className:`of-snip-field`,children:[a.jsx(`label`,{htmlFor:`${C}-match-mode`,className:`of-snip-label`,children:`Match mode`}),a.jsx(`select`,{id:`${C}-match-mode`,className:`of-snip-input`,value:I.matchMode,onChange:e=>L(t=>t&&{...t,matchMode:e.target.value}),children:d.map(e=>a.jsx(`option`,{value:e.value,children:e.label},e.value))})]})]}),a.jsx(`p`,{className:`of-snip-mode-hint`,children:d.find(e=>e.value===I.matchMode)?.hint}),a.jsxs(`div`,{className:`of-snip-field`,children:[a.jsxs(`div`,{className:`of-snip-label-row`,children:[a.jsx(`label`,{htmlFor:`${C}-expansion`,className:`of-snip-label`,children:`Expanded text`}),a.jsxs(`span`,{className:`of-snip-counter ${ua?`is-over`:``}`,children:[la,`/`,c]})]}),a.jsx(`textarea`,{id:`${C}-expansion`,className:`of-snip-textarea`,rows:6,placeholder:`Text inserted when you say the trigger phrase…`,value:I.expansion,onChange:e=>L(t=>t&&{...t,expansion:e.target.value})})]}),a.jsxs(`div`,{className:`of-snip-field-grid is-equal`,children:[a.jsxs(`div`,{className:`of-snip-field`,children:[a.jsx(`label`,{htmlFor:`${C}-description`,className:`of-snip-label`,children:`Description (optional)`}),a.jsx(`input`,{id:`${C}-description`,type:`text`,className:`of-snip-input`,placeholder:`Short note for yourself`,value:I.description,onChange:e=>L(t=>t&&{...t,description:e.target.value})})]}),a.jsxs(`div`,{className:`of-snip-field`,children:[a.jsx(`label`,{htmlFor:`${C}-aliases`,className:`of-snip-label`,children:`Trigger aliases (optional)`}),a.jsx(`input`,{id:`${C}-aliases`,type:`text`,className:`of-snip-input`,placeholder:`Comma-separated (e.g. booking link, cal link)`,value:I.aliasesText,onChange:e=>L(t=>t&&{...t,aliasesText:e.target.value})})]})]}),a.jsxs(`label`,{className:`of-snip-check-label`,children:[a.jsx(`input`,{type:`checkbox`,checked:I.enabled,onChange:e=>L(t=>t&&{...t,enabled:e.target.checked})}),a.jsx(`span`,{children:`Snippet active`})]}),a.jsxs(`div`,{className:`of-snip-modal-actions`,children:[a.jsx(`span`,{className:`of-snip-shortcut-hint`,children:`⌘/Ctrl + Enter to save`}),a.jsxs(`div`,{className:`of-snip-modal-buttons`,children:[a.jsx(`button`,{type:`button`,className:`of-snip-btn`,disabled:R,onClick:()=>L(null),children:`Cancel`}),a.jsx(`button`,{type:`submit`,className:`of-snip-btn of-snip-btn-primary`,disabled:R||!da,"data-testid":`add-snippet-submit-button`,children:R?`Saving…`:I.mode===`add`?`Add snippet`:`Save changes`})]})]})]})]})}),z&&a.jsx(`div`,{className:`of-snip-modal-backdrop`,role:`presentation`,onMouseDown:e=>{e.target===e.currentTarget&&!R&&B(null)},children:a.jsxs(`div`,{className:`of-snip-modal of-snip-modal-sm`,role:`dialog`,"aria-modal":`true`,"aria-labelledby":`${C}-delete-title`,children:[a.jsx(`h2`,{id:`${C}-delete-title`,className:`of-snip-modal-title`,children:z.kind===`single`?`Delete snippet?`:`Delete ${z.entries.length} ${z.entries.length===1?`snippet`:`snippets`}?`}),a.jsx(`p`,{className:`of-snip-delete-subtitle`,children:z.kind===`single`?`“${z.entry.trigger}” will be deleted permanently.`:`The selected snippets will be deleted permanently.`}),a.jsxs(`div`,{className:`of-snip-modal-buttons`,children:[a.jsx(`button`,{type:`button`,className:`of-snip-btn`,disabled:R,onClick:()=>B(null),children:`Cancel`}),a.jsx(`button`,{type:`button`,className:`of-snip-btn of-snip-btn-danger-solid`,disabled:R,onClick:()=>void ia(),children:R?`Deleting…`:`Delete`})]})]})}),un&&a.jsx(`div`,{className:`of-snip-modal-backdrop`,role:`presentation`,onMouseDown:e=>{e.target===e.currentTarget&&!W&&V(!1)},children:a.jsxs(`div`,{className:`of-snip-modal`,role:`dialog`,"aria-modal":`true`,"aria-labelledby":`${C}-import-title`,children:[a.jsxs(`div`,{className:`of-snip-modal-header`,children:[a.jsx(`h2`,{id:`${C}-import-title`,className:`of-snip-modal-title`,children:`Import snippets from JSON`}),a.jsx(`button`,{type:`button`,className:`of-snip-icon-btn`,"aria-label":`Close import modal`,onClick:()=>!W&&V(!1),children:a.jsx(S,{})})]}),rr===null?U?a.jsxs(`div`,{children:[a.jsxs(`p`,{className:`of-snip-import-summary`,children:[`Ready to import `,a.jsx(`strong`,{children:U.validItems.length}),` `,U.validItems.length===1?`snippet`:`snippets`,U.duplicateCount>0?` (${U.duplicateCount} duplicate${U.duplicateCount===1?``:`s`} skipped)`:``,`.`]}),U.validItems.length>0&&a.jsxs(`ul`,{className:`of-snip-import-list`,children:[U.validItems.slice(0,50).map(e=>a.jsxs(`li`,{className:`of-snip-import-item`,children:[a.jsxs(`strong`,{className:`of-snip-import-trigger`,children:[`“`,e.trigger,`”`]}),a.jsx(`span`,{className:`of-snip-arrow`,"aria-hidden":`true`,children:`→`}),a.jsx(`span`,{className:`of-snip-import-exp`,children:e.expansion})]},e.trigger)),U.validItems.length>50&&a.jsxs(`li`,{className:`of-snip-import-more`,children:[`…and `,U.validItems.length-50,` more`]})]}),tr&&a.jsx(`p`,{className:`of-snip-import-error`,children:tr}),a.jsxs(`div`,{className:`of-snip-modal-buttons`,children:[a.jsx(`button`,{type:`button`,className:`of-snip-btn`,disabled:W,onClick:()=>nr(null),children:`Choose another file`}),a.jsx(`button`,{type:`button`,className:`of-snip-btn of-snip-btn-primary`,disabled:W||U.validItems.length===0,onClick:()=>void ca(),children:W?`Importing…`:U.validItems.length===0?`Nothing to import`:`Import ${U.validItems.length}`})]})]}):a.jsxs(`div`,{children:[a.jsxs(`div`,{role:`button`,tabIndex:0,className:`of-snip-dropzone ${dn?`is-dragging`:``}`,onClick:()=>dr.current?.click(),onKeyDown:e=>{(e.key===`Enter`||e.key===` `)&&(e.preventDefault(),dr.current?.click())},onDragOver:e=>{e.preventDefault(),er(!0)},onDragLeave:e=>{e.preventDefault(),er(!1)},onDrop:e=>{e.preventDefault(),er(!1);let t=e.dataTransfer.files?.[0];t&&sa(t)},children:[a.jsx(le,{}),a.jsxs(`p`,{className:`of-snip-dropzone-title`,children:[`Drop a `,a.jsx(`strong`,{children:`.json`}),` file here or click to browse`]}),a.jsxs(`p`,{className:`of-snip-dropzone-hint`,children:[`Supports arrays of `,a.jsx(`code`,{children:`{ trigger, expansion }`}),` or key-value maps (max 3 MB)`]})]}),a.jsx(`input`,{ref:dr,type:`file`,accept:`.json,application/json`,style:{display:`none`},onChange:e=>{let t=e.target.files?.[0];t&&sa(t),e.target.value=``}}),tr&&a.jsx(`p`,{className:`of-snip-import-error`,children:tr})]}):a.jsxs(`div`,{children:[a.jsxs(`p`,{className:`of-snip-import-done-title`,children:[`Imported `,rr,` `,rr===1?`snippet`:`snippets`,`!`]}),a.jsx(`div`,{className:`of-snip-modal-buttons`,children:a.jsx(`button`,{type:`button`,className:`of-snip-btn of-snip-btn-primary`,onClick:()=>V(!1),children:`Done`})})]})]})})]})}var at=`
.of-snip-root {
  --s-bg-surface: var(--hub-bg-surface, #ffffff);
  --s-bg-subtle: var(--hub-bg-surface-subtle, #f7f7fa);
  --s-bg-hover: var(--hub-bg-surface-hover, rgba(0, 0, 0, 0.045));
  --s-bg-pill: var(--hub-bg-pill, rgba(0, 0, 0, 0.055));
  --s-text: var(--hub-text-primary, #141418);
  --s-text-secondary: var(--hub-text-secondary, #5c5c66);
  --s-text-tertiary: var(--hub-text-tertiary, #8a8a94);
  --s-border: var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  --s-border-strong: var(--hub-border-strong, rgba(0, 0, 0, 0.14));
  --s-accent: var(--hub-accent, #007aff);
  --s-accent-hover: var(--hub-accent-hover, #0066dc);
  --s-accent-soft: var(--hub-accent-soft, rgba(0, 122, 255, 0.12));
  --s-accent-fg: var(--hub-accent-fg, #ffffff);
  --s-danger: var(--hub-danger, #ff3b30);
  --s-danger-soft: var(--hub-danger-soft, rgba(255, 59, 48, 0.12));
  --s-success: var(--hub-status-ready, #28cd41);
  --s-focus: var(--hub-focus-ring, 0 0 0 3px rgba(0, 122, 255, 0.3));
  --s-shadow-sm: var(--hub-shadow-sm, 0 1px 3px rgba(0, 0, 0, 0.06));
  --s-shadow-md: var(--hub-shadow-md, 0 12px 32px rgba(0, 0, 0, 0.16));

  color: var(--s-text);
  font-family: var(--hub-font-sans, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif);
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  box-sizing: border-box;
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) .of-snip-root {
    --s-bg-surface: var(--hub-bg-surface, #1b1b1f);
    --s-bg-subtle: var(--hub-bg-surface-subtle, #222227);
    --s-bg-hover: var(--hub-bg-surface-hover, rgba(255, 255, 255, 0.06));
    --s-bg-pill: var(--hub-bg-pill, rgba(255, 255, 255, 0.08));
    --s-text: var(--hub-text-primary, #f5f5f7);
    --s-text-secondary: var(--hub-text-secondary, #a1a1aa);
    --s-text-tertiary: var(--hub-text-tertiary, #71717a);
    --s-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.085));
    --s-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
    --s-accent: var(--hub-accent, #0a84ff);
    --s-accent-hover: var(--hub-accent-hover, #3399ff);
    --s-accent-soft: var(--hub-accent-soft, rgba(10, 132, 255, 0.18));
    --s-danger: var(--hub-danger, #ff453a);
    --s-danger-soft: var(--hub-danger-soft, rgba(255, 69, 58, 0.16));
  }
}

[data-theme="dark"] .of-snip-root {
  --s-bg-surface: var(--hub-bg-surface, #1b1b1f);
  --s-bg-subtle: var(--hub-bg-surface-subtle, #222227);
  --s-bg-hover: var(--hub-bg-surface-hover, rgba(255, 255, 255, 0.06));
  --s-bg-pill: var(--hub-bg-pill, rgba(255, 255, 255, 0.08));
  --s-text: var(--hub-text-primary, #f5f5f7);
  --s-text-secondary: var(--hub-text-secondary, #a1a1aa);
  --s-text-tertiary: var(--hub-text-tertiary, #71717a);
  --s-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.085));
  --s-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
  --s-accent: var(--hub-accent, #0a84ff);
  --s-accent-hover: var(--hub-accent-hover, #3399ff);
  --s-accent-soft: var(--hub-accent-soft, rgba(10, 132, 255, 0.18));
  --s-danger: var(--hub-danger, #ff453a);
  --s-danger-soft: var(--hub-danger-soft, rgba(255, 69, 58, 0.16));
}

.of-snip-root *,
.of-snip-root *::before,
.of-snip-root *::after {
  box-sizing: border-box;
}

.of-snip-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.of-snip-title {
  margin: 0;
  font-size: 22px;
  font-weight: 680;
  letter-spacing: -0.02em;
  color: var(--s-text);
}

.of-snip-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--s-text-secondary);
}

.of-snip-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-snip-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  padding: 0 13px;
  border-radius: 8px;
  border: 1px solid var(--s-border-strong);
  background: var(--s-bg-surface);
  color: var(--s-text);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 550;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 140ms ease, border-color 140ms ease, opacity 140ms ease;
}

.of-snip-btn:hover:not(:disabled) {
  background: var(--s-bg-hover);
}

.of-snip-btn.is-active {
  border-color: var(--s-accent);
  background: var(--s-accent-soft);
  color: var(--s-accent);
}

.of-snip-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.of-snip-btn:focus-visible {
  outline: none;
  box-shadow: var(--s-focus);
}

.of-snip-btn-sm {
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
}

.of-snip-btn-primary {
  background: var(--s-accent);
  border-color: var(--s-accent);
  color: var(--s-accent-fg);
}

.of-snip-btn-primary:hover:not(:disabled) {
  background: var(--s-accent-hover);
  border-color: var(--s-accent-hover);
}

.of-snip-btn-danger {
  color: var(--s-danger);
  border-color: rgba(255, 59, 48, 0.32);
  background: var(--s-danger-soft);
}

.of-snip-btn-danger:hover:not(:disabled) {
  background: rgba(255, 59, 48, 0.18);
}

.of-snip-btn-danger-solid {
  background: var(--s-danger);
  border-color: var(--s-danger);
  color: #ffffff;
}

.of-snip-btn-danger-solid:hover:not(:disabled) {
  opacity: 0.92;
}

.of-snip-toast {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 500;
  border: 1px solid var(--s-border);
  background: var(--s-bg-subtle);
}

.of-snip-toast.is-success {
  border-color: rgba(40, 205, 65, 0.35);
  background: rgba(40, 205, 65, 0.1);
}

.of-snip-toast.is-error {
  border-color: rgba(255, 59, 48, 0.38);
  background: var(--s-danger-soft);
  color: var(--s-danger);
}

.of-snip-toast.is-info {
  border-color: rgba(0, 122, 255, 0.32);
  background: var(--s-accent-soft);
}

.of-snip-toast-close {
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  padding: 2px;
  display: inline-flex;
  opacity: 0.75;
}

.of-snip-toast-close:hover {
  opacity: 1;
}

/* Trigger tester */
.of-snip-tester {
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid var(--s-border);
  background: var(--s-bg-subtle);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.of-snip-tester-top {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.of-snip-tester-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--s-text-secondary);
  white-space: nowrap;
}

.of-snip-tester-top .of-snip-input {
  flex: 1;
  min-width: 220px;
}

.of-snip-tester-result {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.of-snip-tester-status {
  font-size: 12.5px;
  color: var(--s-text-secondary);
}

.of-snip-tester-status.is-matched {
  color: var(--s-success);
}

.of-snip-tester-output {
  margin: 0;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--s-border);
  background: var(--s-bg-surface);
  color: var(--s-text);
  font-family: inherit;
  font-size: 13px;
  line-height: 1.45;
  white-space: pre-wrap;
  word-break: break-word;
}

/* Banner */
.of-snip-banner {
  position: relative;
  padding: 20px 22px;
  border-radius: 14px;
  border: 1px solid var(--s-border);
  background: linear-gradient(135deg, var(--s-bg-surface) 0%, var(--s-bg-subtle) 100%);
  box-shadow: var(--s-shadow-sm);
}

.of-snip-banner-dismiss {
  position: absolute;
  top: 12px;
  right: 12px;
  border: none;
  background: transparent;
  color: var(--s-text-tertiary);
  cursor: pointer;
  padding: 4px;
  border-radius: 6px;
  display: inline-flex;
}

.of-snip-banner-dismiss:hover {
  background: var(--s-bg-hover);
  color: var(--s-text);
}

.of-snip-banner-title {
  margin: 0 0 6px;
  font-size: 16.5px;
  font-weight: 650;
}

.of-snip-banner-desc {
  margin: 0 0 14px;
  font-size: 13px;
  color: var(--s-text-secondary);
  max-width: 620px;
}

.of-snip-examples {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 14px;
}

.of-snip-example-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 12px;
  border-radius: 9px;
  border: 1px solid var(--s-border);
  background: var(--s-bg-surface);
  color: var(--s-text);
  font-family: inherit;
  font-size: 12.5px;
  text-align: left;
  cursor: pointer;
}

.of-snip-example-row:hover {
  border-color: var(--s-accent);
  background: var(--s-bg-hover);
}

.of-snip-example-trigger {
  font-style: italic;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--s-bg-pill);
  white-space: nowrap;
}

.of-snip-example-expansion {
  color: var(--s-text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.of-snip-banner-cta {
  display: flex;
  align-items: center;
}

/* Main Card */
.of-snip-card {
  border-radius: 12px;
  border: 1px solid var(--s-border);
  background: var(--s-bg-surface);
  box-shadow: var(--s-shadow-sm);
  overflow: hidden;
}

.of-snip-controls-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--s-border);
  flex-wrap: wrap;
}

.of-snip-tabs {
  display: inline-flex;
  align-items: center;
  padding: 3px;
  border-radius: 9px;
  background: var(--s-bg-pill);
  border: 1px solid var(--s-border);
}

.of-snip-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--s-text-secondary);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 550;
  cursor: pointer;
}

.of-snip-tab.is-active {
  background: var(--s-bg-surface);
  color: var(--s-text);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

.of-snip-tab-count {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--s-text-tertiary);
}

.of-snip-tools {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  justify-content: flex-end;
  min-width: 220px;
}

.of-snip-search-wrap {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1;
  max-width: 280px;
  min-width: 160px;
}

.of-snip-search-icon {
  position: absolute;
  left: 10px;
  color: var(--s-text-tertiary);
  pointer-events: none;
  display: inline-flex;
}

.of-snip-search-input {
  width: 100%;
  height: 32px;
  padding: 0 28px 0 31px;
  border-radius: 8px;
  border: 1px solid var(--s-border-strong);
  background: var(--s-bg-surface);
  color: var(--s-text);
  font-family: inherit;
  font-size: 12.5px;
}

.of-snip-search-input:focus {
  outline: none;
  border-color: var(--s-accent);
  box-shadow: var(--s-focus);
}

.of-snip-search-clear {
  position: absolute;
  right: 6px;
  border: none;
  background: transparent;
  color: var(--s-text-tertiary);
  cursor: pointer;
  padding: 3px;
  display: inline-flex;
  border-radius: 4px;
}

.of-snip-search-clear:hover {
  color: var(--s-text);
}

.of-snip-select {
  height: 32px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--s-border-strong);
  background: var(--s-bg-surface);
  color: var(--s-text);
  font-family: inherit;
  font-size: 12.5px;
  cursor: pointer;
}

.of-snip-bulk-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-snip-bulk-count {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--s-text-secondary);
  margin-right: 4px;
}

.of-snip-mode-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 16px;
  border-bottom: 1px solid var(--s-border);
  background: var(--s-bg-subtle);
  flex-wrap: wrap;
}

.of-snip-mode-pills {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.of-snip-pill-btn {
  height: 24px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--s-text-secondary);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 550;
  cursor: pointer;
}

.of-snip-pill-btn:hover {
  background: var(--s-bg-hover);
  color: var(--s-text);
}

.of-snip-pill-btn.is-active {
  background: var(--s-accent-soft);
  border-color: rgba(0, 122, 255, 0.25);
  color: var(--s-accent);
}

.of-snip-select-all {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--s-text-secondary);
  cursor: pointer;
}

.of-snip-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.of-snip-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 16px;
  border-bottom: 1px solid var(--s-border);
  transition: background-color 120ms ease;
}

.of-snip-row:last-child {
  border-bottom: none;
}

.of-snip-row:hover {
  background: var(--s-bg-hover);
}

.of-snip-row.is-selected {
  background: var(--s-accent-soft);
}

.of-snip-row.is-paused .of-snip-row-body {
  opacity: 0.62;
}

.of-snip-row-left {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-width: 0;
  flex: 1;
}

.of-snip-checkbox {
  margin-top: 4px;
  cursor: pointer;
}

.of-snip-row-body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  flex: 1;
}

.of-snip-row-head {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.of-snip-trigger-chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 7px;
  border: 1px solid var(--s-border);
  background: var(--s-bg-subtle);
  font-size: 13px;
  font-weight: 600;
  color: var(--s-text);
}

.of-snip-arrow {
  font-size: 12.5px;
  color: var(--s-text-tertiary);
}

.of-snip-badge {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 550;
  background: var(--s-bg-pill);
  color: var(--s-text-secondary);
  text-transform: capitalize;
}

.of-snip-badge-mode {
  background: var(--s-accent-soft);
  color: var(--s-accent);
}

.of-snip-badge.is-muted {
  color: var(--s-text-tertiary);
}

.of-snip-expansion {
  font-size: 13px;
  line-height: 1.48;
  color: var(--s-text-secondary);
  white-space: pre-wrap;
  word-break: break-word;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.of-snip-expansion.is-expanded {
  display: block;
  -webkit-line-clamp: unset;
  overflow: visible;
}

.of-snip-expand-link {
  align-self: flex-start;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--s-accent);
  font-family: inherit;
  font-size: 12px;
  font-weight: 550;
  cursor: pointer;
}

.of-snip-expand-link:hover {
  text-decoration: underline;
}

.of-snip-meta-line {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.of-snip-desc {
  font-size: 12px;
  color: var(--s-text-tertiary);
}

.of-snip-alias-chip {
  font-size: 11.5px;
  padding: 1px 7px;
  border-radius: 6px;
  border: 1px solid var(--s-border);
  background: var(--s-bg-subtle);
  color: var(--s-text-secondary);
}

.of-snip-highlight {
  background: rgba(255, 204, 0, 0.35);
  color: inherit;
  border-radius: 3px;
  padding: 0 1px;
}

.of-snip-row-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.of-snip-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--s-text-secondary);
  cursor: pointer;
}

.of-snip-icon-btn:hover {
  background: var(--s-bg-hover);
  color: var(--s-text);
}

.of-snip-icon-btn.is-copied {
  color: var(--s-success);
}

.of-snip-icon-btn.is-danger:hover {
  background: var(--s-danger-soft);
  color: var(--s-danger);
}

.of-snip-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  width: 34px;
  height: 20px;
  padding: 2px;
  border: none;
  border-radius: 999px;
  background: var(--s-border-strong);
  cursor: pointer;
  transition: background-color 140ms ease;
}

.of-snip-switch.is-on {
  background: var(--s-accent);
}

.of-snip-switch-thumb {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
  transform: translateX(0);
  transition: transform 140ms ease;
}

.of-snip-switch.is-on .of-snip-switch-thumb {
  transform: translateX(14px);
}

.of-snip-loading {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.of-snip-skeleton-row {
  height: 54px;
  border-radius: 8px;
  background: var(--s-bg-pill);
  opacity: 0.65;
}

.of-snip-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 8px;
  padding: 42px 20px;
}

.of-snip-empty-title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 600;
}

.of-snip-empty-desc {
  margin: 0;
  font-size: 13px;
  color: var(--s-text-secondary);
  max-width: 420px;
}

/* Modal */
.of-snip-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(4px);
}

.of-snip-modal {
  width: 100%;
  max-width: 560px;
  max-height: calc(100vh - 32px);
  overflow-y: auto;
  border-radius: 14px;
  border: 1px solid var(--s-border-strong);
  background: var(--s-bg-surface);
  color: var(--s-text);
  padding: 20px 22px;
  box-shadow: var(--s-shadow-md);
}

.of-snip-modal-sm {
  max-width: 400px;
}

.of-snip-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.of-snip-modal-title {
  margin: 0;
  font-size: 17px;
  font-weight: 650;
}

.of-snip-modal-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.of-snip-field-grid {
  display: grid;
  grid-template-columns: 1fr 140px;
  gap: 10px;
}

.of-snip-field-grid.is-equal {
  grid-template-columns: 1fr 1fr;
}

.of-snip-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.of-snip-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.of-snip-label {
  font-size: 12px;
  font-weight: 550;
  color: var(--s-text-secondary);
}

.of-snip-counter {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--s-text-tertiary);
}

.of-snip-counter.is-over {
  color: var(--s-danger);
  font-weight: 600;
}

.of-snip-mode-hint {
  margin: -4px 0 2px;
  font-size: 12px;
  color: var(--s-text-tertiary);
}

.of-snip-input {
  width: 100%;
  height: 34px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--s-border-strong);
  background: var(--s-bg-surface);
  color: var(--s-text);
  font-family: inherit;
  font-size: 13px;
}

.of-snip-textarea {
  width: 100%;
  padding: 9px 11px;
  border-radius: 8px;
  border: 1px solid var(--s-border-strong);
  background: var(--s-bg-surface);
  color: var(--s-text);
  font-family: inherit;
  font-size: 13px;
  line-height: 1.48;
  resize: vertical;
  min-height: 110px;
}

.of-snip-input:focus,
.of-snip-textarea:focus {
  outline: none;
  border-color: var(--s-accent);
  box-shadow: var(--s-focus);
}

.of-snip-check-label {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  color: var(--s-text-secondary);
  cursor: pointer;
}

.of-snip-modal-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 6px;
}

.of-snip-shortcut-hint {
  font-size: 11.5px;
  color: var(--s-text-tertiary);
}

.of-snip-modal-buttons {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.of-snip-delete-subtitle {
  margin: 8px 0 16px;
  font-size: 13px;
  color: var(--s-text-secondary);
}

.of-snip-dropzone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 6px;
  padding: 28px 18px;
  border-radius: 12px;
  border: 1.5px dashed var(--s-border-strong);
  background: var(--s-bg-subtle);
  cursor: pointer;
}

.of-snip-dropzone.is-dragging,
.of-snip-dropzone:hover {
  border-color: var(--s-accent);
  background: var(--s-accent-soft);
}

.of-snip-dropzone-title {
  margin: 4px 0 0;
  font-size: 13.5px;
}

.of-snip-dropzone-hint {
  margin: 0;
  font-size: 12px;
  color: var(--s-text-secondary);
}

.of-snip-import-error {
  margin: 10px 0 0;
  font-size: 12.5px;
  color: var(--s-danger);
}

.of-snip-import-summary {
  margin: 0 0 10px;
  font-size: 13px;
  color: var(--s-text-secondary);
}

.of-snip-import-list {
  list-style: none;
  margin: 0 0 12px;
  padding: 0;
  max-height: 220px;
  overflow-y: auto;
  border: 1px solid var(--s-border);
  border-radius: 8px;
}

.of-snip-import-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  font-size: 12.5px;
  border-bottom: 1px solid var(--s-border);
}

.of-snip-import-item:last-child {
  border-bottom: none;
}

.of-snip-import-trigger {
  white-space: nowrap;
}

.of-snip-import-exp {
  color: var(--s-text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.of-snip-import-more {
  padding: 8px 12px;
  font-size: 12px;
  color: var(--s-text-tertiary);
}

.of-snip-import-done-title {
  margin: 6px 0 16px;
  font-size: 14px;
  font-weight: 600;
}

@media (max-width: 640px) {
  .of-snip-row {
    flex-wrap: wrap;
  }

  .of-snip-field-grid,
  .of-snip-field-grid.is-equal {
    grid-template-columns: 1fr;
  }

  .of-snip-modal-actions {
    flex-direction: column;
    align-items: stretch;
  }
}
`;export{it as SnippetsView,it as default};