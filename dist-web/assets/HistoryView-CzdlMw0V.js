import{a as e,n as t,o as n}from"./index-DPzs_J37.js";var r=n(e(),1),i=t(),a=`open-flow:history:v1`,o=12e5,s=[`blob:`,`http:`,`https:`,`file:`],c=/[\p{L}\p{N}_]+(?:['’-][\p{L}\p{N}_]+)*|\s+|[^\s\p{L}\p{N}_]/gu;function l(e){return typeof e==`object`&&!!e}function u(){if(typeof window>`u`)return;let e=window;return e.openflow??e.openFlow??e.electronAPI??e.api??e.electron}function d(e){return typeof e==`string`&&e.trim().length>0?e.trim():null}function f(e,t=0){return typeof e==`number`&&Number.isFinite(e)&&e>=0?e:t}function p(e,t){let n=d(e);if(n){let e=n.toLowerCase();if(e.startsWith(`data:audio/`)||s.some(t=>e.startsWith(t)))return n}let r=d(t);if(r&&(r.startsWith(`/`)||/^[a-zA-Z]:[\\/]/.test(r))){let e=r.replace(/\\/g,`/`),t=e.startsWith(`/`)?`file://`:`file:///`;return encodeURI(`${t}${e}`).replace(/#/g,`%23`).replace(/\?/g,`%3F`)}return null}function m(e){if(!l(e))return null;let t=d(e.id);if(!t)return null;let n=typeof e.formattedText==`string`?e.formattedText:typeof e.text==`string`?e.text:``,r=typeof e.rawText==`string`?e.rawText:``,i=n||r,a=r||n,o=typeof e.rawText==`string`&&e.rawText.trim().length>0,s=o&&a.trim()!==i.trim(),c=f(e.createdAt,Date.now()),u=f(e.durationMs,0),m=typeof e.wordCount==`number`&&Number.isFinite(e.wordCount)&&e.wordCount>=0?Math.round(e.wordCount):function(e){let t=e.trim();return t?t.split(/\s+/).length:0}(i),h=f(e.wpm,0);h=Math.round(h===0&&m>0&&u>=1e3?m/u*6e4:h);let g=d(e.audioDataUrl)??d(e.audioUrl),_=d(e.audioPath);return{id:t,rawText:a,formattedText:i,hasSeparateRawText:o,hasCleanupChanges:s,createdAt:c,durationMs:u,wordCount:m,wpm:h,language:d(e.language)??`en`,appName:d(e.appName),windowTitle:d(e.windowTitle),style:d(e.style)??d(e.mode),sttProvider:d(e.sttProvider)??d(e.provider),sttModel:d(e.sttModel)??d(e.model),llmProvider:d(e.llmProvider),llmModel:d(e.llmModel),appliedDictionaryCount:Array.isArray(e.appliedDictionaryIds)?e.appliedDictionaryIds.length:0,appliedSnippetCount:Array.isArray(e.appliedSnippetIds)?e.appliedSnippetIds.length:0,injected:!!e.injected,starred:!!e.starred,error:d(e.error),audioUrl:p(g,_),audioPath:_,waveform:Array.isArray(e.waveform)?e.waveform.filter(e=>typeof e==`number`&&Number.isFinite(e)):null}}function h(e){let t=Array.isArray(e)?e:l(e)&&Array.isArray(e.items)?e.items:[],n=[];for(let e of t){let t=m(e);t&&n.push(t)}return n.sort((e,t)=>t.createdAt-e.createdAt)}function g(e){let t=Date.now()-e;if(t<45e3)return`Just now`;let n=Math.floor(t/6e4);if(n<60)return`${n}m ago`;let r=Math.floor(n/60);return r<24?`${r}h ago`:new Date(e).toLocaleDateString(void 0,{month:`short`,day:`numeric`})}function _(e){return e?e.match(c)??[e]:[]}function v(e){let t=[];for(let n of e){if(!n.text)continue;let e=t[t.length-1];e&&e.type===n.type?e.text+=n.text:t.push({...n})}return t}function y(e,t){let n=0;for(let r of e)if(r.type===t)for(let e of _(r.text))e.trim().length>0&&(n+=1);return n}function b(e,t){if(e===t)return{segments:e?[{type:`equal`,text:e}]:[],addedCount:0,removedCount:0,hasChanges:!1,truncatedFallback:!1};if(!e){let e=[{type:`added`,text:t}];return{segments:e,addedCount:y(e,`added`),removedCount:0,hasChanges:!0,truncatedFallback:!1}}if(!t){let t=[{type:`removed`,text:e}];return{segments:t,addedCount:0,removedCount:y(t,`removed`),hasChanges:!0,truncatedFallback:!1}}let n=_(e),r=_(t),i=0;for(;i<n.length&&i<r.length&&n[i]===r[i];)i+=1;let a=n.length-1,s=r.length-1;for(;a>=i&&s>=i&&n[a]===r[s];)--a,--s;let c=[];i>0&&c.push({type:`equal`,text:n.slice(0,i).join(``)});let l=n.slice(i,a+1),u=r.slice(i,s+1),d=!1;if((l.length+1)*(u.length+1)>o)d=!0,l.length>0&&c.push({type:`removed`,text:l.join(``)}),u.length>0&&c.push({type:`added`,text:u.join(``)});else if(l.length>0||u.length>0){let e=l.length+1,t=u.length+1,n=new Uint32Array(e*t);for(let e=l.length-1;e>=0;--e)for(let r=u.length-1;r>=0;--r)l[e]===u[r]?n[e*t+r]=n[(e+1)*t+r+1]+1:n[e*t+r]=Math.max(n[(e+1)*t+r],n[e*t+r+1]);let r=0,i=0;for(;r<l.length&&i<u.length;)l[r]===u[i]?(c.push({type:`equal`,text:l[r]}),r+=1,i+=1):n[(r+1)*t+i]>=n[r*t+i+1]?(c.push({type:`removed`,text:l[r]}),r+=1):(c.push({type:`added`,text:u[i]}),i+=1);for(;r<l.length;)c.push({type:`removed`,text:l[r++]});for(;i<u.length;)c.push({type:`added`,text:u[i++]})}a<n.length-1&&c.push({type:`equal`,text:n.slice(a+1).join(``)});let f=v(c),p=y(f,`added`),m=y(f,`removed`);return{segments:f,addedCount:p,removedCount:m,hasChanges:p>0||m>0,truncatedFallback:d}}function x(){try{if(typeof window>`u`||!window.localStorage)return[];let e=window.localStorage.getItem(a);return e?h(JSON.parse(e)):[]}catch{return[]}}function S(e){try{if(typeof window>`u`||!window.localStorage)return;window.localStorage.setItem(a,JSON.stringify(e))}catch{}}async function C(e){let t=u();if(t?.clipboard?.writeText)try{return await t.clipboard.writeText(e),!0}catch{}if(typeof navigator<`u`&&navigator.clipboard?.writeText)try{return await navigator.clipboard.writeText(e),!0}catch{}return!1}function w(e){if(typeof document>`u`||typeof URL>`u`)return;let t=e.map(e=>`[${function(e){return new Date(e).toLocaleString(void 0,{month:`short`,day:`numeric`,hour:`numeric`,minute:`2-digit`})}(e.createdAt)}]${e.appName?` (${e.appName})`:``}
${e.formattedText}`).join(`

---

`),n=new Blob([t],{type:`text/plain;charset=utf-8`}),r=URL.createObjectURL(n),i=document.createElement(`a`);i.href=r,i.download=`open-flow-history-${new Date().toISOString().slice(0,10)}.txt`,document.body.appendChild(i),i.click(),document.body.removeChild(i),window.setTimeout(()=>URL.revokeObjectURL(r),1e3)}function T({items:e,hotkeyLabel:t=`Ctrl + Option`,initialSelectedId:n,onCopy:a,onDelete:o,onClearAll:s,onExport:c,className:l}={}){let[d,f]=r.useState(()=>x()),p=r.useMemo(()=>e?h(e):d,[e,d]),[_,v]=r.useState(``),[y,T]=r.useState(`all`),[D,O]=r.useState(n??null),[k,A]=r.useState(null),j=r.useRef(null);r.useEffect(()=>{if(e)return;let t=!1,n=u();(async()=>{try{let e=null;if(e=typeof n?.invoke==`function`?await n.invoke(`transcripts:list`):typeof n?.transcripts?.list==`function`?await n.transcripts.list():typeof n?.history?.list==`function`?await n.history.list():x(),!t){let t=h(e);f(t)}}catch{}})();let r=n?.events?.onTranscriptCreated?.(e=>{let n=m(e);n&&!t&&f(e=>{let t=[n,...e.filter(e=>e.id!==n.id)];return S(t),t})});return()=>{t=!0,typeof r==`function`&&r(),j.current!==null&&window.clearTimeout(j.current)}},[e]);let M=r.useMemo(()=>{let e=new Set;for(let t of p)t.appName&&e.add(t.appName);return Array.from(e).sort((e,t)=>e.localeCompare(t))},[p]),N=r.useMemo(()=>{let e=_.trim().toLowerCase();return p.filter(t=>y!==`all`&&t.appName!==y?!1:!e||t.formattedText.toLowerCase().includes(e)||t.rawText.toLowerCase().includes(e)||(t.appName?.toLowerCase().includes(e)??!1))},[p,y,_]),P=r.useCallback(async e=>{a?await a(e.formattedText,e,`formatted`):await C(e.formattedText),A(e.id),j.current!==null&&window.clearTimeout(j.current),j.current=window.setTimeout(()=>A(null),1600)},[a]),F=r.useCallback(async t=>{if(o)await o(t);else{let e=u();typeof e?.invoke==`function`?await e.invoke(`transcripts:delete`,t).catch(()=>void 0):typeof e?.transcripts?.delete==`function`&&await e.transcripts.delete(t).catch(()=>void 0)}e||f(e=>{let n=e.filter(e=>e.id!==t);return S(n),n})},[e,o]),I=r.useCallback(async()=>{if(s)await s();else{let e=u();typeof e?.invoke==`function`?await e.invoke(`transcripts:clear`).catch(()=>void 0):typeof e?.transcripts?.clear==`function`&&await e.transcripts.clear().catch(()=>void 0)}e||(f([]),S([]))},[e,s]),L=r.useCallback(async()=>{c?await c(`txt`,N):w(N)},[N,c]);return i.jsxs(`div`,{className:`akai-hist-root${l?` ${l}`:``}`,children:[i.jsx(`style`,{children:E}),i.jsxs(`header`,{className:`akai-hist-header`,children:[i.jsxs(`div`,{children:[i.jsx(`h2`,{className:`akai-hist-title`,children:`History`}),i.jsx(`p`,{className:`akai-hist-subtitle`,children:`Everything you said, cleaned up and ready to copy.`})]}),i.jsxs(`div`,{className:`akai-hist-header-actions`,children:[i.jsx(`button`,{type:`button`,className:`akai-hist-btn-outline`,disabled:N.length===0,onClick:()=>void L(),children:`Export`}),p.length>0?i.jsx(`button`,{type:`button`,className:`akai-hist-btn-subtle`,onClick:()=>void I(),children:`Clear all`}):null]})]}),i.jsxs(`div`,{className:`akai-hist-toolbar`,children:[i.jsx(`input`,{type:`search`,className:`akai-hist-search`,"aria-label":`Search transcription history`,placeholder:`Search what you said…`,value:_,onChange:e=>v(e.target.value)}),i.jsxs(`select`,{className:`akai-hist-select`,"aria-label":`Filter by application`,value:y,onChange:e=>T(e.target.value),children:[i.jsx(`option`,{value:`all`,children:`All apps`}),M.map(e=>i.jsx(`option`,{value:e,children:e},e))]})]}),N.length===0?i.jsxs(`section`,{className:`akai-hist-empty`,children:[i.jsx(`p`,{className:`akai-hist-empty-title`,children:_.trim()||y!==`all`?`No matching transcripts`:`No history yet`}),i.jsxs(`p`,{className:`akai-hist-empty-sub`,children:[`Hold `,i.jsx(`strong`,{children:t}),` anywhere to speak — your cleaned transcripts appear here.`]})]}):i.jsx(`ul`,{className:`akai-hist-list`,"aria-label":`Dictation entries`,children:N.map(e=>{let t=D===e.id,n=t?b(e.rawText,e.formattedText):null;return i.jsxs(`li`,{className:`akai-hist-card`,children:[i.jsxs(`div`,{className:`akai-hist-card-top`,children:[i.jsxs(`div`,{className:`akai-hist-row-meta`,children:[i.jsx(`span`,{children:g(e.createdAt)}),e.appName?i.jsx(`span`,{className:`akai-hist-app-pill`,children:e.appName}):null]}),i.jsxs(`div`,{className:`akai-hist-detail-actions`,children:[i.jsx(`button`,{type:`button`,className:`akai-hist-btn-mint`,"aria-label":`Copy transcript`,onClick:()=>void P(e),children:k===e.id?`Copied ✓`:`Copy`}),i.jsx(`button`,{type:`button`,className:`akai-hist-btn-subtle`,"aria-label":`Delete transcript`,onClick:()=>void F(e.id),children:`Delete`})]})]}),t&&n&&n.hasChanges?i.jsx(`p`,{className:`akai-hist-text`,children:n.segments.map((e,t)=>e.type===`removed`?i.jsx(`del`,{className:`akai-hist-del`,children:e.text},t):e.type===`added`?i.jsx(`ins`,{className:`akai-hist-ins`,children:e.text},t):i.jsx(r.Fragment,{children:e.text},t))}):i.jsx(`p`,{className:`akai-hist-text`,children:e.formattedText}),e.hasCleanupChanges?i.jsx(`button`,{type:`button`,className:`akai-hist-toggle-diff`,onClick:()=>O(t=>t===e.id?null:e.id),children:t?`Hide changes`:`Show what Open Flow cleaned up`}):null,e.audioUrl?i.jsx(`audio`,{className:`akai-hist-audio`,controls:!0,src:e.audioUrl}):null]},e.id)})})]})}var E=`
.akai-hist-root {
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: #f4f4f2;
  font-family: 'Geist', -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
}

.akai-hist-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.akai-hist-title {
  margin: 0;
  font-size: 22px;
  font-weight: 500;
  letter-spacing: -0.025em;
  color: #ffffff;
}

.akai-hist-subtitle {
  margin: 4px 0 0;
  font-size: 13.5px;
  color: rgba(244, 244, 242, 0.58);
}

.akai-hist-header-actions {
  display: inline-flex;
  gap: 8px;
}

.akai-hist-toolbar {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.akai-hist-search {
  flex: 1 1 220px;
  min-width: 0;
  height: 38px;
  padding: 0 12px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #141413;
  color: #ffffff;
  font-size: 13.5px;
  outline: none;
}

.akai-hist-search:focus,
.akai-hist-select:focus {
  border-color: #c2eae0;
  box-shadow: 0 0 0 3px rgba(194, 234, 224, 0.12);
}

.akai-hist-select {
  height: 38px;
  padding: 0 12px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #141413;
  color: #f4f4f2;
  font-size: 13px;
  outline: none;
}

.akai-hist-btn-mint {
  height: 34px;
  padding: 0 14px;
  border-radius: 8px;
  border: none;
  background: #c2eae0;
  color: #090802;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.akai-hist-btn-outline {
  height: 34px;
  padding: 0 14px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: #141413;
  color: #f4f4f2;
  font-size: 13px;
  cursor: pointer;
}

.akai-hist-btn-outline:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.akai-hist-btn-subtle {
  height: 34px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  background: transparent;
  color: rgba(244, 244, 242, 0.6);
  font-size: 12.5px;
  cursor: pointer;
}

.akai-hist-btn-subtle:hover {
  color: #ffffff;
  border-color: rgba(255, 255, 255, 0.22);
}

.akai-hist-empty {
  padding: 40px 24px;
  border-radius: 16px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.07);
  text-align: center;
}

.akai-hist-empty-title {
  margin: 0;
  font-size: 16px;
  font-weight: 500;
  color: #ffffff;
}

.akai-hist-empty-sub {
  margin: 6px 0 0;
  font-size: 13.5px;
  color: rgba(244, 244, 242, 0.54);
}

.akai-hist-layout {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}

@media (max-width: 780px) {
  .akai-hist-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

.akai-hist-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.akai-hist-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 18px;
  border-radius: 14px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.akai-hist-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.akai-hist-row {
  border-radius: 12px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.akai-hist-row.is-active {
  border-color: rgba(194, 234, 224, 0.45);
  background: rgba(194, 234, 224, 0.07);
}

.akai-hist-row-btn {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px;
  border: none;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.akai-hist-row-text {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.4;
  color: #ffffff;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.akai-hist-row-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  color: rgba(244, 244, 242, 0.48);
}

.akai-hist-app-pill {
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(194, 234, 224, 0.12);
  color: #c2eae0;
  font-size: 11px;
}

.akai-hist-detail {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 20px;
  border-radius: 16px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.akai-hist-detail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.akai-hist-detail-meta {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: rgba(244, 244, 242, 0.55);
}

.akai-hist-detail-actions {
  display: inline-flex;
  gap: 8px;
}

.akai-hist-reader {
  padding: 16px;
  border-radius: 12px;
  background: #090802;
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.akai-hist-text {
  margin: 0;
  font-size: 15px;
  line-height: 1.65;
  color: #ffffff;
  white-space: pre-wrap;
}

.akai-hist-del {
  background: rgba(255, 107, 107, 0.16);
  color: #ff9c9c;
  padding: 0 3px;
  border-radius: 4px;
}

.akai-hist-ins {
  text-decoration: none;
  background: rgba(194, 234, 224, 0.18);
  color: #c2eae0;
  padding: 0 3px;
  border-radius: 4px;
}

.akai-hist-toggle-diff {
  align-self: flex-start;
  padding: 0;
  border: none;
  background: transparent;
  color: rgba(194, 234, 224, 0.8);
  font-size: 12.5px;
  cursor: pointer;
}

.akai-hist-toggle-diff:hover {
  color: #c2eae0;
}

.akai-hist-audio {
  width: 100%;
  height: 36px;
}
`;export{T as HistoryView,T as default};