import{c as e,s as t,t as n}from"./index-C3ZvPHQ5.js";var r=e(t(),1),i=n(),a=`open-flow:history:v1`,o=[1,1.25,1.5,2],s=12e5,c=[`blob:`,`http:`,`https:`,`file:`],l=180,u=32;function d(e){return typeof e==`object`&&!!e}function f(){if(typeof window>`u`)return;let e=window;return e.openflow??e.openFlow??e.electronAPI??e.api??e.electron}function p(e){return!!(e?.history?.list||e?.invoke||e?.transcripts?.list||e?.ipcRenderer?.invoke)}function m(){if(typeof window>`u`)return!1;let e=f();return e===void 0?window.location?.protocol===`file:`||typeof navigator<`u`&&/electron/i.test(navigator.userAgent):e.isWebShim!==!0}function h(){try{if(typeof window>`u`||!window.localStorage)return[];let e=window.localStorage.getItem(a);return e?y(JSON.parse(e)):[]}catch{return[]}}function g(e){try{if(typeof window>`u`||!window.localStorage)return;window.localStorage.setItem(a,JSON.stringify(e))}catch{try{if(typeof window>`u`||!window.localStorage)return;let t=e.map(e=>e.audioUrl?.startsWith(`data:`)?{...e,audioUrl:null}:e);window.localStorage.setItem(a,JSON.stringify(t))}catch{}}}function _(e){return typeof e==`string`&&e.trim().length>0?e.trim():null}function v(e,t=0){return typeof e==`number`&&Number.isFinite(e)&&e>=0?e:t}function ee(e,t){let n=_(e);if(n){let e=n.toLowerCase();if(e.startsWith(`data:audio/`)||c.some(t=>e.startsWith(t)))return n}let r=_(t);if(r&&(r.startsWith(`/`)||/^[a-zA-Z]:[\\/]/.test(r))){let e=r.replace(/\\/g,`/`),t=e.startsWith(`/`)?`file://`:`file:///`;return encodeURI(`${t}${e}`).replace(/#/g,`%23`).replace(/\?/g,`%3F`)}return null}function te(e){if(!d(e))return null;let t=_(e.id);if(!t)return null;let n=typeof e.formattedText==`string`?e.formattedText:typeof e.text==`string`?e.text:``,r=typeof e.rawText==`string`?e.rawText:``,i=n||r,a=r||n,o=typeof e.rawText==`string`&&e.rawText.trim().length>0,s=o&&a.trim()!==i.trim(),c=v(e.createdAt,Date.now()),l=v(e.durationMs,0),u=typeof e.wordCount==`number`&&Number.isFinite(e.wordCount)&&e.wordCount>=0?Math.round(e.wordCount):function(e){let t=e.trim();return t?t.split(/\s+/).length:0}(i),f=v(e.wpm,0);f=Math.round(f===0&&u>0&&l>=1e3?u/l*6e4:f);let p=_(e.language)??`en`,m=_(e.appName),h=_(e.windowTitle),g=_(e.style)??_(e.mode),te=_(e.sttProvider)??_(e.provider),y=_(e.sttModel)??_(e.model),b=_(e.llmProvider),ne=_(e.llmModel),re=Array.isArray(e.appliedDictionaryIds)?e.appliedDictionaryIds.length:0,ie=Array.isArray(e.appliedSnippetIds)?e.appliedSnippetIds.length:0,ae=!!e.injected,x=!!e.starred,S=_(e.error),C=_(e.audioDataUrl)??_(e.audioUrl),w=_(e.audioPath),oe=ee(C,w),se=Array.isArray(e.waveform)?e.waveform.filter(e=>typeof e==`number`&&Number.isFinite(e)).map(e=>Math.max(.08,Math.min(1,e))):null;return{id:t,rawText:a,formattedText:i,hasSeparateRawText:o,hasCleanupChanges:s,createdAt:c,durationMs:l,wordCount:u,wpm:f,language:p,appName:m,windowTitle:h,style:g,sttProvider:te,sttModel:y,llmProvider:b,llmModel:ne,appliedDictionaryCount:re,appliedSnippetCount:ie,injected:ae,starred:x,error:S,audioUrl:oe,audioPath:w,waveform:se&&se.length>0?se:null}}function y(e){let t=Array.isArray(e)?e:d(e)&&Array.isArray(e.items)?e.items:[],n=[];for(let e of t){let t=te(e);t&&n.push(t)}return n.sort((e,t)=>t.createdAt-e.createdAt)}function b(e){let t=Math.round((Number.isFinite(e)&&e>0?e:0)/1e3);return`${Math.floor(t/60)}:${(t%60).toString().padStart(2,`0`)}`}function ne(e){let t=Date.now()-e;if(t<45e3)return`Just now`;let n=Math.floor(t/6e4);if(n<60)return`${n}m ago`;let r=Math.floor(n/60);return r<24?`${r}h ago`:new Date(e).toLocaleDateString(void 0,{month:`short`,day:`numeric`})}function re(e){return new Date(e).toLocaleString(void 0,{month:`short`,day:`numeric`,year:`numeric`,hour:`numeric`,minute:`2-digit`})}function ie(e){let t=new Date,n=new Date(t.getFullYear(),t.getMonth(),t.getDate()).getTime(),r=n-864e5,i=n-5184e5;return e>=n?`Today`:e>=r?`Yesterday`:e>=i?`Earlier This Week`:`Older`}function ae(e,t=u){let n=0x811c9dc5;for(let t=0;t<e.length;t+=1)n^=e.charCodeAt(t),n=Math.imul(n,16777619);let r=[];for(let e=0;e<t;e+=1){n^=e+0x9e3779b9,n=Math.imul(n,16777619);let i=(n>>>0)%1e3/1e3,a=.45+.55*Math.sin((e+.5)/t*Math.PI);r.push(Number((.2+.8*i*a).toFixed(3)))}return r}var x=/[\p{L}\p{N}_]+(?:['’-][\p{L}\p{N}_]+)*|\s+|[^\s\p{L}\p{N}_]/gu;function S(e){return e?e.match(x)??[e]:[]}function C(e){let t=[];for(let n of e){if(!n.text)continue;let e=t[t.length-1];e&&e.type===n.type?e.text+=n.text:t.push({...n})}return t}function w(e,t){let n=0;for(let r of e){if(r.type!==t)continue;let e=S(r.text);for(let t of e)t.trim().length>0&&(n+=1)}return n}function oe(e,t){if(e===t)return{segments:e?[{type:`equal`,text:e}]:[],addedCount:0,removedCount:0,hasChanges:!1,truncatedFallback:!1};if(!e){let e=[{type:`added`,text:t}];return{segments:e,addedCount:w(e,`added`),removedCount:0,hasChanges:!0,truncatedFallback:!1}}if(!t){let t=[{type:`removed`,text:e}];return{segments:t,addedCount:0,removedCount:w(t,`removed`),hasChanges:!0,truncatedFallback:!1}}let n=S(e),r=S(t),i=0;for(;i<n.length&&i<r.length&&n[i]===r[i];)i+=1;let a=n.length-1,o=r.length-1;for(;a>=i&&o>=i&&n[a]===r[o];)--a,--o;let c=i>0?n.slice(0,i).join(``):``,l=a<n.length-1?n.slice(a+1).join(``):``,u=n.slice(i,a+1),d=r.slice(i,o+1),f=[];c&&f.push({type:`equal`,text:c});let p=!1;if((u.length+1)*(d.length+1)>s)p=!0,u.length>0&&f.push({type:`removed`,text:u.join(``)}),d.length>0&&f.push({type:`added`,text:d.join(``)});else if(u.length>0||d.length>0){let e=u.length+1,t=d.length+1,n=new Uint32Array(e*t);for(let e=u.length-1;e>=0;--e){let r=e*t,i=(e+1)*t;for(let t=d.length-1;t>=0;--t)if(u[e]===d[t])n[r+t]=n[i+t+1]+1;else{let e=n[i+t],a=n[r+t+1];n[r+t]=e>=a?e:a}}let r=0,i=0;for(;r<u.length&&i<d.length;)u[r]===d[i]?(f.push({type:`equal`,text:u[r]}),r+=1,i+=1):n[(r+1)*t+i]>=n[r*t+i+1]?(f.push({type:`removed`,text:u[r]}),r+=1):(f.push({type:`added`,text:d[i]}),i+=1);for(;r<u.length;)f.push({type:`removed`,text:u[r]}),r+=1;for(;i<d.length;)f.push({type:`added`,text:d[i]}),i+=1}l&&f.push({type:`equal`,text:l});let m=C(f),h=w(m,`added`),g=w(m,`removed`);return{segments:m,addedCount:h,removedCount:g,hasChanges:h>0||g>0,truncatedFallback:p}}async function se(e,t,n){let r=f();if(n===`formatted`&&r?.invoke)try{if(await r.invoke(`transcripts:copy`,t)===!0)return!0}catch{}if(n===`formatted`&&r?.transcripts?.copy)try{if(await r.transcripts.copy(t)===!0)return!0}catch{}if(r?.clipboard?.writeText)try{return await r.clipboard.writeText(e),!0}catch{}if(typeof navigator<`u`&&navigator.clipboard?.writeText)try{return await navigator.clipboard.writeText(e),!0}catch{}if(typeof document<`u`&&document.body){let t=document.createElement(`textarea`);t.value=e,t.setAttribute(`readonly`,``),t.style.position=`fixed`,t.style.top=`0`,t.style.left=`0`,t.style.opacity=`0`,t.style.pointerEvents=`none`,document.body.appendChild(t),t.select();try{return t.setSelectionRange(0,e.length),document.execCommand(`copy`)}catch{return!1}finally{document.body.removeChild(t)}}return!1}function ce(e,t){if(typeof document>`u`||typeof URL>`u`)return;let n=e===`json`?JSON.stringify(t,null,2):t.map(e=>`[${re(e.createdAt)}]${e.appName?` (${e.appName})`:``}
${e.formattedText}`).join(`

---

`),r=new Blob([n],{type:e===`json`?`application/json;charset=utf-8`:`text/plain;charset=utf-8`}),i=URL.createObjectURL(r),a=document.createElement(`a`);a.href=i,a.download=`open-flow-history-${new Date().toISOString().slice(0,10)}.${e}`,document.body.appendChild(a),a.click(),document.body.removeChild(a),window.setTimeout(()=>URL.revokeObjectURL(i),1e3)}function le(){return i.jsxs(`svg`,{width:`15`,height:`15`,viewBox:`0 0 20 20`,fill:`none`,"aria-hidden":`true`,children:[i.jsx(`circle`,{cx:`9`,cy:`9`,r:`5.5`,stroke:`currentColor`,strokeWidth:`1.65`}),i.jsx(`path`,{d:`M13.2 13.2L17 17`,stroke:`currentColor`,strokeWidth:`1.65`,strokeLinecap:`round`})]})}function ue(){return i.jsx(`svg`,{width:`13`,height:`13`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:i.jsx(`path`,{d:`M4 4l8 8M12 4l-8 8`,stroke:`currentColor`,strokeWidth:`1.65`,strokeLinecap:`round`})})}function de(){return i.jsxs(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:[i.jsx(`rect`,{x:`5.5`,y:`5.5`,width:`8`,height:`8.5`,rx:`1.6`,stroke:`currentColor`,strokeWidth:`1.4`}),i.jsx(`path`,{d:`M10.5 5.5V3.6A1.6 1.6 0 008.9 2H3.6A1.6 1.6 0 002 3.6v6.3a1.6 1.6 0 001.6 1.6h1.9`,stroke:`currentColor`,strokeWidth:`1.4`})]})}function et(){return i.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:i.jsx(`path`,{d:`M3.2 8.4l3.1 3.1 6.5-6.8`,stroke:`currentColor`,strokeWidth:`1.75`,strokeLinecap:`round`,strokeLinejoin:`round`})})}function tt(){return i.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:i.jsx(`path`,{d:`M2.75 4.25h10.5M6 4.25V2.9c0-.5.4-.9.9-.9h2.2c.5 0 .9.4.9.9v1.35M4.25 4.25l.65 8.5c.05.7.63 1.25 1.34 1.25h3.52c.71 0 1.29-.55 1.34-1.25l.65-8.5`,stroke:`currentColor`,strokeWidth:`1.35`,strokeLinecap:`round`,strokeLinejoin:`round`})})}function nt(){return i.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`currentColor`,"aria-hidden":`true`,children:i.jsx(`path`,{d:`M4.5 3.15a.65.65 0 01.98-.56l7.5 4.85a.65.65 0 010 1.12l-7.5 4.85a.65.65 0 01-.98-.56V3.15z`})})}function rt(){return i.jsxs(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`currentColor`,"aria-hidden":`true`,children:[i.jsx(`rect`,{x:`4`,y:`3`,width:`2.75`,height:`10`,rx:`0.9`}),i.jsx(`rect`,{x:`9.25`,y:`3`,width:`2.75`,height:`10`,rx:`0.9`})]})}function it(){return i.jsx(`svg`,{width:`15`,height:`15`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:i.jsx(`path`,{d:`M2.5 6.5v3M5.25 4.25v7.5M8 2.5v11M10.75 4.5v7M13.5 6.5v3`,stroke:`currentColor`,strokeWidth:`1.55`,strokeLinecap:`round`})})}function at(){return i.jsxs(`svg`,{width:`15`,height:`15`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:[i.jsx(`path`,{d:`M8 2l1.25 3.25L12.5 6.5 9.25 7.75 8 11 6.75 7.75 3.5 6.5l3.25-1.25L8 2z`,stroke:`currentColor`,strokeWidth:`1.35`,strokeLinejoin:`round`}),i.jsx(`path`,{d:`M12.5 11.25v2.5M11.25 12.5h2.5`,stroke:`currentColor`,strokeWidth:`1.35`,strokeLinecap:`round`})]})}function ot(){return i.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:i.jsx(`path`,{d:`M8 2.5v7.25m0 0L5.25 7m2.75 2.75L10.75 7M3 12.75h10`,stroke:`currentColor`,strokeWidth:`1.45`,strokeLinecap:`round`,strokeLinejoin:`round`})})}function st(){return i.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:i.jsx(`path`,{d:`M13.25 8a5.25 5.25 0 11-1.35-3.5M13.25 2.75v2.5h-2.5`,stroke:`currentColor`,strokeWidth:`1.45`,strokeLinecap:`round`,strokeLinejoin:`round`})})}function T({items:e,loading:t,hotkeyLabel:n=`Fn`,initialSelectedId:s=null,initialDiffMode:c=`diff`,onCopy:_,onDelete:v,onClearAll:x,onSearch:S,onRefresh:C,onLoadAudio:w,onPlayAudio:T,onExport:lt,className:ut}){let[dt,E]=r.useState(()=>e===void 0?p(f())?[]:h():[]),[en,tn]=r.useState(()=>e===void 0&&p(f())),[nn,D]=r.useState(null),[rn,O]=r.useState(``),[k,an]=r.useState(``),[on,A]=r.useState(null),[j,sn]=r.useState(`all`),[M,cn]=r.useState(`all`),[N,P]=r.useState(s),[F,ln]=r.useState(c),[I,un]=r.useState(null),[dn,L]=r.useState(null),[er,tr]=r.useState(!1),[nr,rr]=r.useState(null),[ir,ar]=r.useState(!1),R=r.useRef(null),z=r.useRef(null),or=r.useRef(null),B=r.useRef(null),V=r.useRef(0),H=r.useRef(!0),[sr,cr]=r.useState({}),[lr,ur]=r.useState(null),[U,W]=r.useState(!1),[dr,ei]=r.useState(0),[ti,ni]=r.useState(0),[G,ri]=r.useState(1),[ii,ai]=r.useState(null),K=e!==void 0,oi=t??en,q=r.useMemo(()=>K?y(e):dt,[e,dt,K]),si=r.useCallback(async()=>{if(K){C&&await C();return}let e=++V.current,t=f(),n=p(t);tn(!0),D(null);try{if(C){let t=await C();if(Array.isArray(t)){let r=y(t);H.current&&V.current===e&&(E(r),n||g(r));return}}if(!n){let t=h();H.current&&V.current===e&&E(t);return}let r=[];t?.history?.list?r=await t.history.list({limit:500,offset:0}):t?.invoke?r=await t.invoke(`transcripts:list`,{limit:500,offset:0}):t?.transcripts?.list?r=await t.transcripts.list({limit:500,offset:0}):t?.ipcRenderer?.invoke&&(r=await t.ipcRenderer.invoke(`transcripts:list`,{limit:500,offset:0}));let i=y(r);H.current&&V.current===e&&E(i)}catch(t){H.current&&V.current===e&&D(t instanceof Error?t.message:`Unable to load transcription history.`)}finally{H.current&&V.current===e&&tn(!1)}},[K,C]);r.useEffect(()=>{if(K)return;si();let e=f(),t=p(e),n=[],r=e=>{let n=te(e);n&&(d(e)&&e.isFinal===!1||E(e=>{let r=e.filter(e=>e.id!==n.id),i=[n,...r];return t||g(i),i}))},i=e?.on?.(`event:transcript-created`,r);typeof i==`function`&&n.push(i);let o=e?.events?.onTranscriptCreated?.(r);typeof o==`function`&&n.push(o);let s=e?.dictation?.onTranscript?.(r);if(typeof s==`function`&&n.push(s),typeof window<`u`){let i=e=>{r(e.detail)};if(window.addEventListener(`openflow:transcript-created`,i),n.push(()=>window.removeEventListener(`openflow:transcript-created`,i)),!t){let e=e=>{e.key===a&&E(h())};window.addEventListener(`storage`,e),n.push(()=>window.removeEventListener(`storage`,e))}else if(e?.isWebShim){let e=e=>{e.key===`open-flow:transcripts:v1`&&si()};window.addEventListener(`storage`,e),n.push(()=>window.removeEventListener(`storage`,e))}}return()=>{n.forEach(e=>e())}},[K,si]),r.useEffect(()=>{let e=k.trim();if(!e){A(null);return}let t=f();if(!(S||!K&&(t?.history?.search||t?.invoke||t?.transcripts?.list||t?.ipcRenderer?.invoke))){A(null);return}let n=!1,r=window.setTimeout(async()=>{try{let r;S?r=await S(e):t?.history?.search?r=await t.history.search(e):t?.invoke?r=await t.invoke(`transcripts:list`,{search:e}):t?.transcripts?.list?r=await t.transcripts.list({search:e}):t?.ipcRenderer?.invoke&&(r=await t.ipcRenderer.invoke(`transcripts:list`,{search:e})),!n&&r!==void 0&&A(y(r))}catch{n||A(null)}},l);return()=>{n=!0,window.clearTimeout(r)}},[K,S,k]);let ci=r.useMemo(()=>{let e=new Set;for(let t of q)t.appName&&e.add(t.appName);return Array.from(e).sort((e,t)=>e.localeCompare(t))},[q]);r.useEffect(()=>{M!==`all`&&!ci.includes(M)&&cn(`all`)},[M,ci]);let J=r.useMemo(()=>{let e=k.trim()&&on!==null?on:q,t=k.trim().toLowerCase();return e.filter(e=>j===`cleaned`&&!e.hasCleanupChanges||j===`errors`&&!e.error||M!==`all`&&e.appName!==M?!1:!t||[e.formattedText,e.rawText,e.appName??``,e.windowTitle??``,e.style??``,e.language,e.sttModel??``,e.llmModel??``].join(`
`).toLowerCase().includes(t))},[M,q,j,on,k]);r.useEffect(()=>{oi&&q.length===0||(J.length===0?P(null):N&&J.some(e=>e.id===N)||P(J[0].id))},[q.length,J,oi,N]);let Y=r.useMemo(()=>J.find(e=>e.id===N)??null,[J,N]);r.useEffect(()=>{if(!Y||Y.audioUrl||Y.id in sr)return;let e=f();if(!(w||e?.history?.getAudio||e?.invoke&&!e?.transcripts))return;let t=!1;return ur(Y.id),(async()=>{try{let n=null;w?n=await w(Y):e?.history?.getAudio?n=await e.history.getAudio(Y.id):e?.invoke&&!e?.transcripts&&(n=await e.invoke(`transcripts:get-audio`,Y.id).catch(()=>null));let r=typeof n==`string`?ee(n,n):null;t||cr(e=>({...e,[Y.id]:r}))}catch{t||cr(e=>({...e,[Y.id]:null}))}finally{t||ur(e=>e===Y.id?null:e)}})(),()=>{t=!0}},[sr,w,Y]),r.useEffect(()=>{let e=R.current;e&&(e.pause(),e.currentTime=0),W(!1),ei(0),ni(Y?.durationMs??0),ai(null)},[Y?.id,Y?.durationMs]),r.useEffect(()=>{R.current&&(R.current.playbackRate=G)},[G,Y?.id,sr]),r.useEffect(()=>(H.current=!0,()=>{H.current=!1,B.current!==null&&window.clearTimeout(B.current),R.current&&R.current.pause()}),[]),r.useEffect(()=>{let e=e=>{(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()===`f`&&!e.altKey&&z.current&&(e.preventDefault(),z.current.focus(),z.current.select())};return window.addEventListener(`keydown`,e),()=>window.removeEventListener(`keydown`,e)},[]);let li=r.useMemo(()=>{let e=[];for(let t of J){let n=ie(t.createdAt),r=e[e.length-1];r&&r.label===n?r.items.push(t):e.push({label:n,items:[t]})}return e},[J]),X=r.useMemo(()=>{let e=0,t=0,n=0,r=0;for(let i of J)e+=i.wordCount,i.wpm>0&&(t+=i.wpm,n+=1),i.hasCleanupChanges&&(r+=1);return{count:J.length,words:e,averageWpm:n>0?Math.round(t/n):0,cleanedCount:r}},[J]),ui=r.useMemo(()=>q.filter(e=>!!e.error).length,[q]),di=r.useMemo(()=>q.filter(e=>e.hasCleanupChanges).length,[q]),Z=r.useMemo(()=>Y?oe(Y.rawText,Y.formattedText):null,[Y]),ea=Y?Y.audioUrl??sr[Y.id]??null:null,ta=!!(ea&&ea.toLowerCase().startsWith(`file:`)&&!(typeof window>`u`||m()||typeof navigator<`u`&&/jsdom/i.test(navigator.userAgent))&&/^https?:$/i.test(window.location?.protocol??``)),Q=ta?null:ea,na=r.useMemo(()=>Y?Y.waveform&&Y.waveform.length>0?Y.waveform:ae(Y.id,u):[],[Y]),ra=r.useCallback(async(e,t=`formatted`)=>{let n=t===`raw`?e.rawText:e.formattedText;if(!n)return;let r=!1;try{r=_?await _(n,e,t)!==!1:await se(n,e.id,t)}catch{r=!1}if(H.current){if(r){let n=`${e.id}:${t}`;un(n),O(t===`raw`?`Raw transcript copied to clipboard`:`Transcript copied to clipboard`),B.current!==null&&window.clearTimeout(B.current),B.current=window.setTimeout(()=>{H.current&&un(null)},1800)}else D(`Could not copy text to clipboard.`)}},[_]),ia=r.useCallback(async e=>{rr(e),D(null);try{let t=f(),n=p(t);if(v){if(await v(e)===!1)throw Error(`Delete was rejected.`)}else if(t?.history?.delete){if(!await t.history.delete(e))throw Error(`Transcript could not be deleted.`)}else if(t?.invoke){if(await t.invoke(`transcripts:delete`,e)===!1)throw Error(`Transcript could not be deleted.`)}else if(t?.transcripts?.delete){if(await t.transcripts.delete(e)===!1)throw Error(`Transcript could not be deleted.`)}else t?.ipcRenderer?.invoke&&await t.ipcRenderer.invoke(`transcripts:delete`,e);if(!H.current)return;V.current+=1,K||E(t=>{let r=t.filter(t=>t.id!==e);return!v&&!n&&g(r),r}),A(t=>t?t.filter(t=>t.id!==e):null),L(null),O(`Transcript deleted`)}catch(e){H.current&&D(e instanceof Error?e.message:`Failed to delete transcript.`)}finally{H.current&&rr(null)}},[K,v]),aa=r.useCallback(async()=>{ar(!0),D(null);try{let e=f(),t=p(e);if(x?await x():e?.history?.clear?await e.history.clear():e?.invoke?await e.invoke(`transcripts:clear`):e?.transcripts?.clear?await e.transcripts.clear():e?.ipcRenderer?.invoke&&await e.ipcRenderer.invoke(`transcripts:clear`),!H.current)return;V.current+=1,K||(E([]),!x&&!t&&g([])),A(null),P(null),tr(!1),O(`All transcription history cleared`)}catch(e){H.current&&D(e instanceof Error?e.message:`Failed to clear history.`)}finally{H.current&&ar(!1)}},[K,x]),oa=r.useCallback(async e=>{if(J.length===0)return;if(lt){await lt(e,J),H.current&&O(`Exported ${J.length} transcripts as ${e.toUpperCase()}`);return}let t=!!k.trim()||j!==`all`||M!==`all`,n=f();if(!t&&(n?.invoke||n?.transcripts?.export))try{let t=n.invoke?await n.invoke(`transcripts:export`,e):await n.transcripts.export(e);if(typeof t==`string`&&t.length>0&&typeof document<`u`){let n=new Blob([t],{type:e===`json`?`application/json;charset=utf-8`:`text/plain;charset=utf-8`}),r=URL.createObjectURL(n),i=document.createElement(`a`);i.href=r,i.download=`open-flow-history.${e}`,document.body.appendChild(i),i.click(),document.body.removeChild(i),window.setTimeout(()=>URL.revokeObjectURL(r),1e3),H.current&&O(`Exported history as ${e.toUpperCase()}`);return}}catch{}ce(e,J),H.current&&O(`Exported ${J.length} transcripts as ${e.toUpperCase()}`)},[M,j,J,lt,k]),sa=r.useCallback(async()=>{if(!Y)return;if(T&&!Q){T(Y);return}let e=R.current;if(e&&Q){if(ai(null),U)e.pause();else try{await e.play()}catch(e){ai(e instanceof Error?e.message:`Unable to play this audio recording.`),W(!1)}}},[U,T,Q,Y]),ca=r.useCallback(e=>{let t=R.current;t&&(t.currentTime=Math.max(0,e/1e3),ei(e))},[]),la=r.useCallback(()=>{let e=o[(o.indexOf(G)+1)%o.length];ri(e)},[G]),ua=r.useCallback(e=>{if(J.length===0||e.key!==`ArrowDown`&&e.key!==`ArrowUp`)return;let t=e.target;if(t&&(t.tagName===`INPUT`||t.tagName===`SELECT`))return;e.preventDefault();let n=J.findIndex(e=>e.id===N),r=e.key===`ArrowDown`?Math.min(J.length-1,n+1):Math.max(0,n<=0?0:n-1),i=J[r];if(i){P(i.id),L(null);let e=or.current;if(e){let t=e.querySelectorAll(`[data-history-id]`);for(let e of t)if(e.dataset.historyId===i.id){e.scrollIntoView?.({block:`nearest`});break}}}},[J,N]),$=ti>0?ti:Y?.durationMs??0,da=$>0?Math.min(1,Math.max(0,dr/$)):0;return i.jsxs(`div`,{className:[`of-history-root`,ut].filter(Boolean).join(` `),children:[i.jsx(`style`,{"data-openflow-history-styles":`true`,children:ct}),i.jsx(`div`,{className:`of-sr-only`,role:`status`,"aria-live":`polite`,children:rn}),i.jsxs(`section`,{className:`hub-card of-history-toolbar-card`,children:[i.jsxs(`div`,{className:`hub-card-header of-history-header`,children:[i.jsxs(`div`,{children:[i.jsx(`h2`,{className:`hub-card-title`,children:`Transcription History`}),i.jsx(`p`,{className:`hub-card-subtitle`,children:`Search dictations, replay audio, and inspect raw-to-cleaned AI formatting diffs.`})]}),i.jsxs(`div`,{className:`of-history-header-actions`,children:[C||!K?i.jsxs(`button`,{type:`button`,className:`hub-btn of-btn-compact`,onClick:()=>void si(),disabled:oi,title:`Refresh history`,"aria-label":`Refresh history`,children:[i.jsx(st,{}),i.jsx(`span`,{children:`Refresh`})]}):null,J.length>0?i.jsxs(`button`,{type:`button`,className:`hub-btn of-btn-compact`,onClick:()=>void oa(`txt`),title:`Export visible transcripts as text`,children:[i.jsx(ot,{}),i.jsx(`span`,{children:`Export`})]}):null,q.length>0?er?i.jsxs(`div`,{className:`of-confirm-inline`,role:`group`,"aria-label":`Confirm clear all`,children:[i.jsxs(`span`,{className:`of-confirm-label`,children:[`Clear all `,q.length,`?`]}),i.jsx(`button`,{type:`button`,className:`hub-btn of-btn-compact of-btn-danger`,onClick:()=>void aa(),disabled:ir,children:ir?`Clearing…`:`Confirm`}),i.jsx(`button`,{type:`button`,className:`hub-btn of-btn-compact`,onClick:()=>tr(!1),disabled:ir,children:`Cancel`})]}):i.jsxs(`button`,{type:`button`,className:`hub-btn of-btn-compact of-btn-danger-ghost`,onClick:()=>tr(!0),children:[i.jsx(tt,{}),i.jsx(`span`,{children:`Clear All`})]}):null]})]}),i.jsxs(`div`,{className:`of-history-controls`,children:[i.jsxs(`div`,{className:`hub-input-wrap of-search-wrap`,children:[i.jsx(`span`,{className:`hub-input-icon`,children:i.jsx(le,{})}),i.jsx(`input`,{ref:z,type:`search`,className:`hub-input has-icon of-search-input`,placeholder:`Search cleaned text, raw speech, or app… (⌘F)`,"aria-label":`Search transcription history`,value:k,onChange:e=>an(e.target.value),onKeyDown:e=>{e.key===`Escape`&&k&&(e.preventDefault(),an(``))}}),k?i.jsx(`button`,{type:`button`,className:`of-search-clear`,"aria-label":`Clear search`,onClick:()=>{an(``),z.current?.focus()},children:i.jsx(ue,{})}):null]}),i.jsxs(`div`,{className:`hub-segmented`,role:`tablist`,"aria-label":`Filter history`,children:[i.jsxs(`button`,{type:`button`,role:`tab`,"aria-selected":j===`all`,className:`hub-segmented-btn${j===`all`?` is-active`:``}`,onClick:()=>sn(`all`),children:[`All (`,q.length,`)`]}),i.jsxs(`button`,{type:`button`,role:`tab`,"aria-selected":j===`cleaned`,className:`hub-segmented-btn${j===`cleaned`?` is-active`:``}`,onClick:()=>sn(`cleaned`),children:[`Cleaned (`,di,`)`]}),ui>0?i.jsxs(`button`,{type:`button`,role:`tab`,"aria-selected":j===`errors`,className:`hub-segmented-btn${j===`errors`?` is-active`:``}`,onClick:()=>sn(`errors`),children:[`Errors (`,ui,`)`]}):null]}),ci.length>1?i.jsxs(`select`,{className:`of-select`,"aria-label":`Filter by application`,value:M,onChange:e=>cn(e.target.value),children:[i.jsx(`option`,{value:`all`,children:`All Apps`}),ci.map(e=>i.jsx(`option`,{value:e,children:e},e))]}):null]}),i.jsxs(`div`,{className:`of-history-summary`,children:[i.jsxs(`span`,{children:[i.jsx(`strong`,{children:X.count}),` `,X.count===1?`dictation`:`dictations`]}),i.jsx(`span`,{className:`of-dot-sep`,"aria-hidden":`true`,children:`·`}),i.jsxs(`span`,{children:[i.jsx(`strong`,{children:X.words.toLocaleString()}),` words`]}),X.averageWpm>0?i.jsxs(i.Fragment,{children:[i.jsx(`span`,{className:`of-dot-sep`,"aria-hidden":`true`,children:`·`}),i.jsxs(`span`,{children:[i.jsx(`strong`,{children:X.averageWpm}),` avg WPM`]})]}):null,X.cleanedCount>0?i.jsxs(i.Fragment,{children:[i.jsx(`span`,{className:`of-dot-sep`,"aria-hidden":`true`,children:`·`}),i.jsxs(`span`,{children:[i.jsx(`strong`,{children:X.cleanedCount}),` AI cleaned`]})]}):null]})]}),nn?i.jsxs(`div`,{className:`of-error-banner`,role:`alert`,children:[i.jsx(`span`,{children:nn}),i.jsx(`button`,{type:`button`,className:`hub-btn of-btn-compact`,onClick:()=>D(null),children:`Dismiss`})]}):null,oi&&q.length===0?i.jsx(`section`,{className:`hub-card`,children:i.jsxs(`div`,{className:`hub-empty-state`,children:[i.jsx(`p`,{className:`hub-empty-title`,children:`Loading transcription history…`}),i.jsx(`p`,{className:`hub-empty-desc`,children:`Reading recent dictations from your local store.`})]})}):J.length===0?i.jsx(`section`,{className:`hub-card`,children:i.jsxs(`div`,{className:`hub-empty-state`,children:[i.jsx(`p`,{className:`hub-empty-title`,children:k.trim()?`No transcripts matching “${k.trim()}”`:j!==`all`||M!==`all`?`No transcripts match the active filter`:`No dictations recorded yet`}),i.jsx(`p`,{className:`hub-empty-desc`,children:k.trim()||j!==`all`||M!==`all`?`Try clearing your search query or switching back to All.`:m()?i.jsxs(i.Fragment,{children:[`Press and hold `,i.jsx(`kbd`,{className:`hub-kbd`,children:n}),` anywhere on macOS to record speech. Audio transcripts and cleanup diffs will appear here.`]}):i.jsxs(i.Fragment,{children:[`Use Quick Test on Home or press and hold `,i.jsx(`kbd`,{className:`hub-kbd`,children:n}),` `,`in the desktop app to record speech. Audio transcripts and cleanup diffs will appear here.`]})}),k.trim()||j!==`all`||M!==`all`?i.jsx(`button`,{type:`button`,className:`hub-btn`,onClick:()=>{an(``),sn(`all`),cn(`all`)},children:`Reset Filters`}):null]})}):i.jsxs(`div`,{className:`of-history-split`,children:[i.jsx(`section`,{className:`hub-card of-history-list-pane`,"aria-label":`Transcript list`,onKeyDown:ua,children:i.jsx(`div`,{ref:or,className:`of-history-list-scroll`,role:`listbox`,"aria-label":`Dictation entries`,children:li.map(e=>i.jsxs(`div`,{className:`of-history-group`,children:[i.jsx(`div`,{className:`of-group-header`,children:e.label}),e.items.map(e=>{let t=e.id===Y?.id,n=I===`${e.id}:formatted`,r=dn===e.id,a=e.formattedText.trim()||e.rawText.trim()||`(Empty transcript)`;return i.jsxs(`div`,{"data-history-id":e.id,role:`option`,"aria-selected":t,tabIndex:0,className:`of-history-row${t?` is-selected`:``}${e.error?` has-error`:``}`,onClick:()=>{P(e.id),L(null)},onKeyDown:t=>{(t.key===`Enter`||t.key===` `)&&(t.preventDefault(),P(e.id),L(null))},children:[i.jsxs(`div`,{className:`of-row-top`,children:[i.jsxs(`div`,{className:`of-row-badges`,children:[i.jsx(`span`,{className:`of-row-time`,title:re(e.createdAt),children:ne(e.createdAt)}),e.appName?i.jsx(`span`,{className:`of-badge of-badge-app`,children:e.appName}):null,e.hasCleanupChanges?i.jsx(`span`,{className:`of-badge of-badge-cleaned`,title:`Cleaned by AI/rules`,children:`Cleaned`}):null,e.error?i.jsx(`span`,{className:`of-badge of-badge-error`,children:`Error`}):null]}),i.jsxs(`div`,{className:`of-row-actions`,onClick:e=>e.stopPropagation(),children:[i.jsx(`button`,{type:`button`,className:`of-mini-btn${n?` is-success`:``}`,"aria-label":`Copy transcript`,title:`Copy cleaned text`,onClick:()=>void ra(e,`formatted`),children:n?i.jsx(et,{}):i.jsx(de,{})}),r?i.jsx(`button`,{type:`button`,className:`of-mini-btn is-danger-confirm`,"aria-label":`Confirm delete transcript`,disabled:nr===e.id,onClick:()=>void ia(e.id),children:nr===e.id?`…`:`Delete`}):i.jsx(`button`,{type:`button`,className:`of-mini-btn is-danger`,"aria-label":`Delete transcript`,title:`Delete`,onClick:()=>L(e.id),children:i.jsx(tt,{})})]})]}),i.jsx(`p`,{className:`of-row-preview`,children:a}),i.jsxs(`div`,{className:`of-row-meta`,children:[i.jsxs(`span`,{children:[e.wordCount,` words`]}),e.durationMs>0?i.jsxs(i.Fragment,{children:[i.jsx(`span`,{children:`·`}),i.jsx(`span`,{children:b(e.durationMs)})]}):null,e.wpm>0?i.jsxs(i.Fragment,{children:[i.jsx(`span`,{children:`·`}),i.jsxs(`span`,{children:[e.wpm,` WPM`]})]}):null,e.audioUrl?i.jsxs(i.Fragment,{children:[i.jsx(`span`,{children:`·`}),i.jsx(`span`,{className:`of-audio-tag`,children:`Audio`})]}):null]})]},e.id)})]},e.label))})}),Y?i.jsxs(`section`,{className:`hub-card of-history-detail-pane`,"aria-label":`Transcript audio and cleanup inspector`,children:[i.jsxs(`div`,{className:`hub-card-header of-detail-header`,children:[i.jsxs(`div`,{className:`of-detail-title-group`,children:[i.jsxs(`div`,{className:`of-detail-timestamp-row`,children:[i.jsx(`h3`,{className:`hub-card-title`,children:re(Y.createdAt)}),Y.appName?i.jsxs(`span`,{className:`of-badge of-badge-app`,children:[Y.appName,Y.windowTitle?` — ${Y.windowTitle}`:``]}):null]}),i.jsxs(`div`,{className:`of-detail-submeta`,children:[i.jsxs(`span`,{children:[Y.wordCount,` words`]}),i.jsx(`span`,{children:`·`}),i.jsx(`span`,{children:b(Y.durationMs)}),Y.wpm>0?i.jsxs(i.Fragment,{children:[i.jsx(`span`,{children:`·`}),i.jsxs(`span`,{children:[Y.wpm,` WPM`]})]}):null,i.jsx(`span`,{children:`·`}),i.jsx(`span`,{children:Y.language.toUpperCase()}),Y.style?i.jsxs(i.Fragment,{children:[i.jsx(`span`,{children:`·`}),i.jsxs(`span`,{children:[`Style: `,Y.style]})]}):null]})]}),i.jsxs(`div`,{className:`of-detail-actions`,children:[i.jsxs(`button`,{type:`button`,className:`hub-btn hub-btn-primary of-btn-compact${I===`${Y.id}:formatted`?` is-copied`:``}`,onClick:()=>void ra(Y,`formatted`),children:[I===`${Y.id}:formatted`?i.jsx(et,{}):i.jsx(de,{}),i.jsx(`span`,{children:I===`${Y.id}:formatted`?`Copied`:`Copy Cleaned`})]}),Y.hasSeparateRawText?i.jsxs(`button`,{type:`button`,className:`hub-btn of-btn-compact`,onClick:()=>void ra(Y,`raw`),children:[I===`${Y.id}:raw`?i.jsx(et,{}):i.jsx(de,{}),i.jsx(`span`,{children:I===`${Y.id}:raw`?`Copied Raw`:`Copy Raw`})]}):null,dn===Y.id?i.jsxs(`div`,{className:`of-confirm-inline`,children:[i.jsx(`button`,{type:`button`,className:`hub-btn of-btn-compact of-btn-danger`,disabled:nr===Y.id,onClick:()=>void ia(Y.id),children:nr===Y.id?`Deleting…`:`Confirm Delete`}),i.jsx(`button`,{type:`button`,className:`hub-btn of-btn-compact`,onClick:()=>L(null),children:`Cancel`})]}):i.jsxs(`button`,{type:`button`,className:`hub-btn of-btn-compact of-btn-danger-ghost`,"aria-label":`Delete selected transcript`,onClick:()=>L(Y.id),children:[i.jsx(tt,{}),i.jsx(`span`,{children:`Delete`})]})]})]}),Y.error?i.jsxs(`div`,{className:`of-detail-error`,role:`alert`,children:[i.jsx(`strong`,{children:`Pipeline warning:`}),` `,Y.error]}):null,i.jsxs(`div`,{className:`of-audio-panel`,children:[i.jsxs(`div`,{className:`of-audio-panel-header`,children:[i.jsxs(`div`,{className:`of-section-label`,children:[i.jsx(it,{}),i.jsx(`span`,{children:`Recorded Audio`})]}),i.jsxs(`div`,{className:`of-pipeline-chips`,children:[Y.sttProvider?i.jsxs(`span`,{className:`of-chip`,children:[`STT: `,Y.sttProvider,Y.sttModel?` (${Y.sttModel})`:``]}):null,Y.llmProvider&&Y.llmProvider!==`none`?i.jsxs(`span`,{className:`of-chip`,children:[`Cleanup: `,Y.llmProvider,Y.llmModel?` (${Y.llmModel})`:``]}):null,Y.appliedDictionaryCount>0?i.jsxs(`span`,{className:`of-chip`,children:[Y.appliedDictionaryCount,` dictionary`,` `,Y.appliedDictionaryCount===1?`rule`:`rules`]}):null,Y.appliedSnippetCount>0?i.jsxs(`span`,{className:`of-chip`,children:[Y.appliedSnippetCount,` snippet`,` `,Y.appliedSnippetCount===1?`expansion`:`expansions`]}):null]})]}),Q?i.jsx(`audio`,{ref:R,src:Q,preload:`metadata`,onLoadedMetadata:e=>{e.currentTarget.playbackRate=G;let t=e.currentTarget.duration;Number.isFinite(t)&&t>0&&ni(Math.round(t*1e3))},onTimeUpdate:e=>{ei(Math.round(e.currentTarget.currentTime*1e3))},onPlay:()=>W(!0),onPause:()=>W(!1),onEnded:()=>{W(!1),ei(0)},onError:()=>{W(!1),ai(`Audio file could not be decoded or was removed.`)}}):null,i.jsxs(`div`,{className:`of-audio-player`,children:[i.jsx(`button`,{type:`button`,className:`of-play-btn`,onClick:()=>void sa(),disabled:!Q&&!T,"aria-label":U?`Pause recording`:`Play recording`,title:Q||T?U?`Pause`:`Play`:`Audio file not retained`,children:U?i.jsx(rt,{}):i.jsx(nt,{})}),i.jsxs(`div`,{className:`of-audio-track`,children:[i.jsx(`div`,{className:`of-waveform-strip`,"aria-hidden":`true`,children:na.map((e,t)=>{let n=(t+.5)/na.length;return i.jsx(`span`,{className:`of-waveform-bar${Q&&da>=n?` is-played`:``}`,style:{height:`${Math.round(e*100)}%`}},t)})}),Q?i.jsx(`input`,{type:`range`,className:`of-audio-scrubber`,"aria-label":`Audio playback position`,min:0,max:Math.max(100,$),value:Math.min(dr,Math.max(100,$)),onChange:e=>ca(Number(e.target.value))}):null]}),i.jsx(`div`,{className:`of-audio-times`,children:i.jsx(`span`,{children:Q?`${b(dr)} / ${b($)}`:b(Y.durationMs)})}),Q?i.jsxs(`button`,{type:`button`,className:`hub-btn of-btn-compact of-rate-btn`,onClick:la,"aria-label":`Playback speed ${G}x`,title:`Cycle playback speed`,children:[G,`x`]}):null]}),lr===Y.id?i.jsx(`p`,{className:`of-audio-note`,children:`Loading audio recording…`}):ii?i.jsx(`p`,{className:`of-audio-note is-error`,children:ii}):ta&&!T?i.jsx(`p`,{className:`of-audio-note`,children:`Local desktop audio recording — playable in the Open Flow desktop app.`}):!Q&&!T?i.jsx(`p`,{className:`of-audio-note`,children:`Text-only history entry — raw audio recording was not retained on disk.`}):null]}),i.jsxs(`div`,{className:`of-diff-section`,children:[i.jsxs(`div`,{className:`of-diff-toolbar`,children:[i.jsxs(`div`,{className:`of-diff-heading`,children:[i.jsxs(`span`,{className:`of-section-label`,children:[i.jsx(at,{}),i.jsx(`span`,{children:`Audio-to-Cleaned Diff`})]}),Z?Z.hasChanges?i.jsxs(`div`,{className:`of-diff-counts`,children:[Z.removedCount>0?i.jsxs(`span`,{className:`of-diff-pill is-removed`,children:[`-`,Z.removedCount,` removed`]}):null,Z.addedCount>0?i.jsxs(`span`,{className:`of-diff-pill is-added`,children:[`+`,Z.addedCount,` refined`]}):null]}):i.jsx(`span`,{className:`of-diff-pill is-unchanged`,children:Y.hasSeparateRawText?`Identical to raw speech`:`No separate raw transcript`}):null]}),i.jsx(`div`,{className:`hub-segmented`,role:`tablist`,"aria-label":`Transcript view mode`,children:[[`diff`,`Diff`],[`side-by-side`,`Side by Side`],[`cleaned`,`Cleaned`],[`raw`,`Raw Audio`]].map(([e,t])=>i.jsx(`button`,{type:`button`,role:`tab`,"aria-selected":F===e,className:`hub-segmented-btn${F===e?` is-active`:``}`,onClick:()=>ln(e),children:t},e))})]}),Z?.truncatedFallback&&(F===`diff`||F===`side-by-side`)?i.jsx(`p`,{className:`of-diff-notice`,children:`Long transcript — showing summary block diff around unchanged prefix and suffix.`}):null,F===`diff`&&Z?i.jsx(`div`,{className:`of-diff-surface`,"aria-label":`Inline cleanup diff`,children:Z.segments.length===0?i.jsx(`span`,{className:`of-muted-text`,children:`(Empty transcript)`}):Z.segments.map((e,t)=>e.type===`removed`?i.jsx(`del`,{className:`of-diff-del`,children:e.text},t):e.type===`added`?i.jsx(`ins`,{className:`of-diff-ins`,children:e.text},t):i.jsx(`span`,{children:e.text},t))}):null,F===`side-by-side`&&Z?i.jsxs(`div`,{className:`of-side-by-side`,children:[i.jsxs(`div`,{className:`of-compare-card`,children:[i.jsx(`div`,{className:`of-compare-label`,children:`Raw Audio Transcript`}),i.jsx(`div`,{className:`of-compare-body`,children:Z.segments.map((e,t)=>e.type===`added`?null:e.type===`removed`?i.jsx(`mark`,{className:`of-diff-del-mark`,children:e.text},t):i.jsx(`span`,{children:e.text},t))})]}),i.jsxs(`div`,{className:`of-compare-card`,children:[i.jsx(`div`,{className:`of-compare-label`,children:`Cleaned Output`}),i.jsx(`div`,{className:`of-compare-body`,children:Z.segments.map((e,t)=>e.type===`removed`?null:e.type===`added`?i.jsx(`mark`,{className:`of-diff-ins-mark`,children:e.text},t):i.jsx(`span`,{children:e.text},t))})]})]}):null,F===`cleaned`?i.jsx(`div`,{className:`of-diff-surface`,"aria-label":`Cleaned transcript`,children:Y.formattedText||i.jsx(`span`,{className:`of-muted-text`,children:`(Empty transcript)`})}):null,F===`raw`?i.jsx(`div`,{className:`of-diff-surface is-raw`,"aria-label":`Raw audio transcript`,children:Y.rawText||i.jsx(`span`,{className:`of-muted-text`,children:`(No raw transcript recorded)`})}):null]})]}):null]})]})}var ct=`
.of-history-root {
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--hub-text-primary, #141418);
  font-family: var(--hub-font-sans, -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif);
}

.of-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.of-history-header {
  flex-wrap: wrap;
}

.of-history-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-btn-compact {
  height: 30px;
  padding: 0 10px;
  font-size: 12px;
}

.of-btn-danger {
  background: var(--hub-danger, #ff3b30);
  border-color: var(--hub-danger, #ff3b30);
  color: #ffffff;
}

.of-btn-danger:hover:not(:disabled) {
  opacity: 0.9;
  background: var(--hub-danger, #ff3b30);
}

.of-btn-danger-ghost {
  color: var(--hub-danger, #ff3b30);
  border-color: transparent;
  background: transparent;
}

.of-btn-danger-ghost:hover:not(:disabled) {
  background: var(--hub-danger-soft, rgba(255, 59, 48, 0.1));
  border-color: rgba(255, 59, 48, 0.25);
}

.of-confirm-inline {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.of-confirm-label {
  font-size: 12px;
  font-weight: 550;
  color: var(--hub-danger, #ff3b30);
}

.of-history-controls {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 18px;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
}

.of-search-wrap {
  flex: 1 1 260px;
}

.of-search-input {
  padding-right: 30px;
}

.of-search-clear {
  position: absolute;
  right: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--hub-text-tertiary, #8a8a94);
  cursor: pointer;
}

.of-search-clear:hover {
  background: var(--hub-bg-surface-hover, rgba(0, 0, 0, 0.06));
  color: var(--hub-text-primary, #141418);
}

.of-select {
  height: 34px;
  padding: 0 10px;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px solid var(--hub-border-strong, rgba(0, 0, 0, 0.14));
  background: var(--hub-bg-surface, #ffffff);
  color: var(--hub-text-primary, #141418);
  font-family: inherit;
  font-size: 12.5px;
  cursor: pointer;
}

.of-history-summary {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 18px;
  font-size: 12px;
  color: var(--hub-text-tertiary, #8a8a94);
  background: var(--hub-bg-surface-subtle, #f7f7fa);
}

.of-history-summary strong {
  color: var(--hub-text-secondary, #5c5c66);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.of-dot-sep {
  opacity: 0.6;
}

.of-error-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  border-radius: var(--hub-radius-md, 12px);
  background: var(--hub-danger-soft, rgba(255, 59, 48, 0.1));
  border: 1px solid rgba(255, 59, 48, 0.28);
  color: var(--hub-danger, #ff3b30);
  font-size: 12.5px;
  font-weight: 500;
}

.of-history-split {
  display: grid;
  grid-template-columns: minmax(290px, 360px) minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.of-history-list-pane {
  max-height: 640px;
  display: flex;
  flex-direction: column;
}

.of-history-list-scroll {
  overflow-y: auto;
  max-height: 640px;
}

.of-group-header {
  position: sticky;
  top: 0;
  z-index: 2;
  padding: 7px 14px;
  font-size: 11px;
  font-weight: 650;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--hub-text-tertiary, #8a8a94);
  background: var(--hub-bg-surface-subtle, #f7f7fa);
  border-bottom: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.075));
}

.of-history-row {
  padding: 12px 14px;
  border-bottom: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.075));
  cursor: pointer;
  transition: background-color 120ms ease;
}

.of-history-row:hover {
  background: var(--hub-bg-surface-hover, rgba(0, 0, 0, 0.04));
}

.of-history-row.is-selected {
  background: var(--hub-accent-soft, rgba(0, 122, 255, 0.1));
  box-shadow: inset 3px 0 0 var(--hub-accent, #007aff);
}

.of-history-row:focus-visible {
  outline: none;
  box-shadow: inset 0 0 0 2px var(--hub-accent, #007aff);
}

.of-row-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 5px;
}

.of-row-badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  min-width: 0;
}

.of-row-time {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--hub-text-secondary, #5c5c66);
  font-variant-numeric: tabular-nums;
}

.of-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.45;
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.of-badge-app {
  background: var(--hub-bg-pill, rgba(0, 0, 0, 0.06));
  color: var(--hub-text-secondary, #5c5c66);
}

.of-badge-cleaned {
  background: rgba(40, 205, 65, 0.14);
  color: #16a34a;
}

.of-badge-error {
  background: var(--hub-danger-soft, rgba(255, 59, 48, 0.12));
  color: var(--hub-danger, #ff3b30);
}

.of-row-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.of-mini-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 26px;
  height: 24px;
  padding: 0 5px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--hub-text-tertiary, #8a8a94);
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.of-mini-btn:hover {
  background: var(--hub-bg-surface, #ffffff);
  border-color: var(--hub-border-subtle, rgba(0, 0, 0, 0.1));
  color: var(--hub-text-primary, #141418);
}

.of-mini-btn.is-success {
  color: #16a34a;
}

.of-mini-btn.is-danger:hover {
  color: var(--hub-danger, #ff3b30);
}

.of-mini-btn.is-danger-confirm {
  background: var(--hub-danger, #ff3b30);
  color: #ffffff;
  padding: 0 8px;
}

.of-row-preview {
  margin: 0 0 6px;
  font-size: 13px;
  line-height: 1.42;
  color: var(--hub-text-primary, #141418);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}

.of-row-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: var(--hub-text-tertiary, #8a8a94);
  font-variant-numeric: tabular-nums;
}

.of-audio-tag {
  color: var(--hub-accent, #007aff);
  font-weight: 600;
}

/* Detail Inspector */
.of-history-detail-pane {
  display: flex;
  flex-direction: column;
}

.of-detail-header {
  flex-wrap: wrap;
  align-items: flex-start;
}

.of-detail-title-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.of-detail-timestamp-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-detail-submeta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--hub-text-tertiary, #8a8a94);
  font-variant-numeric: tabular-nums;
}

.of-detail-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-detail-error {
  margin: 12px 18px 0;
  padding: 9px 12px;
  border-radius: var(--hub-radius-sm, 8px);
  background: var(--hub-danger-soft, rgba(255, 59, 48, 0.1));
  border: 1px solid rgba(255, 59, 48, 0.25);
  color: var(--hub-danger, #ff3b30);
  font-size: 12.5px;
}

/* Audio Panel */
.of-audio-panel {
  padding: 14px 18px;
  border-bottom: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  background: var(--hub-bg-surface-subtle, #f7f7fa);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.of-audio-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.of-section-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 650;
  color: var(--hub-text-secondary, #5c5c66);
}

.of-pipeline-chips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.of-chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--hub-bg-surface, #ffffff);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  font-size: 11px;
  color: var(--hub-text-secondary, #5c5c66);
}

.of-audio-player {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border-radius: var(--hub-radius-sm, 8px);
  background: var(--hub-bg-surface, #ffffff);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
}

.of-play-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 999px;
  border: none;
  background: var(--hub-accent, #007aff);
  color: var(--hub-accent-fg, #ffffff);
  cursor: pointer;
  flex-shrink: 0;
  transition: opacity 120ms ease;
}

.of-play-btn:disabled {
  background: var(--hub-bg-pill, rgba(0, 0, 0, 0.08));
  color: var(--hub-text-tertiary, #8a8a94);
  cursor: not-allowed;
}

.of-audio-track {
  position: relative;
  flex: 1;
  min-width: 0;
  height: 28px;
  display: flex;
  align-items: center;
}

.of-waveform-strip {
  display: flex;
  align-items: center;
  gap: 3px;
  width: 100%;
  height: 24px;
}

.of-waveform-bar {
  flex: 1;
  min-width: 2px;
  border-radius: 999px;
  background: var(--hub-border-strong, rgba(120, 120, 130, 0.25));
  transition: background-color 120ms ease;
}

.of-waveform-bar.is-played {
  background: var(--hub-accent, #007aff);
}

.of-audio-scrubber {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
  margin: 0;
}

.of-audio-times {
  font-size: 11.5px;
  font-weight: 550;
  font-variant-numeric: tabular-nums;
  color: var(--hub-text-secondary, #5c5c66);
  white-space: nowrap;
}

.of-rate-btn {
  min-width: 42px;
  height: 26px;
  padding: 0 7px;
  font-variant-numeric: tabular-nums;
}

.of-audio-note {
  margin: 0;
  font-size: 11.5px;
  color: var(--hub-text-tertiary, #8a8a94);
}

.of-audio-note.is-error {
  color: var(--hub-danger, #ff3b30);
}

/* Diff Section */
.of-diff-section {
  padding: 16px 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.of-diff-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.of-diff-heading {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-diff-counts {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.of-diff-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.of-diff-pill.is-removed {
  background: rgba(239, 68, 68, 0.12);
  color: #dc2626;
}

.of-diff-pill.is-added {
  background: rgba(34, 197, 94, 0.14);
  color: #16a34a;
}

.of-diff-pill.is-unchanged {
  background: var(--hub-bg-pill, rgba(0, 0, 0, 0.06));
  color: var(--hub-text-tertiary, #8a8a94);
}

.of-diff-notice {
  margin: 0;
  font-size: 11.5px;
  color: var(--hub-text-tertiary, #8a8a94);
}

.of-diff-surface {
  padding: 14px 16px;
  border-radius: var(--hub-radius-sm, 8px);
  background: var(--hub-bg-surface-subtle, #f7f7fa);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  font-size: 14px;
  line-height: 1.65;
  color: var(--hub-text-primary, #141418);
  white-space: pre-wrap;
  word-break: break-word;
  user-select: text;
}

.of-diff-surface.is-raw {
  color: var(--hub-text-secondary, #5c5c66);
}

.of-diff-del {
  background: rgba(239, 68, 68, 0.14);
  color: #dc2626;
  text-decoration: line-through;
  border-radius: 4px;
  padding: 1px 3px;
}

.of-diff-ins {
  background: rgba(34, 197, 94, 0.16);
  color: #15803d;
  text-decoration: none;
  border-radius: 4px;
  padding: 1px 3px;
  font-weight: 550;
}

.of-side-by-side {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.of-compare-card {
  display: flex;
  flex-direction: column;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  background: var(--hub-bg-surface-subtle, #f7f7fa);
  overflow: hidden;
}

.of-compare-label {
  padding: 7px 12px;
  font-size: 11px;
  font-weight: 650;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--hub-text-tertiary, #8a8a94);
  border-bottom: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.075));
}

.of-compare-body {
  padding: 12px;
  font-size: 13.5px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
  user-select: text;
}

.of-diff-del-mark {
  background: rgba(239, 68, 68, 0.16);
  color: #dc2626;
  border-radius: 4px;
  padding: 1px 2px;
}

.of-diff-ins-mark {
  background: rgba(34, 197, 94, 0.18);
  color: #15803d;
  border-radius: 4px;
  padding: 1px 2px;
}

.of-muted-text {
  color: var(--hub-text-tertiary, #8a8a94);
}

/* Dark theme adjustments for diff readability & standalone rendering */
[data-theme='dark'] .of-history-root {
  --hub-bg-surface: #1b1b1f;
  --hub-bg-surface-subtle: #222227;
  --hub-bg-surface-hover: rgba(255, 255, 255, 0.06);
  --hub-bg-pill: rgba(255, 255, 255, 0.08);
  --hub-text-primary: #f5f5f7;
  --hub-text-secondary: #a1a1aa;
  --hub-text-tertiary: #71717a;
  --hub-border-subtle: rgba(255, 255, 255, 0.085);
  --hub-border-strong: rgba(255, 255, 255, 0.16);
  --hub-accent: #0a84ff;
  --hub-accent-soft: rgba(10, 132, 255, 0.18);
  --hub-danger: #ff453a;
  --hub-danger-soft: rgba(255, 69, 58, 0.16);
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']) .of-history-root {
    --hub-bg-surface: #1b1b1f;
    --hub-bg-surface-subtle: #222227;
    --hub-bg-surface-hover: rgba(255, 255, 255, 0.06);
    --hub-bg-pill: rgba(255, 255, 255, 0.08);
    --hub-text-primary: #f5f5f7;
    --hub-text-secondary: #a1a1aa;
    --hub-text-tertiary: #71717a;
    --hub-border-subtle: rgba(255, 255, 255, 0.085);
    --hub-border-strong: rgba(255, 255, 255, 0.16);
    --hub-accent: #0a84ff;
    --hub-accent-soft: rgba(10, 132, 255, 0.18);
    --hub-danger: #ff453a;
    --hub-danger-soft: rgba(255, 69, 58, 0.16);
  }
}

.hub-shell[data-theme='dark'] .of-badge-cleaned,
[data-theme='dark'] .of-history-root .of-badge-cleaned,
.hub-shell[data-theme='dark'] .of-diff-pill.is-added,
[data-theme='dark'] .of-history-root .of-diff-pill.is-added,
.hub-shell[data-theme='dark'] .of-mini-btn.is-success,
[data-theme='dark'] .of-history-root .of-mini-btn.is-success {
  color: #4ade80;
}

.hub-shell[data-theme='dark'] .of-diff-pill.is-removed,
[data-theme='dark'] .of-history-root .of-diff-pill.is-removed,
.hub-shell[data-theme='dark'] .of-diff-del,
[data-theme='dark'] .of-history-root .of-diff-del,
.hub-shell[data-theme='dark'] .of-diff-del-mark,
[data-theme='dark'] .of-history-root .of-diff-del-mark {
  color: #fca5a5;
}

.hub-shell[data-theme='dark'] .of-diff-ins,
[data-theme='dark'] .of-history-root .of-diff-ins,
.hub-shell[data-theme='dark'] .of-diff-ins-mark,
[data-theme='dark'] .of-history-root .of-diff-ins-mark {
  color: #86efac;
}

@media (prefers-color-scheme: dark) {
  .hub-shell:not([data-theme='light']) .of-badge-cleaned,
  .hub-shell:not([data-theme='light']) .of-diff-pill.is-added,
  .hub-shell:not([data-theme='light']) .of-mini-btn.is-success {
    color: #4ade80;
  }

  .hub-shell:not([data-theme='light']) .of-diff-pill.is-removed,
  .hub-shell:not([data-theme='light']) .of-diff-del,
  .hub-shell:not([data-theme='light']) .of-diff-del-mark {
    color: #fca5a5;
  }

  .hub-shell:not([data-theme='light']) .of-diff-ins,
  .hub-shell:not([data-theme='light']) .of-diff-ins-mark {
    color: #86efac;
  }
}

@media (max-width: 860px) {
  .of-history-split {
    grid-template-columns: minmax(0, 1fr);
  }

  .of-history-list-pane,
  .of-history-list-scroll {
    max-height: 320px;
  }

  .of-side-by-side {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (prefers-reduced-motion: reduce) {
  .of-history-row,
  .of-play-btn,
  .of-waveform-bar {
    transition: none !important;
  }
}
`;export{T as HistoryView,T as default};