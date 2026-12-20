import{a as e,c as t,s as n,t as r}from"./index-B_Uw4oQW.js";var i=t(n(),1),a=r(),o=`open-flow:dictionary:v1`,s=`open-flow:dictionary-starred:v1`,c=`open-flow:dictionary-categories:v1`,l=`open-flow:dictionary-tags:v1`,u=120,d=32,f=8,p=3145728,ee=2e3,m=[{value:`general`,label:`General`,description:`Everyday terms & vocabulary`},{value:`name`,label:`Name`,description:`People, brands & places`},{value:`technical`,label:`Technical`,description:`Code, tools & domain jargon`},{value:`acronym`,label:`Acronym`,description:`Abbreviations & initialisms`},{value:`custom`,label:`Custom`,description:`Specialized personal terms`}],h={general:`General`,name:`Name`,technical:`Technical`,acronym:`Acronym`,custom:`Custom`},te=[{phrase:`Open Flow`,category:`general`},{phrase:`Kubernetes`,category:`technical`},{phrase:`Anthropic`,category:`name`},{phrase:`gRPC`,category:`acronym`},{phrase:`PostgreSQL`,replacement:`post gres QL`,category:`technical`}],ne=new Set([`general`,`name`,`technical`,`acronym`,`custom`]);function g(e){return typeof e==`object`&&!!e}function _(e){return e.replace(/^[\s\u200B-\u200D\uFEFF]+|[\s\u200B-\u200D\uFEFF]+$/g,``)}function re(e){return _(e).toLowerCase()}function v(e){return _(e).replace(/^#+/,``).replace(/\s+/g,`-`).toLowerCase().slice(0,d)}function ie(e){let t=new Set,n=[];for(let r of e.split(`,`)){let e=_(r);if(!e)continue;let i=e.toLowerCase();t.has(i)||(t.add(i),n.push(e))}return n}function ae(e){let t=new Set,n=[];for(let r of e.split(/[,;]/)){let e=v(r);if(e&&!t.has(e)&&(t.add(e),n.push(e),n.length>=f))break}return n}function y(){return typeof crypto<`u`&&typeof crypto.randomUUID==`function`?crypto.randomUUID():`dict-${Date.now()}-${Math.random().toString(36).slice(2,9)}`}function b(e){if(!g(e))return null;let t=_(typeof e.phrase==`string`?e.phrase:typeof e.word==`string`?e.word:typeof e.term==`string`?e.term:``);if(!t)return null;let n=typeof e.replacement==`string`?_(e.replacement):``,r=n.length>0?n:null,i=(Array.isArray(e.aliases)?e.aliases:Array.isArray(e.spokenForms)?e.spokenForms:[]).filter(e=>typeof e==`string`).map(_).filter(Boolean),a=typeof e.category==`string`&&ne.has(e.category)?e.category:`general`,o=Date.now(),s=typeof e.createdAt==`number`&&Number.isFinite(e.createdAt)?e.createdAt:o,c=typeof e.updatedAt==`number`&&Number.isFinite(e.updatedAt)?e.updatedAt:s;return{id:typeof e.id==`string`&&e.id.trim()?e.id:y(),phrase:t,replacement:r,aliases:i,caseSensitive:typeof e.caseSensitive==`boolean`&&e.caseSensitive,enabled:typeof e.enabled!=`boolean`||e.enabled,category:a,usageCount:typeof e.usageCount==`number`&&Number.isFinite(e.usageCount)?e.usageCount:0,createdAt:s,updatedAt:c}}function x(){try{if(typeof window>`u`||!window.localStorage)return[];let e=window.localStorage.getItem(o);if(!e)return[];let t=JSON.parse(e);return Array.isArray(t)?t.map(b).filter(e=>e!==null):[]}catch{return[]}}function S(e){try{if(typeof window>`u`||!window.localStorage)return;window.localStorage.setItem(o,JSON.stringify(e))}catch{}}function oe(){try{if(typeof window>`u`||!window.localStorage)return new Set;let e=window.localStorage.getItem(s);if(!e)return new Set;let t=JSON.parse(e);return Array.isArray(t)?new Set(t.filter(e=>typeof e==`string`)):new Set}catch{return new Set}}function se(e){try{if(typeof window>`u`||!window.localStorage)return;window.localStorage.setItem(s,JSON.stringify(Array.from(e)))}catch{}}function ce(){try{if(typeof window>`u`||!window.localStorage)return{};let e=window.localStorage.getItem(c);if(!e)return{};let t=JSON.parse(e);if(!g(t))return{};let n={};for(let[e,r]of Object.entries(t))typeof r==`string`&&ne.has(r)&&(n[e]=r);return n}catch{return{}}}function le(e){try{if(typeof window>`u`||!window.localStorage)return;window.localStorage.setItem(c,JSON.stringify(e))}catch{}}function ue(){try{if(typeof window>`u`||!window.localStorage)return{};let e=window.localStorage.getItem(l);if(!e)return{};let t=JSON.parse(e);if(!g(t))return{};let n={};for(let[e,r]of Object.entries(t)){if(!Array.isArray(r))continue;let t=r.filter(e=>typeof e==`string`).map(v).filter(Boolean);t.length>0&&(n[e]=Array.from(new Set(t)).slice(0,f))}return n}catch{return{}}}function de(e){try{if(typeof window>`u`||!window.localStorage)return;window.localStorage.setItem(l,JSON.stringify(e))}catch{}}function et(e){let t=Date.now();return{id:y(),phrase:e.phrase,replacement:e.replacement??null,aliases:e.aliases??[],caseSensitive:e.caseSensitive??!1,enabled:e.enabled??!0,category:e.category??`general`,usageCount:0,createdAt:t,updatedAt:t}}function tt(){let t=function(){if(typeof window<`u`)return window}(),n=t?[t.openflow,t.openFlow,t.electronAPI,t.api].filter(g):[];for(let t of n)if(typeof t.invoke==`function`){let n=t.invoke;return{hasIpc:!0,list:async()=>{let t=await n(e.DICTIONARY_LIST);return Array.isArray(t)?t.map(b).filter(e=>e!==null):[]},add:async t=>{let r=b(await n(e.DICTIONARY_ADD,t));return r?{...r,category:r.category===`general`?t.category??r.category:r.category}:et(t)},update:async(t,r)=>{let i=b(await n(e.DICTIONARY_UPDATE,t));return i?{...i,category:i.category===`general`?t.category??r.category:i.category}:{...r,...t,updatedAt:Date.now()}},remove:async t=>{let r=await n(e.DICTIONARY_DELETE,t);return typeof r!=`boolean`||r}}}for(let e of n){let t=e.dictionary;if(g(t)&&typeof t.list==`function`){let e=t.list,n=typeof t.add==`function`?t.add:null,r=typeof t.update==`function`?t.update:null,i=typeof t.remove==`function`?t.remove:typeof t.delete==`function`?t.delete:null;return{hasIpc:!0,list:async()=>{let t=await e();return Array.isArray(t)?t.map(b).filter(e=>e!==null):[]},add:async e=>{if(n){let t={phrase:e.phrase,word:e.phrase,replacement:e.replacement??void 0,aliases:e.aliases??[],caseSensitive:e.caseSensitive??!1,enabled:e.enabled??!0,category:e.category??`general`},r=b(await n(t));if(r)return{...r,category:r.category===`general`?e.category??r.category:r.category}}return et(e)},update:async(e,t)=>{if(r){let n=b(await r({...e,word:e.phrase??t.phrase}));if(n)return{...n,category:n.category===`general`?e.category??t.category:n.category}}if(i&&n){await i(t.id);let r=e.phrase??t.phrase,a=e.category??t.category,o=b(await n({phrase:r,word:r,replacement:e.replacement===void 0?t.replacement??void 0:e.replacement??void 0,aliases:e.aliases??t.aliases,caseSensitive:e.caseSensitive??t.caseSensitive,enabled:e.enabled??t.enabled,category:a}));if(o)return{...o,category:o.category===`general`?a:o.category}}return{...t,...e,updatedAt:Date.now()}},remove:async e=>{if(!i)return!0;let t=await i(e);return typeof t!=`boolean`||t}}}}return{hasIpc:!1,list:async()=>x(),add:async e=>{let t=et(e);return S([t,...x()]),t},update:async(e,t)=>{let n={...t,...e,updatedAt:Date.now()};return S(x().map(e=>e.id===t.id?n:e)),n},remove:async e=>{let t=x(),n=t.filter(t=>t.id!==e);return S(n),n.length!==t.length}}}function nt(e){let t=[],n=[],r=``,i=!1;for(let a=0;a<e.length;a+=1){let o=e[a];i?o===`"`?e[a+1]===`"`?(r+=`"`,a+=1):i=!1:r+=o:o===`"`?i=!0:o===`,`?(n.push(r),r=``):o===`\r`?(e[a+1]===`
`&&(a+=1),n.push(r),t.push(n),n=[],r=``):o===`
`?(n.push(r),t.push(n),n=[],r=``):r+=o}return(r.length>0||n.length>0)&&(n.push(r),t.push(n)),t}function rt(e,t){let n=nt(e).filter(e=>e.some(e=>_(e).length>0));if(n.length===0)return{validItems:[],duplicateCount:0,skippedInvalidCount:0};let r=n[0].map(e=>_(e).toLowerCase()),i=r.some(e=>[`phrase`,`word`,`term`,`correct`,`replacement`,`misspelling`,`category`,`aliases`,`variants`,`tags`].includes(e)),a=0,o=1,s=2,c=3,l=-1,d=-1,f=-1,p=0;if(i){p=1;let e=r.findIndex(e=>[`phrase`,`word`,`term`,`correct`].includes(e)),t=r.findIndex(e=>[`replacement`,`misspelling`,`spoken`,`from`].includes(e)),n=r.findIndex(e=>e===`category`),i=r.findIndex(e=>[`casesensitive`,`case_sensitive`,`case`].includes(e)),u=r.findIndex(e=>[`aliases`,`variants`,`spokenforms`].includes(e)),ee=r.findIndex(e=>[`tags`,`labels`].includes(e)),m=r.findIndex(e=>[`enabled`,`active`].includes(e));a=e>=0?e:0,o=t,s=n,c=i,l=u,d=ee,f=m}let ee=new Set,m=[],h=0,te=0;for(let e=p;e<n.length;e+=1){let r=n[e],i=_(r[a]??``).slice(0,u);if(!i){te+=1;continue}let p=re(i);if(t.has(p)||ee.has(p)){h+=1;continue}ee.add(p);let g=o>=0?_(r[o]??``):``,v=g?g.slice(0,u):null,y=s>=0?_(r[s]??``).toLowerCase():``,b=ne.has(y)?y:`general`,x=c>=0?_(r[c]??``).toLowerCase():``,S=x===`true`||x===`1`||x===`yes`,oe=l>=0?ie((r[l]??``).replace(/;/g,`,`)):[],se=d>=0?ae(r[d]??``):[],ce=f>=0?_(r[f]??``).toLowerCase():``,le=ce===``||ce!==`false`&&ce!==`0`&&ce!==`no`;m.push({input:{phrase:i,replacement:v,category:b,caseSensitive:S,enabled:le,aliases:oe},tags:se})}return{validItems:m,duplicateCount:h,skippedInvalidCount:te}}function it(e){return/[",\n\r]/.test(e)?`"${e.replace(/"/g,`""`)}"`:e}function C(e){return e.replace(/[.*+?^${}()|[\]\\]/g,`\\$&`)}function at(e){return e.trim().toLowerCase().split(/\s+/).filter(Boolean)}function ot(e,t,n){if(t.length===0)return!0;let r=[e.phrase.toLowerCase(),e.replacement?.toLowerCase()??``,...e.aliases.map(e=>e.toLowerCase()),e.category.toLowerCase(),h[e.category].toLowerCase(),...n.map(e=>e.toLowerCase())];return t.every(e=>{let t=e.startsWith(`#`)&&e.length>1?e.slice(1):e;return r.some(e=>e.includes(t))})}function st(e,t){if(!e.trim()||t.length===0)return{outputText:e,appliedMatches:[],disabledMatches:[]};let n=[];for(let e of t){let t=new Set;e.replacement&&t.add(e.replacement);for(let n of e.aliases)n&&t.add(n);e.replacement||t.add(e.phrase);for(let r of t)try{let t=C(r),i=e.caseSensitive?`gu`:`giu`,a=RegExp(`(?<![\\p{L}\\p{N}_])${t}(?![\\p{L}\\p{N}_])`,i);n.push({entry:e,source:r,regex:a})}catch{let t=C(r),i=e.caseSensitive?`g`:`gi`;n.push({entry:e,source:r,regex:new RegExp(t,i)})}}let r=[];for(let t of n){if(t.entry.enabled)continue;t.regex.lastIndex=0;let n=t.regex.exec(e);n&&r.push({entryId:t.entry.id,matchedText:n[0],outputText:t.entry.phrase,category:t.entry.category,disabled:!0})}let i=n.filter(e=>e.entry.enabled).sort((e,t)=>t.source.length-e.source.length);if(i.length===0)return{outputText:e,appliedMatches:[],disabledMatches:r};let a=[],o=0,s=``;for(;o<e.length;){let t=null;for(let n of i){n.regex.lastIndex=o;let r=n.regex.exec(e);r&&(!t||r.index<t.index||r.index===t.index&&r[0].length>t.length)&&(t={index:r.index,length:r[0].length,cand:n,text:r[0]})}if(!t){s+=e.slice(o);break}t.index>o&&(s+=e.slice(o,t.index)),s+=t.cand.entry.phrase,a.push({entryId:t.cand.entry.id,matchedText:t.text,outputText:t.cand.entry.phrase,category:t.cand.entry.category,disabled:!1}),o=t.index+Math.max(1,t.length)}return{outputText:s,appliedMatches:a,disabledMatches:r}}function w({text:e,query:t}){let n=i.useMemo(()=>{let e=at(t).map(e=>e.startsWith(`#`)&&e.length>1?e.slice(1):e);return Array.from(new Set(e)).sort((e,t)=>t.length-e.length)},[t]);if(n.length===0)return a.jsx(a.Fragment,{children:e});let r=RegExp(`(${n.map(C).join(`|`)})`,`gi`),o=e.split(r);if(o.length<=1)return a.jsx(a.Fragment,{children:e});let s=new Set(n.map(e=>e.toLowerCase()));return a.jsx(a.Fragment,{children:o.map((e,t)=>s.has(e.toLowerCase())?a.jsx(`mark`,{className:`of-dict-highlight`,children:e},`${t}-${e}`):a.jsx(i.Fragment,{children:e},`${t}-${e}`))})}function ct(){return a.jsxs(`svg`,{width:`14`,height:`14`,viewBox:`0 0 18 18`,fill:`none`,"aria-hidden":`true`,children:[a.jsx(`circle`,{cx:`8`,cy:`8`,r:`4.75`,stroke:`currentColor`,strokeWidth:`1.5`}),a.jsx(`path`,{d:`M11.75 11.75L15 15`,stroke:`currentColor`,strokeWidth:`1.5`,strokeLinecap:`round`})]})}function lt(){return a.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:a.jsx(`path`,{d:`M8 3.25v9.5M3.25 8h9.5`,stroke:`currentColor`,strokeWidth:`1.7`,strokeLinecap:`round`})})}function ut(){return a.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:a.jsx(`path`,{d:`M8 10.5V3.25M5.25 5.75L8 3l2.75 2.75M3 11.75v1a1 1 0 001 1h8a1 1 0 001-1v-1`,stroke:`currentColor`,strokeWidth:`1.45`,strokeLinecap:`round`,strokeLinejoin:`round`})})}function dt(){return a.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:a.jsx(`path`,{d:`M8 2.75v7.25M5.25 7.5L8 10.25l2.75-2.75M3 11.75v1a1 1 0 001 1h8a1 1 0 001-1v-1`,stroke:`currentColor`,strokeWidth:`1.45`,strokeLinecap:`round`,strokeLinejoin:`round`})})}function en(){return a.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:a.jsx(`path`,{d:`M11.4 2.6a1.4 1.4 0 012 2L5.5 12.5 2.75 13.25l.75-2.75 7.9-7.9z`,stroke:`currentColor`,strokeWidth:`1.4`,strokeLinecap:`round`,strokeLinejoin:`round`})})}function tn(){return a.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:a.jsx(`path`,{d:`M2.75 4.25h10.5M6 4.25V3a.75.75 0 01.75-.75h2.5A.75.75 0 0110 3v1.25M12 4.25l-.6 8.1a1.25 1.25 0 01-1.25 1.15H5.85a1.25 1.25 0 01-1.25-1.15L4 4.25`,stroke:`currentColor`,strokeWidth:`1.4`,strokeLinecap:`round`,strokeLinejoin:`round`})})}function nn({filled:e}){return a.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:e?`currentColor`:`none`,"aria-hidden":`true`,children:a.jsx(`path`,{d:`M8 2.25l1.75 3.55 3.92.57-2.83 2.76.67 3.9L8 11.2l-3.51 1.84.67-3.9L2.33 6.37l3.92-.57L8 2.25z`,stroke:`currentColor`,strokeWidth:`1.35`,strokeLinejoin:`round`})})}function rn(){return a.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:a.jsx(`path`,{d:`M5 3.5l7.5 4.5L5 12.5V3.5z`,stroke:`currentColor`,strokeWidth:`1.4`,strokeLinejoin:`round`})})}function an(){return a.jsxs(`svg`,{width:`12`,height:`12`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:[a.jsx(`path`,{d:`M2.5 8.3V3.75A1.25 1.25 0 013.75 2.5H8.3a1.25 1.25 0 01.88.37l4.2 4.2a1.25 1.25 0 010 1.77l-4.54 4.54a1.25 1.25 0 01-1.77 0l-4.2-4.2a1.25 1.25 0 01-.37-.88z`,stroke:`currentColor`,strokeWidth:`1.35`,strokeLinejoin:`round`}),a.jsx(`circle`,{cx:`5.75`,cy:`5.75`,r:`0.9`,fill:`currentColor`})]})}function T(){return a.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:a.jsx(`path`,{d:`M4 4l8 8M12 4l-8 8`,stroke:`currentColor`,strokeWidth:`1.6`,strokeLinecap:`round`})})}function on({entries:e,initialEntries:t,loading:n,onLoad:r,onAdd:o,onUpdate:s,onDelete:c,addWordRequest:l,onAddWordRequestHandled:d,className:ne=``}={}){let g=i.useId(),v=e!==void 0,y=i.useMemo(()=>tt(),[]),[b,nt]=i.useState(()=>ce()),[C,on]=i.useState(()=>ue()),[cn,ln]=i.useState(()=>e||t||x()),[un,dn]=i.useState(!v&&!t),[E,er]=i.useState(()=>oe()),[D,tr]=i.useState(`all`),[O,nr]=i.useState(`all`),[k,rr]=i.useState(`all`),[A,ir]=i.useState(null),[j,ar]=i.useState(``),[or,sr]=i.useState(`newest`),[M,N]=i.useState(()=>new Set),cr=i.useRef(null),lr=i.useRef(!1),[P,F]=i.useState({phrase:``,replacement:``,showReplacement:!1,category:`general`,isSubmitting:!1}),[ur,I]=i.useState(null),[dr,ei]=i.useState(``),[ti,ni]=i.useState(!1),[ri,ii]=i.useState(``),[L,R]=i.useState(null),[z,ai]=i.useState(!1),[B,V]=i.useState(null),[oi,si]=i.useState(!1),[ci,li]=i.useState(!1),[ui,H]=i.useState(null),[U,di]=i.useState(null),[ea,ta]=i.useState(null),[W,na]=i.useState(!1),[G,ra]=i.useState(null),[ia,aa]=i.useState(!1),oa=i.useRef(null),sa=i.useRef(null),ca=i.useRef(null),K=i.useRef(!0),la=i.useRef(null);i.useEffect(()=>(K.current=!0,()=>{K.current=!1}),[]);let ua=e??cn,q=i.useMemo(()=>ua.map(e=>{let t=b[e.id];return e.category===`general`&&t&&t!==`general`?{...e,category:t}:e}),[b,ua]),da=n??un,J=i.useCallback((e,t)=>{ra({id:Date.now(),kind:e,text:t})},[]);i.useEffect(()=>{if(!G)return;let e=window.setTimeout(()=>{ra(e=>e?.id===G.id?null:e)},4e3);return()=>window.clearTimeout(e)},[G]);let eo=i.useCallback((e,t)=>{nt(n=>{if(n[e]===t)return n;let r={...n,[e]:t};return le(r),r})},[]),to=i.useCallback((e,t)=>{on(n=>{let r={...n};if(t.length===0){if(!(e in r))return n;delete r[e]}else r[e]=t;return de(r),r})},[]),no=i.useCallback(e=>{er(t=>{if(!t.has(e))return t;let n=new Set(t);return n.delete(e),se(n),n}),nt(t=>{if(!(e in t))return t;let n={...t};return delete n[e],le(n),n}),on(t=>{if(!(e in t))return t;let n={...t};return delete n[e],de(n),n})},[]),ro=i.useCallback(async()=>{if(!v){dn(!0);try{let e=r?await r():await y.list();if(!K.current)return;ln(e),!r&&!y.hasIpc&&S(e)}catch{K.current&&J(`error`,`Failed to load dictionary entries.`)}finally{K.current&&dn(!1)}}},[y,v,r,J]);i.useEffect(()=>{!v&&!t?ro():dn(!1)},[t,v,ro]);let Y=i.useCallback(e=>{let t=!!e?.replacement;I(null),R({mode:`add`,editingId:null,isCorrection:t,phrase:e?.phrase??``,replacement:e?.replacement??``,aliasesText:``,category:e?.category??(O===`all`?`general`:O),tags:A?[A]:[],tagDraft:``,caseSensitive:!1,enabled:!0,addAnother:!1})},[O,A]),io=i.useCallback(e=>{I(null),R({mode:`edit`,editingId:e.id,isCorrection:!!e.replacement,phrase:e.phrase,replacement:e.replacement??``,aliasesText:e.aliases.join(`, `),category:e.category,tags:C[e.id]??[],tagDraft:``,caseSensitive:e.caseSensitive,enabled:e.enabled,addAnother:!1})},[C]);i.useEffect(()=>{l&&la.current!==l.nonce&&(la.current=l.nonce,Y({phrase:l.phrase,replacement:l.replacement,category:l.category}),d?.())},[l,d,Y]);let ao=L!==null;i.useEffect(()=>{if(!ao)return;let e=window.setTimeout(()=>{sa.current?.focus()},10);return()=>window.clearTimeout(e)},[ao]),i.useEffect(()=>{if(!ur)return;let e=e=>{e.target?.closest(`[data-inline-category-popover]`)||I(null)};return document.addEventListener(`mousedown`,e),()=>document.removeEventListener(`mousedown`,e)},[ur]),i.useEffect(()=>{let e=e=>{let t=e.metaKey||e.ctrlKey,n=e.target,r=n!==null&&(n.tagName===`INPUT`||n.tagName===`TEXTAREA`||n.tagName===`SELECT`||n.isContentEditable);if(e.key===`Escape`){if(ur){I(null);return}if(B){V(null);return}if(L){R(null);return}if(oi){si(!1);return}if(M.size>0){N(new Set);return}j&&document.activeElement===oa.current&&ar(``)}else L||B||oi||(t&&e.key.toLowerCase()===`f`||e.key===`/`&&!t&&!r?(e.preventDefault(),oa.current?.focus()):t&&e.key.toLowerCase()===`n`&&(e.preventDefault(),Y()))};return window.addEventListener(`keydown`,e),()=>window.removeEventListener(`keydown`,e)},[B,oi,ur,L,Y,j,M.size]);let oo=i.useMemo(()=>{let e=0,t=0,n=0;for(let r of q)r.replacement?t+=1:e+=1,r.enabled&&(n+=1);return{all:q.length,words:e,corrections:t,enabled:n,disabled:q.length-n}},[q]),so=i.useMemo(()=>new Set(q.map(e=>re(e.phrase))),[q]),co=i.useMemo(()=>{let e=new Map;for(let t of q)for(let n of C[t.id]??[])e.set(n,(e.get(n)??0)+1);return Array.from(e.entries()).sort((e,t)=>t[1]-e[1]||e[0].localeCompare(t[0])).map(([e,t])=>({tag:e,count:t}))},[C,q]),lo=i.useMemo(()=>at(j),[j]),uo=i.useMemo(()=>{let e={all:0,general:0,name:0,technical:0,acronym:0,custom:0};for(let t of q){if(D===`words`&&t.replacement||D===`corrections`&&!t.replacement||k===`enabled`&&!t.enabled||k===`disabled`&&t.enabled||k===`starred`&&!E.has(t.id))continue;let n=C[t.id]??[];(!A||n.includes(A))&&ot(t,lo,n)&&(e.all+=1,e[t.category]+=1)}return e},[D,C,q,lo,E,k,A]),X=i.useMemo(()=>{let e=[...q.filter(e=>{if(D===`words`&&e.replacement||D===`corrections`&&!e.replacement||O!==`all`&&e.category!==O||k===`enabled`&&!e.enabled||k===`disabled`&&e.enabled||k===`starred`&&!E.has(e.id))return!1;let t=C[e.id]??[];return A&&!t.includes(A)?!1:ot(e,lo,t)})];switch(or){case`oldest`:e.sort((e,t)=>e.createdAt-t.createdAt);break;case`alphabetical`:e.sort((e,t)=>e.phrase.localeCompare(t.phrase)||(e.replacement??``).localeCompare(t.replacement??``));break;case`most-used`:e.sort((e,t)=>t.usageCount-e.usageCount||t.updatedAt-e.updatedAt);break;case`starred`:e.sort((e,t)=>{let n=+!!E.has(e.id),r=+!!E.has(t.id);return n===r?t.updatedAt-e.updatedAt:r-n});break;default:e.sort((e,t)=>t.updatedAt-e.updatedAt||t.createdAt-e.createdAt)}return e},[D,O,C,q,lo,or,E,k,A]),Z=i.useMemo(()=>ti?st(ri,q):null,[q,ti,ri]);i.useEffect(()=>{let e=new Set(X.map(e=>e.id));N(t=>{if(t.size===0)return t;let n=!1,r=new Set;for(let i of t)e.has(i)?r.add(i):n=!0;return n?r:t})},[X]);let es=i.useCallback(e=>{er(t=>{let n=new Set(t);return n.has(e)?n.delete(e):n.add(e),se(n),n})},[]),ts=i.useCallback((e,t,n)=>{N(r=>{let i=new Set(r);if(n&&cr.current!==null){let e=Math.min(cr.current,t),n=Math.max(cr.current,t);for(let t=e;t<=n;t+=1){let e=X[t];e&&i.add(e.id)}}else i.has(e)?i.delete(e):i.add(e);return i}),cr.current=t},[X]),ns=X.length>0&&X.every(e=>M.has(e.id)),rs=i.useCallback(()=>{N(ns?new Set:new Set(X.map(e=>e.id)))},[ns,X]),is=i.useCallback((e,t,n)=>q.find(r=>r.id!==n&&(t&&r.caseSensitive?r.phrase===e:re(r.phrase)===re(e))),[q]),Q=i.useCallback(async(e,t=[])=>{let n;return n=o?await o(e)??et(e):await y.add(e),e.category&&eo(n.id,e.category),t.length>0&&to(n.id,t),v||ln(e=>{let t=[n,...e];return!o&&!y.hasIpc&&S(t),t}),n},[y,v,o,eo,to]),$=i.useCallback(async(e,t)=>{let n;return n=s?await s(e)??{...t,...e,updatedAt:Date.now()}:await y.update(e,t),e.category&&eo(t.id,e.category),v||ln(e=>{let r=e.map(e=>e.id===t.id?n:e);return!s&&!y.hasIpc&&S(r),r}),n},[y,v,s,eo]),as=i.useCallback(async e=>{if(c){if(await c(e)===!1)return!1}else if(!await y.remove(e))return!1;return v||ln(t=>{let n=t.filter(t=>t.id!==e);return!c&&!y.hasIpc&&S(n),n}),no(e),!0},[y,v,c,no]),os=i.useCallback(async e=>{try{await $({id:e.id,enabled:!e.enabled},e),J(`info`,e.enabled?`Disabled “${e.phrase}”.`:`Enabled “${e.phrase}”.`)}catch{J(`error`,`Failed to update “${e.phrase}”.`)}},[$,J]),ss=i.useCallback(async(e,t)=>{if(I(null),e.category!==t)try{await $({id:e.id,category:t},e),J(`success`,`Tagged “${e.phrase}” as ${h[t]}.`)}catch{J(`error`,`Failed to update category for “${e.phrase}”.`)}},[$,J]),cs=i.useCallback(async e=>{if(e.preventDefault(),P.isSubmitting)return;let t=_(P.phrase).slice(0,u),n=P.showReplacement?_(P.replacement).slice(0,u):``;if(!t)J(`error`,`Enter a word or phrase to quick-add.`);else if(is(t,!1))J(`error`,`“${t}” already exists in your dictionary.`);else{F(e=>({...e,isSubmitting:!0}));try{if(await Q({phrase:t,replacement:n||null,aliases:[],category:P.category,caseSensitive:!1,enabled:!0},A?[A]:[]),!K.current)return;F(e=>({...e,phrase:``,replacement:``,isSubmitting:!1})),J(`success`,n?`Added rule: “${n}” → “${t}”.`:`Added “${t}” to your dictionary.`)}catch{K.current&&(F(e=>({...e,isSubmitting:!1})),J(`error`,`Could not quick-add entry. Please try again.`))}}},[is,Q,P,J,A]),ls=i.useCallback(()=>{R(e=>{if(!e)return e;let t=ae(e.tagDraft);if(t.length===0)return{...e,tagDraft:``};let n=Array.from(new Set([...e.tags,...t])).slice(0,f);return{...e,tags:n,tagDraft:``}})},[]),us=i.useCallback(async e=>{if(e.preventDefault(),!L||z)return;let t=_(L.phrase),n=L.isCorrection?_(L.replacement):``,r=ie(L.aliasesText),i=L.tagDraft.trim()?ae(L.tagDraft):[],a=Array.from(new Set([...L.tags,...i])).slice(0,f);if(!t)J(`error`,`Please enter a word or phrase.`),sa.current?.focus();else if(L.isCorrection&&!n)J(`error`,`Please enter the misspelled or spoken form to replace.`);else if(is(t,L.caseSensitive,L.editingId))J(`error`,`“${t}” already exists in your dictionary.`);else{ai(!0);try{if(L.mode===`add`){if(await Q({phrase:t,replacement:L.isCorrection?n:null,aliases:r,category:L.category,caseSensitive:L.caseSensitive,enabled:L.enabled},a),!K.current)return;if(J(`success`,L.isCorrection?`Added rule: “${n}” → “${t}”.`:`Added “${t}” to your dictionary.`),L.addAnother){R(e=>e?{...e,phrase:``,replacement:``,aliasesText:``,tagDraft:``}:null),window.setTimeout(()=>sa.current?.focus(),10);return}}else if(L.editingId){let e=q.find(e=>e.id===L.editingId);if(!e){R(null);return}if(await $({id:e.id,phrase:t,replacement:L.isCorrection?n:null,aliases:r,category:L.category,caseSensitive:L.caseSensitive,enabled:L.enabled},e),to(e.id,a),!K.current)return;J(`success`,`Updated “${t}”.`)}R(null)}catch{K.current&&J(`error`,`Could not save dictionary entry. Please try again.`)}finally{K.current&&ai(!1)}}},[q,is,z,L,Q,$,to,J]),ds=i.useCallback(async()=>{if(B&&!z){ai(!0);try{if(B.kind===`single`)await as(B.entry.id)?J(`success`,`Deleted “${B.entry.phrase}”.`):J(`error`,`Failed to delete “${B.entry.phrase}”.`);else{let e=0,t=0;for(let n of B.entries)await as(n.id)?e+=1:t+=1;N(new Set),t>0?J(`error`,`Deleted ${e}, failed to delete ${t} entries.`):J(`success`,`Deleted ${e} ${e===1?`word`:`words`}.`)}if(!K.current)return;V(null)}catch{K.current&&J(`error`,`Failed to delete selected entries.`)}finally{K.current&&ai(!1)}}},[B,z,as,J]),ec=i.useCallback(async e=>{let t=X.filter(t=>M.has(t.id)&&t.enabled!==e);if(t.length!==0)try{await Promise.all(t.map(t=>$({id:t.id,enabled:e},t))),N(new Set),J(`success`,`${e?`Enabled`:`Disabled`} ${t.length} ${t.length===1?`entry`:`entries`}.`)}catch{J(`error`,`Failed to update some selected entries.`)}},[X,$,M,J]),tc=i.useCallback(async e=>{let t=X.filter(t=>M.has(t.id)&&t.category!==e);if(ei(``),t.length===0)J(`info`,`Selected entries are already tagged as ${h[e]}.`);else try{await Promise.all(t.map(t=>$({id:t.id,category:e},t))),N(new Set),J(`success`,`Tagged ${t.length} ${t.length===1?`entry`:`entries`} as ${h[e]}.`)}catch{J(`error`,`Failed to update category for some selected entries.`)}},[X,$,M,J]),nc=i.useCallback(()=>{let e=[`phrase`,`replacement`,`category`,`caseSensitive`,`aliases`,`tags`,`enabled`],t=M.size>0?X.filter(e=>M.has(e.id)):X.length<q.length?X:q,n=[e.join(`,`),...t.map(e=>[it(e.phrase),it(e.replacement??``),it(e.category),e.caseSensitive?`true`:`false`,it(e.aliases.join(`; `)),it((C[e.id]??[]).join(`; `)),e.enabled?`true`:`false`].join(`,`))],r=new Blob([n.join(`
`)],{type:`text/csv;charset=utf-8`}),i=URL.createObjectURL(r),a=document.createElement(`a`);a.href=i,a.download=`open-flow-dictionary.csv`,document.body.appendChild(a),a.click(),a.remove(),URL.revokeObjectURL(i),J(`info`,`Exported ${t.length} dictionary ${t.length===1?`entry`:`entries`}.`)},[C,q,X,M,J]),rc=i.useCallback(async e=>{if(H(null),ta(null),!e.name.toLowerCase().endsWith(`.csv`))H(`Incorrect file type. Please choose a .csv file.`);else if(e.size>p)H(`File is too large (max 3 MB).`);else try{let t=rt(await e.text(),so);if(t.validItems.length===0&&t.duplicateCount===0){H(`No valid words were found in this CSV file.`);return}if(t.validItems.length>ee){H(`Cannot import more than ${ee.toLocaleString()} entries at once.`);return}di(t)}catch{H(`Could not read the selected CSV file.`)}},[so]),ic=i.useCallback(async()=>{if(!U||U.validItems.length===0||W)return;na(!0),H(null);let e=0;try{for(let t of U.validItems)await Q(t.input,t.tags),e+=1;if(!K.current)return;ta(e),J(`success`,`Imported ${e} ${e===1?`word`:`words`} into your dictionary.`)}catch{K.current&&(e>0?(di(t=>t?{...t,validItems:t.validItems.slice(e)}:null),H(`Imported ${e} entries before an error occurred. Remaining entries are still queued below.`)):H(`Import interrupted while saving entries. Please try again.`))}finally{K.current&&na(!1)}},[U,W,Q,J]),ac=i.useMemo(()=>X.filter(e=>M.has(e.id)),[X,M]),oc=!!j.trim()||O!==`all`||D!==`all`||k!==`all`||A!==null,sc=i.useCallback(()=>{ar(``),nr(`all`),tr(`all`),rr(`all`),ir(null)},[]),cc=L!==null&&_(L.phrase).length>0&&(!L.isCorrection||_(L.replacement).length>0);return a.jsxs(`div`,{className:`of-dict-root ${ne}`,children:[a.jsx(`style`,{children:sn}),a.jsxs(`header`,{className:`of-dict-header`,children:[a.jsxs(`div`,{children:[a.jsx(`h1`,{className:`of-dict-title`,children:`Dictionary`}),a.jsx(`p`,{className:`of-dict-subtitle`,children:`Teach Open Flow uncommon names, technical terms, category tags, and automatic spelling corrections.`})]}),a.jsxs(`div`,{className:`of-dict-header-actions`,children:[a.jsxs(`button`,{type:`button`,className:`of-dict-btn ${ti?`is-active`:``}`,"aria-expanded":ti,onClick:()=>ni(e=>!e),children:[a.jsx(rn,{}),a.jsx(`span`,{children:`Test rules`})]}),a.jsxs(`button`,{type:`button`,className:`of-dict-btn`,onClick:()=>{H(null),di(null),ta(null),si(!0)},children:[a.jsx(ut,{}),a.jsx(`span`,{children:`Import CSV`})]}),q.length>0&&a.jsxs(`button`,{type:`button`,className:`of-dict-btn`,onClick:nc,children:[a.jsx(dt,{}),a.jsx(`span`,{children:`Export`})]}),a.jsxs(`button`,{type:`button`,className:`of-dict-btn of-dict-btn-primary`,onClick:()=>Y(),"data-testid":`dictionary-add-new-button`,children:[a.jsx(lt,{}),a.jsx(`span`,{children:`Add word`})]})]})]}),G&&a.jsxs(`div`,{role:`status`,"aria-live":`polite`,className:`of-dict-toast is-${G.kind}`,children:[a.jsx(`span`,{children:G.text}),a.jsx(`button`,{type:`button`,className:`of-dict-toast-close`,"aria-label":`Dismiss notification`,onClick:()=>ra(null),children:a.jsx(T,{})})]}),ti&&a.jsxs(`section`,{className:`of-dict-tester`,"aria-label":`Dictionary rule simulator`,children:[a.jsxs(`div`,{className:`of-dict-tester-top`,children:[a.jsx(`label`,{htmlFor:`${g}-tester-input`,className:`of-dict-tester-label`,children:`Test sample transcript`}),a.jsx(`input`,{id:`${g}-tester-input`,type:`text`,className:`of-dict-input`,placeholder:`Try typing e.g. "I talked about post gres QL and kube"`,value:ri,onChange:e=>ii(e.target.value)})]}),Z&&ri.trim()&&a.jsx(`div`,{className:`of-dict-tester-result`,children:Z.appliedMatches.length>0?a.jsxs(a.Fragment,{children:[a.jsxs(`div`,{className:`of-dict-tester-status is-matched`,children:[`Applied `,Z.appliedMatches.length,` `,Z.appliedMatches.length===1?`rule`:`rules`]}),a.jsx(`div`,{className:`of-dict-tester-output`,children:Z.outputText}),a.jsx(`div`,{className:`of-dict-tester-chips`,children:Z.appliedMatches.map((e,t)=>a.jsxs(`span`,{className:`of-dict-tester-chip`,children:[a.jsx(`span`,{children:e.matchedText}),a.jsx(`span`,{"aria-hidden":`true`,children:`→`}),a.jsx(`strong`,{children:e.outputText}),a.jsx(`span`,{className:`of-dict-badge of-dict-cat-${e.category}`,children:h[e.category]})]},`${e.entryId}-${t}`))})]}):Z.disabledMatches.length>0?a.jsxs(`div`,{className:`of-dict-tester-status is-paused`,children:[`Matched disabled rule “`,Z.disabledMatches[0].outputText,`” — enable it below to apply during dictation.`]}):a.jsx(`div`,{className:`of-dict-tester-status is-none`,children:`No active dictionary rules matched that sample text.`})})]}),!da&&q.length===0&&!ia&&a.jsxs(`section`,{className:`of-dict-banner`,"aria-label":`Dictionary quick start`,children:[a.jsx(`button`,{type:`button`,className:`of-dict-banner-dismiss`,"aria-label":`Dismiss quick start`,onClick:()=>aa(!0),children:a.jsx(T,{})}),a.jsxs(`h2`,{className:`of-dict-banner-title`,children:[`Open Flow spells the way `,a.jsx(`em`,{children:`you`}),` do.`]}),a.jsx(`p`,{className:`of-dict-banner-desc`,children:`Add personal terms, company jargon, or correction rules so every dictation and transcript uses the right spelling automatically.`}),a.jsxs(`div`,{className:`of-dict-banner-chips`,children:[a.jsxs(`button`,{type:`button`,className:`of-dict-btn of-dict-btn-primary`,onClick:()=>Y(),children:[a.jsx(lt,{}),a.jsx(`span`,{children:`Add new word`})]}),te.map(e=>a.jsx(`button`,{type:`button`,className:`of-dict-example-chip`,onClick:()=>Y(e),children:e.replacement?a.jsxs(a.Fragment,{children:[a.jsx(`s`,{className:`of-dict-example-old`,children:e.replacement}),a.jsx(`span`,{"aria-hidden":`true`,children:`→`}),a.jsx(`span`,{children:e.phrase})]}):a.jsxs(`span`,{children:[`+ `,e.phrase]})},e.phrase))]})]}),a.jsxs(`section`,{className:`of-dict-card`,children:[a.jsxs(`form`,{className:`of-dict-quick-add`,onSubmit:e=>void cs(e),children:[a.jsxs(`div`,{className:`of-dict-quick-inputs`,children:[P.showReplacement&&a.jsxs(a.Fragment,{children:[a.jsx(`input`,{type:`text`,className:`of-dict-input of-dict-quick-input`,placeholder:`Spoken / wrong form…`,"aria-label":`Quick add spoken or misspelled form`,maxLength:u,value:P.replacement,onChange:e=>F(t=>({...t,replacement:e.target.value}))}),a.jsx(`span`,{className:`of-dict-arrow`,"aria-hidden":`true`,children:`→`})]}),a.jsx(`input`,{type:`text`,className:`of-dict-input of-dict-quick-input`,placeholder:P.showReplacement?`Correct spelling…`:`Quick add word or phrase (press Enter)…`,"aria-label":`Quick add word or phrase`,maxLength:u,value:P.phrase,onChange:e=>F(t=>({...t,phrase:e.target.value}))})]}),a.jsxs(`div`,{className:`of-dict-quick-actions`,children:[a.jsx(`button`,{type:`button`,className:`of-dict-btn of-dict-btn-sm ${P.showReplacement?`is-active`:``}`,"aria-pressed":P.showReplacement,onClick:()=>F(e=>({...e,showReplacement:!e.showReplacement})),children:P.showReplacement?`Correction rule`:`+ Replace from`}),a.jsx(`select`,{"aria-label":`Quick add category`,className:`of-dict-select of-dict-select-sm`,value:P.category,onChange:e=>F(t=>({...t,category:e.target.value})),children:m.map(e=>a.jsx(`option`,{value:e.value,children:e.label},e.value))}),a.jsxs(`button`,{type:`submit`,className:`of-dict-btn of-dict-btn-sm of-dict-btn-primary`,disabled:P.isSubmitting||!_(P.phrase),children:[a.jsx(lt,{}),a.jsx(`span`,{children:P.isSubmitting?`Adding…`:`Quick add`})]})]})]}),a.jsxs(`div`,{className:`of-dict-controls-top`,children:[a.jsx(`div`,{className:`of-dict-tabs`,role:`tablist`,"aria-label":`Dictionary view filter`,children:[{id:`all`,label:`All`,count:oo.all},{id:`words`,label:`Words`,count:oo.words},{id:`corrections`,label:`Corrections`,count:oo.corrections}].map(e=>{let t=D===e.id;return a.jsxs(`button`,{type:`button`,role:`tab`,"aria-selected":t,className:`of-dict-tab ${t?`is-active`:``}`,onClick:()=>tr(e.id),children:[a.jsx(`span`,{children:e.label}),a.jsx(`span`,{className:`of-dict-tab-count`,children:e.count})]},e.id)})}),ac.length>0?a.jsxs(`div`,{className:`of-dict-bulk-bar`,role:`toolbar`,"aria-label":`Bulk dictionary actions`,children:[a.jsxs(`span`,{className:`of-dict-bulk-count`,children:[ac.length,` selected`]}),a.jsx(`button`,{type:`button`,className:`of-dict-btn of-dict-btn-sm`,onClick:()=>void ec(!0),children:`Enable`}),a.jsx(`button`,{type:`button`,className:`of-dict-btn of-dict-btn-sm`,onClick:()=>void ec(!1),children:`Disable`}),a.jsxs(`select`,{"aria-label":`Bulk set category`,className:`of-dict-select of-dict-select-sm`,value:dr,onChange:e=>{let t=e.target.value;t&&tc(t)},children:[a.jsx(`option`,{value:``,children:`Set category…`}),m.map(e=>a.jsx(`option`,{value:e.value,children:e.label},e.value))]}),a.jsxs(`button`,{type:`button`,className:`of-dict-btn of-dict-btn-sm of-dict-btn-danger`,onClick:()=>V({kind:`bulk`,entries:ac}),children:[a.jsx(tn,{}),a.jsxs(`span`,{children:[`Delete (`,ac.length,`)`]})]}),a.jsx(`button`,{type:`button`,className:`of-dict-btn of-dict-btn-sm`,onClick:()=>N(new Set),children:`Clear`})]}):a.jsxs(`div`,{className:`of-dict-tools`,children:[a.jsxs(`div`,{className:`of-dict-search-wrap`,children:[a.jsx(`span`,{className:`of-dict-search-icon`,children:a.jsx(ct,{})}),a.jsx(`input`,{ref:oa,type:`search`,className:`of-dict-search-input`,placeholder:`Search words, variants, tags… (/)`,"aria-label":`Search dictionary`,value:j,onChange:e=>ar(e.target.value)}),j&&a.jsx(`button`,{type:`button`,className:`of-dict-search-clear`,"aria-label":`Clear search`,onClick:()=>ar(``),children:a.jsx(T,{})})]}),a.jsxs(`select`,{"aria-label":`Filter by status`,className:`of-dict-select`,value:k,onChange:e=>rr(e.target.value),children:[a.jsx(`option`,{value:`all`,children:`All status`}),a.jsxs(`option`,{value:`enabled`,children:[`Enabled (`,oo.enabled,`)`]}),a.jsxs(`option`,{value:`disabled`,children:[`Disabled (`,oo.disabled,`)`]}),a.jsx(`option`,{value:`starred`,children:`Starred`})]}),a.jsxs(`select`,{"aria-label":`Sort dictionary entries`,className:`of-dict-select`,value:or,onChange:e=>sr(e.target.value),children:[a.jsx(`option`,{value:`newest`,children:`Newest first`}),a.jsx(`option`,{value:`oldest`,children:`Oldest first`}),a.jsx(`option`,{value:`alphabetical`,children:`Alphabetical (A–Z)`}),a.jsx(`option`,{value:`most-used`,children:`Most used`}),a.jsx(`option`,{value:`starred`,children:`Starred first`})]})]})]}),a.jsxs(`div`,{className:`of-dict-category-bar`,children:[a.jsxs(`div`,{className:`of-dict-category-pills`,role:`group`,"aria-label":`Filter by category`,children:[a.jsxs(`button`,{type:`button`,className:`of-dict-pill-btn ${O===`all`?`is-active`:``}`,onClick:()=>nr(`all`),children:[a.jsx(`span`,{children:`All categories`}),a.jsx(`span`,{className:`of-dict-pill-count`,children:uo.all})]}),m.map(e=>a.jsxs(`button`,{type:`button`,className:`of-dict-pill-btn ${O===e.value?`is-active`:``}`,onClick:()=>nr(e.value),children:[a.jsx(`span`,{className:`of-dict-cat-dot is-${e.value}`,"aria-hidden":`true`}),a.jsx(`span`,{children:e.label}),a.jsx(`span`,{className:`of-dict-pill-count`,children:uo[e.value]})]},e.value))]}),a.jsxs(`div`,{className:`of-dict-category-right`,children:[oc&&a.jsxs(a.Fragment,{children:[a.jsxs(`span`,{className:`of-dict-match-summary`,children:[`Showing `,X.length,` of `,q.length]}),a.jsx(`button`,{type:`button`,className:`of-dict-clear-filters-btn`,onClick:sc,children:`Clear filters`})]}),X.length>0&&a.jsxs(`label`,{className:`of-dict-select-all`,children:[a.jsx(`input`,{type:`checkbox`,checked:ns,onChange:rs}),a.jsxs(`span`,{children:[`Select all (`,X.length,`)`]})]})]})]}),co.length>0&&a.jsxs(`div`,{className:`of-dict-tags-strip`,role:`group`,"aria-label":`Filter by custom tag`,children:[a.jsxs(`span`,{className:`of-dict-tags-strip-label`,children:[a.jsx(an,{}),a.jsx(`span`,{children:`Tags:`})]}),A&&a.jsxs(`button`,{type:`button`,className:`of-dict-pill-btn is-active`,onClick:()=>ir(null),children:[a.jsxs(`span`,{children:[`#`,A]}),a.jsx(T,{})]}),co.map(({tag:e,count:t})=>A===e?null:a.jsxs(`button`,{type:`button`,className:`of-dict-pill-btn`,onClick:()=>ir(e),children:[a.jsxs(`span`,{children:[`#`,e]}),a.jsx(`span`,{className:`of-dict-pill-count`,children:t})]},e))]}),da?a.jsx(`div`,{className:`of-dict-loading`,"aria-busy":`true`,children:Array.from({length:5}).map((e,t)=>a.jsx(`div`,{className:`of-dict-skeleton-row`},t))}):X.length===0?a.jsxs(`div`,{className:`of-dict-empty`,children:[a.jsx(`p`,{className:`of-dict-empty-title`,children:oc?`No matching dictionary entries`:`No custom words yet`}),a.jsx(`p`,{className:`of-dict-empty-desc`,children:oc?`Try adjusting your search query, tab, status, or category filter.`:`Add names, industry jargon, acronyms, or misspelling rules using Quick add or Add word.`}),oc&&a.jsxs(`div`,{className:`of-dict-empty-actions`,children:[a.jsx(`button`,{type:`button`,className:`of-dict-btn`,onClick:sc,children:`Reset filters`}),j.trim()&&a.jsxs(`button`,{type:`button`,className:`of-dict-btn of-dict-btn-primary`,onClick:()=>Y({phrase:j.trim()}),children:[a.jsx(lt,{}),a.jsxs(`span`,{children:[`Add “`,j.trim(),`”`]})]})]})]}):a.jsx(`ul`,{className:`of-dict-list`,"aria-label":`Dictionary entries`,children:X.map((e,t)=>{let n=M.has(e.id),r=E.has(e.id),i=C[e.id]??[],o=ur===e.id;return a.jsxs(`li`,{className:`of-dict-row ${n?`is-selected`:``} ${e.enabled?``:`is-disabled`}`,children:[a.jsxs(`div`,{className:`of-dict-row-left`,children:[a.jsx(`input`,{type:`checkbox`,className:`of-dict-checkbox`,"aria-label":`Select ${e.phrase}`,checked:n,onMouseDown:e=>{lr.current=e.shiftKey},onChange:()=>{let n=lr.current;lr.current=!1,ts(e.id,t,n)}}),a.jsxs(`div`,{className:`of-dict-row-body`,children:[a.jsxs(`div`,{className:`of-dict-row-phrase-line`,children:[e.replacement?a.jsxs(`span`,{className:`of-dict-rule-text`,children:[a.jsx(`span`,{className:`of-dict-misspelling`,children:a.jsx(w,{text:e.replacement,query:j})}),a.jsx(`span`,{className:`of-dict-arrow`,"aria-hidden":`true`,children:`→`}),a.jsx(`span`,{className:`of-dict-phrase`,children:a.jsx(w,{text:e.phrase,query:j})})]}):a.jsx(`span`,{className:`of-dict-phrase`,children:a.jsx(w,{text:e.phrase,query:j})}),a.jsxs(`span`,{className:`of-dict-cat-wrap`,"data-inline-category-popover":!0,children:[a.jsxs(`button`,{type:`button`,className:`of-dict-badge of-dict-badge-btn of-dict-cat-${e.category}`,"aria-label":`Change category for ${e.phrase} (${h[e.category]})`,"aria-expanded":o,title:`Click to change category tag`,onClick:()=>I(t=>t===e.id?null:e.id),children:[a.jsx(`span`,{className:`of-dict-cat-dot is-${e.category}`,"aria-hidden":`true`}),a.jsx(`span`,{children:a.jsx(w,{text:h[e.category],query:j})})]}),o&&a.jsx(`div`,{className:`of-dict-cat-popover`,role:`menu`,"aria-label":`Category options for ${e.phrase}`,children:m.map(t=>a.jsxs(`button`,{type:`button`,role:`menuitemradio`,"aria-checked":e.category===t.value,className:`of-dict-cat-popover-item ${e.category===t.value?`is-active`:``}`,onClick:()=>void ss(e,t.value),children:[a.jsx(`span`,{className:`of-dict-cat-dot is-${t.value}`,"aria-hidden":`true`}),a.jsx(`span`,{children:t.label})]},t.value))})]}),e.caseSensitive&&a.jsx(`span`,{className:`of-dict-badge`,children:`Case-sensitive`}),!e.enabled&&a.jsx(`span`,{className:`of-dict-badge is-muted`,children:`Disabled`}),e.usageCount>0&&a.jsxs(`span`,{className:`of-dict-badge is-muted`,children:[e.usageCount,` `,e.usageCount===1?`use`:`uses`]})]}),(e.aliases.length>0||i.length>0)&&a.jsxs(`div`,{className:`of-dict-aliases`,children:[e.aliases.length>0&&a.jsxs(a.Fragment,{children:[a.jsx(`span`,{className:`of-dict-aliases-label`,children:`Variants:`}),e.aliases.map(e=>a.jsx(`span`,{className:`of-dict-alias-chip`,children:a.jsx(w,{text:e,query:j})},e))]}),i.map(e=>a.jsxs(`button`,{type:`button`,className:`of-dict-tag-chip ${A===e?`is-active`:``}`,title:`Filter by #${e}`,onClick:()=>ir(t=>t===e?null:e),children:[`#`,a.jsx(w,{text:e,query:j})]},e))]})]})]}),a.jsxs(`div`,{className:`of-dict-row-actions`,children:[a.jsx(`button`,{type:`button`,className:`of-dict-icon-btn ${r?`is-starred`:``}`,"aria-label":r?`Unstar ${e.phrase}`:`Star ${e.phrase}`,title:r?`Unstar`:`Star`,onClick:()=>es(e.id),children:a.jsx(nn,{filled:r})}),a.jsx(`button`,{type:`button`,role:`switch`,"aria-checked":e.enabled,"aria-label":`${e.enabled?`Disable`:`Enable`} ${e.phrase}`,title:e.enabled?`Enabled`:`Disabled`,className:`of-dict-switch ${e.enabled?`is-on`:``}`,onClick:()=>void os(e),children:a.jsx(`span`,{className:`of-dict-switch-thumb`})}),a.jsx(`button`,{type:`button`,className:`of-dict-icon-btn`,"aria-label":`Edit ${e.phrase}`,title:`Edit`,onClick:()=>io(e),children:a.jsx(en,{})}),a.jsx(`button`,{type:`button`,className:`of-dict-icon-btn is-danger`,"aria-label":`Delete ${e.phrase}`,title:`Delete`,onClick:()=>V({kind:`single`,entry:e}),children:a.jsx(tn,{})})]})]},e.id)})})]}),L&&a.jsx(`div`,{className:`of-dict-modal-backdrop`,role:`presentation`,onMouseDown:e=>{e.target===e.currentTarget&&!z&&R(null)},children:a.jsxs(`div`,{className:`of-dict-modal`,role:`dialog`,"aria-modal":`true`,"aria-labelledby":`${g}-modal-title`,children:[a.jsxs(`div`,{className:`of-dict-modal-header`,children:[a.jsx(`h2`,{id:`${g}-modal-title`,className:`of-dict-modal-title`,children:L.mode===`add`?`Add to dictionary`:L.isCorrection?`Edit correction rule`:`Edit word`}),a.jsx(`button`,{type:`button`,className:`of-dict-icon-btn`,"aria-label":`Close modal`,onClick:()=>!z&&R(null),children:a.jsx(T,{})})]}),a.jsxs(`form`,{className:`of-dict-modal-form`,onSubmit:e=>void us(e),children:[a.jsxs(`div`,{className:`of-dict-toggle-row`,children:[a.jsxs(`div`,{children:[a.jsx(`div`,{className:`of-dict-toggle-title`,children:`Correct a misspelling`}),a.jsx(`div`,{className:`of-dict-toggle-desc`,children:`Automatically replace a commonly misheard word with the right spelling.`})]}),a.jsx(`button`,{type:`button`,role:`switch`,"aria-checked":L.isCorrection,"aria-label":`Correct a misspelling`,className:`of-dict-switch ${L.isCorrection?`is-on`:``}`,onClick:()=>R(e=>e&&{...e,isCorrection:!e.isCorrection}),children:a.jsx(`span`,{className:`of-dict-switch-thumb`})})]}),a.jsxs(`div`,{className:`of-dict-field-pair ${L.isCorrection?`is-split`:``}`,children:[L.isCorrection&&a.jsxs(`div`,{className:`of-dict-field`,children:[a.jsx(`label`,{htmlFor:`${g}-misspelling`,className:`of-dict-label`,children:`Misspelling / spoken form`}),a.jsx(`input`,{id:`${g}-misspelling`,type:`text`,className:`of-dict-input`,placeholder:`e.g. whisper flow`,maxLength:u,value:L.replacement,onChange:e=>R(t=>t&&{...t,replacement:e.target.value})})]}),L.isCorrection&&a.jsx(`span`,{className:`of-dict-pair-arrow`,"aria-hidden":`true`,children:`→`}),a.jsxs(`div`,{className:`of-dict-field`,children:[a.jsx(`label`,{htmlFor:`${g}-phrase`,className:`of-dict-label`,children:L.isCorrection?`Correct spelling`:`Word or phrase`}),a.jsx(`input`,{ref:sa,id:`${g}-phrase`,type:`text`,className:`of-dict-input`,placeholder:L.isCorrection?`e.g. Open Flow`:`Add a new word or name`,maxLength:u,value:L.phrase,onChange:e=>R(t=>t&&{...t,phrase:e.target.value}),"data-testid":`add-word-input`})]})]}),a.jsxs(`div`,{className:`of-dict-field`,children:[a.jsx(`span`,{id:`${g}-category`,className:`of-dict-label`,children:`Category tag`}),a.jsx(`div`,{className:`of-dict-modal-cats`,role:`radiogroup`,"aria-labelledby":`${g}-category`,children:m.map(e=>{let t=L.category===e.value;return a.jsxs(`button`,{type:`button`,role:`radio`,"aria-checked":t,className:`of-dict-modal-cat-pill of-dict-cat-${e.value} ${t?`is-selected`:``}`,onClick:()=>R(t=>t&&{...t,category:e.value}),children:[a.jsx(`span`,{className:`of-dict-cat-dot is-${e.value}`,"aria-hidden":`true`}),a.jsx(`span`,{children:e.label})]},e.value)})})]}),a.jsxs(`div`,{className:`of-dict-field-pair`,children:[a.jsxs(`div`,{className:`of-dict-field`,children:[a.jsx(`label`,{htmlFor:`${g}-aliases`,className:`of-dict-label`,children:`Phonetic variants / aliases (optional)`}),a.jsx(`input`,{id:`${g}-aliases`,type:`text`,className:`of-dict-input`,placeholder:`Comma-separated (e.g. kube, k8s)`,value:L.aliasesText,onChange:e=>R(t=>t&&{...t,aliasesText:e.target.value})})]}),a.jsxs(`div`,{className:`of-dict-field`,children:[a.jsx(`label`,{htmlFor:`${g}-tags`,className:`of-dict-label`,children:`Custom tags (optional)`}),a.jsxs(`div`,{className:`of-dict-tag-editor`,children:[L.tags.map(e=>a.jsxs(`span`,{className:`of-dict-tag-chip is-removable`,children:[a.jsxs(`span`,{children:[`#`,e]}),a.jsx(`button`,{type:`button`,className:`of-dict-tag-remove`,"aria-label":`Remove tag ${e}`,onClick:()=>R(t=>t&&{...t,tags:t.tags.filter(t=>t!==e)}),children:a.jsx(T,{})})]},e)),a.jsx(`input`,{id:`${g}-tags`,type:`text`,className:`of-dict-tag-input`,placeholder:`Add tag & press Enter…`,value:L.tagDraft,onChange:e=>R(t=>t&&{...t,tagDraft:e.target.value}),onKeyDown:e=>{e.key===`Enter`||e.key===`,`?(e.preventDefault(),ls()):e.key===`Backspace`&&!L.tagDraft&&L.tags.length>0&&R(e=>e&&{...e,tags:e.tags.slice(0,-1)})},onBlur:ls})]})]})]}),a.jsxs(`div`,{className:`of-dict-check-row`,children:[a.jsxs(`label`,{className:`of-dict-check-label`,children:[a.jsx(`input`,{type:`checkbox`,checked:L.caseSensitive,onChange:e=>R(t=>t&&{...t,caseSensitive:e.target.checked})}),a.jsx(`span`,{children:`Case-sensitive matching`})]}),a.jsxs(`label`,{className:`of-dict-check-label`,children:[a.jsx(`input`,{type:`checkbox`,checked:L.enabled,onChange:e=>R(t=>t&&{...t,enabled:e.target.checked})}),a.jsx(`span`,{children:`Enabled`})]}),L.mode===`add`&&a.jsxs(`label`,{className:`of-dict-check-label`,children:[a.jsx(`input`,{type:`checkbox`,checked:L.addAnother,onChange:e=>R(t=>t&&{...t,addAnother:e.target.checked})}),a.jsx(`span`,{children:`Add another`})]})]}),a.jsxs(`div`,{className:`of-dict-modal-actions`,children:[a.jsx(`button`,{type:`button`,className:`of-dict-btn`,disabled:z,onClick:()=>R(null),children:`Cancel`}),a.jsx(`button`,{type:`submit`,className:`of-dict-btn of-dict-btn-primary`,disabled:z||!cc,"data-testid":`add-word-submit-button`,children:z?`Saving…`:L.mode===`add`?`Add word`:`Save changes`})]})]})]})}),B&&a.jsx(`div`,{className:`of-dict-modal-backdrop`,role:`presentation`,onMouseDown:e=>{e.target===e.currentTarget&&!z&&V(null)},children:a.jsxs(`div`,{className:`of-dict-modal of-dict-modal-sm`,role:`dialog`,"aria-modal":`true`,"aria-labelledby":`${g}-delete-title`,children:[a.jsx(`h2`,{id:`${g}-delete-title`,className:`of-dict-modal-title`,children:B.kind===`single`?`Delete from dictionary?`:`Delete ${B.entries.length} ${B.entries.length===1?`word`:`words`}?`}),a.jsx(`p`,{className:`of-dict-delete-subtitle`,children:B.kind===`single`?`“${B.entry.replacement?`${B.entry.replacement} → ${B.entry.phrase}`:B.entry.phrase}” will be removed permanently.`:`The selected dictionary entries will be removed permanently.`}),a.jsxs(`div`,{className:`of-dict-modal-actions`,children:[a.jsx(`button`,{type:`button`,className:`of-dict-btn`,disabled:z,onClick:()=>V(null),children:`Cancel`}),a.jsx(`button`,{type:`button`,className:`of-dict-btn of-dict-btn-danger-solid`,disabled:z,onClick:()=>void ds(),children:z?`Deleting…`:`Delete`})]})]})}),oi&&a.jsx(`div`,{className:`of-dict-modal-backdrop`,role:`presentation`,onMouseDown:e=>{e.target===e.currentTarget&&!W&&si(!1)},children:a.jsxs(`div`,{className:`of-dict-modal`,role:`dialog`,"aria-modal":`true`,"aria-labelledby":`${g}-import-title`,children:[a.jsxs(`div`,{className:`of-dict-modal-header`,children:[a.jsx(`h2`,{id:`${g}-import-title`,className:`of-dict-modal-title`,children:`Import dictionary from CSV`}),a.jsx(`button`,{type:`button`,className:`of-dict-icon-btn`,"aria-label":`Close import modal`,onClick:()=>!W&&si(!1),children:a.jsx(T,{})})]}),ea===null?U?a.jsxs(`div`,{className:`of-dict-import-preview`,children:[a.jsxs(`p`,{className:`of-dict-import-summary`,children:[`Ready to import `,a.jsx(`strong`,{children:U.validItems.length}),` `,U.validItems.length===1?`entry`:`entries`,U.duplicateCount>0?` (${U.duplicateCount} duplicate${U.duplicateCount===1?``:`s`} skipped)`:``,`.`]}),U.validItems.length>0&&a.jsxs(`ul`,{className:`of-dict-import-list`,children:[U.validItems.slice(0,50).map(e=>{let t=e.input.category??`general`;return a.jsxs(`li`,{className:`of-dict-import-item`,children:[e.input.replacement?a.jsxs(`span`,{children:[a.jsx(`s`,{children:e.input.replacement}),` → `,a.jsx(`strong`,{children:e.input.phrase})]}):a.jsx(`strong`,{children:e.input.phrase}),a.jsx(`span`,{className:`of-dict-badge of-dict-cat-${t}`,children:h[t]})]},e.input.phrase)}),U.validItems.length>50&&a.jsxs(`li`,{className:`of-dict-import-more`,children:[`…and `,U.validItems.length-50,` more`]})]}),ui&&a.jsx(`p`,{className:`of-dict-import-error`,children:ui}),a.jsxs(`div`,{className:`of-dict-modal-actions`,children:[a.jsx(`button`,{type:`button`,className:`of-dict-btn`,disabled:W,onClick:()=>di(null),children:`Choose another file`}),a.jsx(`button`,{type:`button`,className:`of-dict-btn of-dict-btn-primary`,disabled:W||U.validItems.length===0,onClick:()=>void ic(),children:W?`Importing…`:U.validItems.length===0?`Nothing to import`:`Import ${U.validItems.length}`})]})]}):a.jsxs(`div`,{children:[a.jsxs(`div`,{role:`button`,tabIndex:0,className:`of-dict-dropzone ${ci?`is-dragging`:``}`,onClick:()=>ca.current?.click(),onKeyDown:e=>{(e.key===`Enter`||e.key===` `)&&(e.preventDefault(),ca.current?.click())},onDragOver:e=>{e.preventDefault(),li(!0)},onDragLeave:e=>{e.preventDefault(),li(!1)},onDrop:e=>{e.preventDefault(),li(!1);let t=e.dataTransfer.files?.[0];t&&rc(t)},children:[a.jsx(ut,{}),a.jsxs(`p`,{className:`of-dict-dropzone-title`,children:[`Drop a `,a.jsx(`strong`,{children:`.csv`}),` file here or click to browse`]}),a.jsxs(`p`,{className:`of-dict-dropzone-hint`,children:[`Columns: `,a.jsx(`code`,{children:`phrase,replacement,category,caseSensitive`}),` (max 3 MB)`]})]}),a.jsx(`input`,{ref:ca,type:`file`,accept:`.csv,text/csv`,style:{display:`none`},onChange:e=>{let t=e.target.files?.[0];t&&rc(t),e.target.value=``}}),ui&&a.jsx(`p`,{className:`of-dict-import-error`,children:ui})]}):a.jsxs(`div`,{className:`of-dict-import-done`,children:[a.jsxs(`p`,{className:`of-dict-import-done-title`,children:[`Imported `,ea,` `,ea===1?`word`:`words`,`!`]}),a.jsx(`div`,{className:`of-dict-modal-actions`,children:a.jsx(`button`,{type:`button`,className:`of-dict-btn of-dict-btn-primary`,onClick:()=>si(!1),children:`Done`})})]})]})})]})}var sn=`
.of-dict-root {
  --d-bg-surface: var(--hub-bg-surface, #ffffff);
  --d-bg-subtle: var(--hub-bg-surface-subtle, #f7f7fa);
  --d-bg-hover: var(--hub-bg-surface-hover, rgba(0, 0, 0, 0.045));
  --d-bg-pill: var(--hub-bg-pill, rgba(0, 0, 0, 0.055));
  --d-text: var(--hub-text-primary, #141418);
  --d-text-secondary: var(--hub-text-secondary, #5c5c66);
  --d-text-tertiary: var(--hub-text-tertiary, #8a8a94);
  --d-border: var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  --d-border-strong: var(--hub-border-strong, rgba(0, 0, 0, 0.14));
  --d-accent: var(--hub-accent, #007aff);
  --d-accent-hover: var(--hub-accent-hover, #0066dc);
  --d-accent-soft: var(--hub-accent-soft, rgba(0, 122, 255, 0.12));
  --d-accent-fg: var(--hub-accent-fg, #ffffff);
  --d-danger: var(--hub-danger, #ff3b30);
  --d-danger-soft: var(--hub-danger-soft, rgba(255, 59, 48, 0.12));
  --d-success: var(--hub-status-ready, #28cd41);
  --d-focus: var(--hub-focus-ring, 0 0 0 3px rgba(0, 122, 255, 0.3));
  --d-shadow-sm: var(--hub-shadow-sm, 0 1px 3px rgba(0, 0, 0, 0.06));
  --d-shadow-md: var(--hub-shadow-md, 0 12px 32px rgba(0, 0, 0, 0.16));

  color: var(--d-text);
  font-family: var(--hub-font-sans, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif);
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  box-sizing: border-box;
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) .of-dict-root {
    --d-bg-surface: var(--hub-bg-surface, #1b1b1f);
    --d-bg-subtle: var(--hub-bg-surface-subtle, #222227);
    --d-bg-hover: var(--hub-bg-surface-hover, rgba(255, 255, 255, 0.06));
    --d-bg-pill: var(--hub-bg-pill, rgba(255, 255, 255, 0.08));
    --d-text: var(--hub-text-primary, #f5f5f7);
    --d-text-secondary: var(--hub-text-secondary, #a1a1aa);
    --d-text-tertiary: var(--hub-text-tertiary, #71717a);
    --d-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.085));
    --d-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
    --d-accent: var(--hub-accent, #0a84ff);
    --d-accent-hover: var(--hub-accent-hover, #3399ff);
    --d-accent-soft: var(--hub-accent-soft, rgba(10, 132, 255, 0.18));
    --d-danger: var(--hub-danger, #ff453a);
    --d-danger-soft: var(--hub-danger-soft, rgba(255, 69, 58, 0.16));
  }
}

[data-theme="dark"] .of-dict-root {
  --d-bg-surface: var(--hub-bg-surface, #1b1b1f);
  --d-bg-subtle: var(--hub-bg-surface-subtle, #222227);
  --d-bg-hover: var(--hub-bg-surface-hover, rgba(255, 255, 255, 0.06));
  --d-bg-pill: var(--hub-bg-pill, rgba(255, 255, 255, 0.08));
  --d-text: var(--hub-text-primary, #f5f5f7);
  --d-text-secondary: var(--hub-text-secondary, #a1a1aa);
  --d-text-tertiary: var(--hub-text-tertiary, #71717a);
  --d-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.085));
  --d-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
  --d-accent: var(--hub-accent, #0a84ff);
  --d-accent-hover: var(--hub-accent-hover, #3399ff);
  --d-accent-soft: var(--hub-accent-soft, rgba(10, 132, 255, 0.18));
  --d-danger: var(--hub-danger, #ff453a);
  --d-danger-soft: var(--hub-danger-soft, rgba(255, 69, 58, 0.16));
}

.of-dict-root *,
.of-dict-root *::before,
.of-dict-root *::after {
  box-sizing: border-box;
}

.of-dict-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.of-dict-title {
  margin: 0;
  font-size: 22px;
  font-weight: 680;
  letter-spacing: -0.02em;
  color: var(--d-text);
}

.of-dict-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--d-text-secondary);
}

.of-dict-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-dict-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  padding: 0 13px;
  border-radius: 8px;
  border: 1px solid var(--d-border-strong);
  background: var(--d-bg-surface);
  color: var(--d-text);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 550;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 140ms ease, border-color 140ms ease, opacity 140ms ease;
}

.of-dict-btn:hover:not(:disabled) {
  background: var(--d-bg-hover);
}

.of-dict-btn.is-active {
  background: var(--d-accent-soft);
  border-color: rgba(0, 122, 255, 0.35);
  color: var(--d-accent);
}

.of-dict-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.of-dict-btn:focus-visible {
  outline: none;
  box-shadow: var(--d-focus);
}

.of-dict-btn-sm {
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
}

.of-dict-btn-primary {
  background: var(--d-accent);
  border-color: var(--d-accent);
  color: var(--d-accent-fg);
}

.of-dict-btn-primary:hover:not(:disabled) {
  background: var(--d-accent-hover);
  border-color: var(--d-accent-hover);
}

.of-dict-btn-danger {
  color: var(--d-danger);
  border-color: rgba(255, 59, 48, 0.32);
  background: var(--d-danger-soft);
}

.of-dict-btn-danger:hover:not(:disabled) {
  background: rgba(255, 59, 48, 0.18);
}

.of-dict-btn-danger-solid {
  background: var(--d-danger);
  border-color: var(--d-danger);
  color: #ffffff;
}

.of-dict-btn-danger-solid:hover:not(:disabled) {
  opacity: 0.92;
}

.of-dict-toast {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 500;
  border: 1px solid var(--d-border);
  background: var(--d-bg-subtle);
}

.of-dict-toast.is-success {
  border-color: rgba(40, 205, 65, 0.35);
  background: rgba(40, 205, 65, 0.1);
}

.of-dict-toast.is-error {
  border-color: rgba(255, 59, 48, 0.38);
  background: var(--d-danger-soft);
  color: var(--d-danger);
}

.of-dict-toast.is-info {
  border-color: rgba(0, 122, 255, 0.32);
  background: var(--d-accent-soft);
}

.of-dict-toast-close {
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  padding: 2px;
  display: inline-flex;
  opacity: 0.75;
}

.of-dict-toast-close:hover {
  opacity: 1;
}

/* Tester */
.of-dict-tester {
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid var(--d-border);
  background: var(--d-bg-subtle);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.of-dict-tester-top {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.of-dict-tester-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--d-text-secondary);
}

.of-dict-tester-result {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.of-dict-tester-status {
  font-size: 12.5px;
  font-weight: 550;
}

.of-dict-tester-status.is-matched {
  color: var(--d-success);
}

.of-dict-tester-status.is-paused {
  color: #e8a800;
}

.of-dict-tester-status.is-none {
  color: var(--d-text-secondary);
}

.of-dict-tester-output {
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--d-border);
  background: var(--d-bg-surface);
  font-size: 13px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
}

.of-dict-tester-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.of-dict-tester-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px;
  border-radius: 999px;
  border: 1px solid var(--d-border);
  background: var(--d-bg-surface);
  font-size: 11.5px;
}

/* Starter Banner */
.of-dict-banner {
  position: relative;
  padding: 20px 22px;
  border-radius: 14px;
  border: 1px solid var(--d-border);
  background: linear-gradient(135deg, var(--d-bg-surface) 0%, var(--d-bg-subtle) 100%);
  box-shadow: var(--d-shadow-sm);
}

.of-dict-banner-dismiss {
  position: absolute;
  top: 12px;
  right: 12px;
  border: none;
  background: transparent;
  color: var(--d-text-tertiary);
  cursor: pointer;
  padding: 4px;
  border-radius: 6px;
  display: inline-flex;
}

.of-dict-banner-dismiss:hover {
  background: var(--d-bg-hover);
  color: var(--d-text);
}

.of-dict-banner-title {
  margin: 0 0 6px;
  font-size: 16.5px;
  font-weight: 650;
}

.of-dict-banner-desc {
  margin: 0 0 14px;
  font-size: 13px;
  color: var(--d-text-secondary);
  max-width: 600px;
}

.of-dict-banner-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.of-dict-example-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid var(--d-border-strong);
  background: var(--d-bg-surface);
  color: var(--d-text);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.of-dict-example-chip:hover {
  background: var(--d-bg-hover);
  border-color: var(--d-accent);
}

.of-dict-example-old {
  color: var(--d-text-tertiary);
}

/* Main Card */
.of-dict-card {
  border-radius: 12px;
  border: 1px solid var(--d-border);
  background: var(--d-bg-surface);
  box-shadow: var(--d-shadow-sm);
  overflow: visible;
}

.of-dict-quick-add {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--d-border);
  background: var(--d-bg-subtle);
  border-top-left-radius: 12px;
  border-top-right-radius: 12px;
  flex-wrap: wrap;
}

.of-dict-quick-inputs {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 220px;
}

.of-dict-quick-input {
  height: 30px !important;
  font-size: 12.5px !important;
}

.of-dict-quick-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-dict-controls-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--d-border);
  flex-wrap: wrap;
}

.of-dict-tabs {
  display: inline-flex;
  align-items: center;
  padding: 3px;
  border-radius: 9px;
  background: var(--d-bg-pill);
  border: 1px solid var(--d-border);
}

.of-dict-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--d-text-secondary);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 550;
  cursor: pointer;
}

.of-dict-tab.is-active {
  background: var(--d-bg-surface);
  color: var(--d-text);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

.of-dict-tab-count {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--d-text-tertiary);
}

.of-dict-tools {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  justify-content: flex-end;
  min-width: 240px;
  flex-wrap: wrap;
}

.of-dict-search-wrap {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1;
  max-width: 280px;
  min-width: 170px;
}

.of-dict-search-icon {
  position: absolute;
  left: 10px;
  color: var(--d-text-tertiary);
  pointer-events: none;
  display: inline-flex;
}

.of-dict-search-input {
  width: 100%;
  height: 32px;
  padding: 0 28px 0 31px;
  border-radius: 8px;
  border: 1px solid var(--d-border-strong);
  background: var(--d-bg-surface);
  color: var(--d-text);
  font-family: inherit;
  font-size: 12.5px;
}

.of-dict-search-input:focus {
  outline: none;
  border-color: var(--d-accent);
  box-shadow: var(--d-focus);
}

.of-dict-search-clear {
  position: absolute;
  right: 6px;
  border: none;
  background: transparent;
  color: var(--d-text-tertiary);
  cursor: pointer;
  padding: 3px;
  display: inline-flex;
  border-radius: 4px;
}

.of-dict-search-clear:hover {
  color: var(--d-text);
}

.of-dict-select {
  height: 32px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--d-border-strong);
  background: var(--d-bg-surface);
  color: var(--d-text);
  font-family: inherit;
  font-size: 12.5px;
  cursor: pointer;
}

.of-dict-select-sm {
  height: 28px;
  padding: 0 8px;
  font-size: 12px;
}

.of-dict-bulk-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-dict-bulk-count {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--d-text-secondary);
  margin-right: 4px;
}

.of-dict-category-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 16px;
  border-bottom: 1px solid var(--d-border);
  background: var(--d-bg-subtle);
  flex-wrap: wrap;
}

.of-dict-category-pills {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.of-dict-category-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.of-dict-match-summary {
  font-size: 11.5px;
  color: var(--d-text-tertiary);
  font-variant-numeric: tabular-nums;
}

.of-dict-clear-filters-btn {
  border: none;
  background: transparent;
  padding: 0;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 550;
  color: var(--d-accent);
  cursor: pointer;
}

.of-dict-clear-filters-btn:hover {
  text-decoration: underline;
}

.of-dict-pill-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 25px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--d-text-secondary);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 550;
  cursor: pointer;
}

.of-dict-pill-btn:hover {
  background: var(--d-bg-hover);
  color: var(--d-text);
}

.of-dict-pill-btn.is-active {
  background: var(--d-accent-soft);
  border-color: rgba(0, 122, 255, 0.25);
  color: var(--d-accent);
}

.of-dict-pill-count {
  font-size: 10.5px;
  opacity: 0.72;
  font-variant-numeric: tabular-nums;
}

.of-dict-tags-strip {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 16px;
  border-bottom: 1px solid var(--d-border);
  flex-wrap: wrap;
}

.of-dict-tags-strip-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  font-weight: 550;
  color: var(--d-text-tertiary);
}

.of-dict-select-all {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--d-text-secondary);
  cursor: pointer;
}

.of-dict-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.of-dict-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--d-border);
  transition: background-color 120ms ease;
}

.of-dict-row:last-child {
  border-bottom: none;
  border-bottom-left-radius: 12px;
  border-bottom-right-radius: 12px;
}

.of-dict-row:hover {
  background: var(--d-bg-hover);
}

.of-dict-row.is-selected {
  background: var(--d-accent-soft);
}

.of-dict-row.is-disabled .of-dict-row-body {
  opacity: 0.6;
}

.of-dict-row-left {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-width: 0;
  flex: 1;
}

.of-dict-checkbox {
  margin-top: 3px;
  cursor: pointer;
}

.of-dict-row-body {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  flex: 1;
}

.of-dict-row-phrase-line {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-dict-rule-text {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.of-dict-misspelling {
  font-size: 13.5px;
  color: var(--d-text-secondary);
  text-decoration: line-through;
}

.of-dict-arrow {
  font-size: 12.5px;
  color: var(--d-text-tertiary);
}

.of-dict-phrase {
  font-size: 14px;
  font-weight: 600;
  color: var(--d-text);
  word-break: break-word;
}

.of-dict-highlight {
  background: rgba(255, 204, 0, 0.35);
  color: inherit;
  border-radius: 3px;
  padding: 0 1px;
}

.of-dict-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 20px;
  padding: 0 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 550;
  background: var(--d-bg-pill);
  color: var(--d-text-secondary);
}

.of-dict-badge-btn {
  border: 1px solid transparent;
  cursor: pointer;
  font-family: inherit;
  transition: filter 120ms ease, border-color 120ms ease;
}

.of-dict-badge-btn:hover {
  filter: brightness(0.95);
  border-color: var(--d-border-strong);
}

.of-dict-cat-wrap {
  position: relative;
  display: inline-flex;
}

.of-dict-cat-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.of-dict-cat-dot.is-general { background: #64748b; }
.of-dict-cat-dot.is-name { background: #8b5cf6; }
.of-dict-cat-dot.is-technical { background: #007aff; }
.of-dict-cat-dot.is-acronym { background: #f59e0b; }
.of-dict-cat-dot.is-custom { background: #10b981; }

.of-dict-cat-general {
  background: rgba(100, 116, 139, 0.13);
  color: #475569;
}
.of-dict-cat-name {
  background: rgba(139, 92, 246, 0.13);
  color: #6d28d9;
}
.of-dict-cat-technical {
  background: rgba(0, 122, 255, 0.13);
  color: #0066dc;
}
.of-dict-cat-acronym {
  background: rgba(245, 158, 11, 0.15);
  color: #b45309;
}
.of-dict-cat-custom {
  background: rgba(16, 185, 129, 0.14);
  color: #047857;
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) .of-dict-cat-general { color: #cbd5e1; }
  :root:not([data-theme="light"]) .of-dict-cat-name { color: #c4b5fd; }
  :root:not([data-theme="light"]) .of-dict-cat-technical { color: #60a5fa; }
  :root:not([data-theme="light"]) .of-dict-cat-acronym { color: #fcd34d; }
  :root:not([data-theme="light"]) .of-dict-cat-custom { color: #6ee7b7; }
}

[data-theme="dark"] .of-dict-cat-general { color: #cbd5e1; }
[data-theme="dark"] .of-dict-cat-name { color: #c4b5fd; }
[data-theme="dark"] .of-dict-cat-technical { color: #60a5fa; }
[data-theme="dark"] .of-dict-cat-acronym { color: #fcd34d; }
[data-theme="dark"] .of-dict-cat-custom { color: #6ee7b7; }

.of-dict-cat-popover {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  z-index: 30;
  min-width: 140px;
  padding: 4px;
  border-radius: 10px;
  border: 1px solid var(--d-border-strong);
  background: var(--d-bg-surface);
  box-shadow: var(--d-shadow-md);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.of-dict-cat-popover-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 6px 9px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--d-text);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
}

.of-dict-cat-popover-item:hover {
  background: var(--d-bg-hover);
}

.of-dict-cat-popover-item.is-active {
  background: var(--d-accent-soft);
  color: var(--d-accent);
  font-weight: 600;
}

.of-dict-badge.is-muted {
  color: var(--d-text-tertiary);
}

.of-dict-aliases {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.of-dict-aliases-label {
  font-size: 11.5px;
  color: var(--d-text-tertiary);
}

.of-dict-alias-chip {
  font-size: 11.5px;
  padding: 1px 7px;
  border-radius: 6px;
  border: 1px solid var(--d-border);
  background: var(--d-bg-subtle);
  color: var(--d-text-secondary);
}

.of-dict-tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-family: inherit;
  font-size: 11px;
  font-weight: 550;
  padding: 1px 7px;
  border-radius: 999px;
  border: 1px solid var(--d-border);
  background: var(--d-bg-surface);
  color: var(--d-text-secondary);
  cursor: pointer;
}

.of-dict-tag-chip:hover,
.of-dict-tag-chip.is-active {
  border-color: var(--d-accent);
  background: var(--d-accent-soft);
  color: var(--d-accent);
}

.of-dict-tag-chip.is-removable {
  cursor: default;
  padding-right: 4px;
}

.of-dict-tag-remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  background: transparent;
  color: inherit;
  padding: 1px;
  cursor: pointer;
  opacity: 0.75;
}

.of-dict-tag-remove:hover {
  opacity: 1;
}

.of-dict-tag-editor {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  min-height: 34px;
  padding: 4px 9px;
  border-radius: 8px;
  border: 1px solid var(--d-border-strong);
  background: var(--d-bg-surface);
}

.of-dict-tag-editor:focus-within {
  border-color: var(--d-accent);
  box-shadow: var(--d-focus);
}

.of-dict-tag-input {
  border: none;
  outline: none;
  background: transparent;
  color: var(--d-text);
  font-family: inherit;
  font-size: 12.5px;
  flex: 1;
  min-width: 120px;
  height: 24px;
}

.of-dict-modal-cats {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.of-dict-modal-cat-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid var(--d-border);
  font-family: inherit;
  font-size: 12px;
  font-weight: 550;
  cursor: pointer;
  opacity: 0.72;
  transition: opacity 120ms ease, border-color 120ms ease, box-shadow 120ms ease;
}

.of-dict-modal-cat-pill:hover {
  opacity: 0.95;
}

.of-dict-modal-cat-pill.is-selected {
  opacity: 1;
  border-color: currentColor;
  box-shadow: 0 0 0 1px currentColor;
}

.of-dict-row-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.of-dict-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--d-text-secondary);
  cursor: pointer;
}

.of-dict-icon-btn:hover {
  background: var(--d-bg-hover);
  color: var(--d-text);
}

.of-dict-icon-btn.is-starred {
  color: #e8a800;
}

.of-dict-icon-btn.is-danger:hover {
  background: var(--d-danger-soft);
  color: var(--d-danger);
}

.of-dict-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  width: 34px;
  height: 20px;
  padding: 2px;
  border: none;
  border-radius: 999px;
  background: var(--d-border-strong);
  cursor: pointer;
  transition: background-color 140ms ease;
}

.of-dict-switch.is-on {
  background: var(--d-accent);
}

.of-dict-switch-thumb {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
  transform: translateX(0);
  transition: transform 140ms ease;
}

.of-dict-switch.is-on .of-dict-switch-thumb {
  transform: translateX(14px);
}

.of-dict-loading {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.of-dict-skeleton-row {
  height: 44px;
  border-radius: 8px;
  background: var(--d-bg-pill);
  opacity: 0.65;
}

.of-dict-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 8px;
  padding: 42px 20px;
}

.of-dict-empty-title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 600;
  color: var(--d-text);
}

.of-dict-empty-desc {
  margin: 0;
  font-size: 13px;
  color: var(--d-text-secondary);
  max-width: 400px;
}

.of-dict-empty-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: center;
  margin-top: 4px;
}

/* Modal */
.of-dict-modal-backdrop {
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

.of-dict-modal {
  width: 100%;
  max-width: 520px;
  border-radius: 14px;
  border: 1px solid var(--d-border-strong);
  background: var(--d-bg-surface);
  color: var(--d-text);
  padding: 20px 22px;
  box-shadow: var(--d-shadow-md);
}

.of-dict-modal-sm {
  max-width: 400px;
}

.of-dict-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.of-dict-modal-title {
  margin: 0;
  font-size: 17px;
  font-weight: 650;
}

.of-dict-modal-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.of-dict-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 11px 13px;
  border-radius: 10px;
  background: var(--d-bg-subtle);
  border: 1px solid var(--d-border);
}

.of-dict-toggle-title {
  font-size: 13px;
  font-weight: 600;
}

.of-dict-toggle-desc {
  font-size: 12px;
  color: var(--d-text-secondary);
  margin-top: 2px;
}

.of-dict-field-pair {
  display: grid;
  grid-template-columns: 1fr;
  gap: 10px;
  align-items: end;
}

.of-dict-field-pair.is-split {
  grid-template-columns: 1fr auto 1fr;
}

.of-dict-pair-arrow {
  padding-bottom: 8px;
  color: var(--d-text-tertiary);
  font-weight: 600;
}

.of-dict-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.of-dict-label {
  font-size: 12px;
  font-weight: 550;
  color: var(--d-text-secondary);
}

.of-dict-input {
  width: 100%;
  height: 34px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--d-border-strong);
  background: var(--d-bg-surface);
  color: var(--d-text);
  font-family: inherit;
  font-size: 13px;
}

.of-dict-input:focus {
  outline: none;
  border-color: var(--d-accent);
  box-shadow: var(--d-focus);
}

.of-dict-check-row {
  display: flex;
  align-items: center;
  gap: 18px;
  flex-wrap: wrap;
}

.of-dict-check-label {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  color: var(--d-text-secondary);
  cursor: pointer;
}

.of-dict-modal-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 6px;
}

.of-dict-delete-subtitle {
  margin: 8px 0 16px;
  font-size: 13px;
  color: var(--d-text-secondary);
}

.of-dict-dropzone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 6px;
  padding: 28px 18px;
  border-radius: 12px;
  border: 1.5px dashed var(--d-border-strong);
  background: var(--d-bg-subtle);
  cursor: pointer;
}

.of-dict-dropzone.is-dragging,
.of-dict-dropzone:hover {
  border-color: var(--d-accent);
  background: var(--d-accent-soft);
}

.of-dict-dropzone-title {
  margin: 4px 0 0;
  font-size: 13.5px;
}

.of-dict-dropzone-hint {
  margin: 0;
  font-size: 12px;
  color: var(--d-text-secondary);
}

.of-dict-import-error {
  margin: 10px 0 0;
  font-size: 12.5px;
  color: var(--d-danger);
}

.of-dict-import-summary {
  margin: 0 0 10px;
  font-size: 13px;
  color: var(--d-text-secondary);
}

.of-dict-import-list {
  list-style: none;
  margin: 0 0 12px;
  padding: 0;
  max-height: 220px;
  overflow-y: auto;
  border: 1px solid var(--d-border);
  border-radius: 8px;
}

.of-dict-import-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 12px;
  font-size: 12.5px;
  border-bottom: 1px solid var(--d-border);
}

.of-dict-import-item:last-child {
  border-bottom: none;
}

.of-dict-import-more {
  padding: 8px 12px;
  font-size: 12px;
  color: var(--d-text-tertiary);
}

.of-dict-import-done-title {
  margin: 6px 0 16px;
  font-size: 14px;
  font-weight: 600;
}

@media (max-width: 640px) {
  .of-dict-field-pair.is-split {
    grid-template-columns: 1fr;
  }

  .of-dict-pair-arrow {
    display: none;
  }
}
`;export{on as DictionaryView,on as default};