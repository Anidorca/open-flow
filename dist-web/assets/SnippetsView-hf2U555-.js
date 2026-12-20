import{a as e,o as t,r as n,t as r}from"./index-BJUSbXe8.js";var i=t(e(),1),a=r(),o=`open-flow:snippets:v1`,s=new Set([`exact`,`prefix`,`contains`]),c=[{trigger:`my LinkedIn`,expansion:`https://www.linkedin.com/in/your-name/`,matchMode:`exact`},{trigger:`intro email`,expansion:`Hey! Thanks for connecting — would love to find 20 minutes to chat later this week.`,matchMode:`exact`},{trigger:`my calendar`,expansion:`https://cal.com/your-name`,matchMode:`contains`}];function l(e){return typeof e==`object`&&!!e}function u(e){return e.replace(/^[\s\u200B-\u200D\uFEFF]+|[\s\u200B-\u200D\uFEFF]+$/g,``)}function d(e){return e.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,` `).replace(/\s+/g,` `).trim()}function f(){return typeof crypto<`u`&&typeof crypto.randomUUID==`function`?crypto.randomUUID():`snip-${Date.now()}-${Math.random().toString(36).slice(2,9)}`}function p(e){if(!l(e))return null;let t=u(typeof e.trigger==`string`?e.trigger:typeof e.phrase==`string`?e.phrase:``),n=typeof e.expansion==`string`?e.expansion:typeof e.content==`string`?e.content:typeof e.replacement==`string`?e.replacement:``;if(!t||n.trim().length===0)return null;let r=typeof e.matchMode==`string`&&s.has(e.matchMode)?e.matchMode:`exact`,i=Date.now();return{id:typeof e.id==`string`&&e.id.trim()?e.id:f(),trigger:t,expansion:n,description:typeof e.description==`string`?u(e.description):``,aliases:Array.isArray(e.aliases)?e.aliases.filter(e=>typeof e==`string`&&e.trim().length>0):[],matchMode:r,enabled:typeof e.enabled!=`boolean`||e.enabled,usageCount:typeof e.usageCount==`number`&&Number.isFinite(e.usageCount)?e.usageCount:0,createdAt:typeof e.createdAt==`number`&&Number.isFinite(e.createdAt)?e.createdAt:i,updatedAt:typeof e.updatedAt==`number`&&Number.isFinite(e.updatedAt)?e.updatedAt:i}}function m(){try{if(typeof window>`u`||!window.localStorage)return[];let e=window.localStorage.getItem(o);if(!e)return[];let t=JSON.parse(e);return Array.isArray(t)?t.map(p).filter(e=>e!==null):[]}catch{return[]}}function h(e){try{if(typeof window>`u`||!window.localStorage)return;window.localStorage.setItem(o,JSON.stringify(e))}catch{}}function g(e){let t=Date.now();return{id:f(),trigger:e.trigger,expansion:e.expansion,description:e.description??``,aliases:e.aliases??[],matchMode:e.matchMode??`exact`,enabled:e.enabled??!0,usageCount:0,createdAt:t,updatedAt:t}}function _(){let e=typeof window<`u`?window:void 0,t=e?[e.openflow,e.openFlow,e.electronAPI,e.api].filter(l):[];for(let e of t){if(typeof e.invoke==`function`){let t=e.invoke;return{list:async()=>{let e=await t(n.SNIPPETS_LIST);return Array.isArray(e)?e.map(p).filter(e=>e!==null):[]},add:async e=>p(await t(n.SNIPPETS_ADD,e))??g(e),update:async(e,r)=>p(await t(n.SNIPPETS_UPDATE,e))??{...r,...e,updatedAt:Date.now()},remove:async e=>{let r=await t(n.SNIPPETS_DELETE,e);return typeof r!=`boolean`||r}}}if(l(e.snippets)&&typeof e.snippets.list==`function`){let t=e.snippets;return{list:async()=>{let e=await t.list();return Array.isArray(e)?e.map(p).filter(e=>e!==null):[]},add:async e=>typeof t.add==`function`?p(await t.add(e))??g(e):g(e),update:async(e,n)=>typeof t.update==`function`?p(await t.update(e))??{...n,...e,updatedAt:Date.now()}:{...n,...e,updatedAt:Date.now()},remove:async e=>{let n=typeof t.delete==`function`?t.delete:typeof t.remove==`function`?t.remove:null;if(!n)return!0;let r=await n(e);return typeof r!=`boolean`||r}}}}return{list:async()=>m(),add:async e=>{let t=g(e);return h([t,...m()]),t},update:async(e,t)=>{let n={...t,...e,updatedAt:Date.now()};return h(m().map(e=>e.id===t.id?n:e)),n},remove:async e=>{let t=m(),n=t.filter(t=>t.id!==e);return h(n),n.length!==t.length}}}function v(e,t){let n=d(e);if(!n)return null;for(let r of t){if(!r.enabled)continue;let t=[r.trigger,...r.aliases];for(let i of t){let t=d(i);if(t){if(r.matchMode===`exact`&&n===t)return{snippet:r,matchedPhrase:i,expandedText:r.expansion};if(r.matchMode===`prefix`&&(n===t||n.startsWith(`${t} `))){let n=t.split(` `).map(e=>e.replace(/[.*+?^${}()|[\]\\]/g,`\\$&`)).join(`[\\s\\p{P}]+`),a=RegExp(`^[\\s\\p{P}]*${n}(?:[\\s\\p{P}]+(.*))?$`,`iu`).exec(e)?.[1]?.trim()??``;return{snippet:r,matchedPhrase:i,expandedText:a?`${r.expansion} ${a}`:r.expansion}}if(r.matchMode===`contains`&&` ${n} `.includes(` ${t} `)){let t=i.replace(/[.*+?^${}()|[\]\\]/g,`\\$&`),n=/^[\p{L}\p{N}_]/u.test(i),a=/[\p{L}\p{N}_]$/u.test(i),o=`${n?`(?<![\\p{L}\\p{N}_])`:``}${t}${a?`(?![\\p{L}\\p{N}_])`:``}`,s=new RegExp(o,`giu`);return{snippet:r,matchedPhrase:i,expandedText:s.test(e)?e.replace(s,()=>r.expansion):r.expansion}}}}}return null}async function y(e){if(typeof navigator<`u`&&navigator.clipboard?.writeText)try{await navigator.clipboard.writeText(e)}catch{}}function b({entries:e,initialEntries:t,onLoad:n,onAdd:r,onUpdate:o,onDelete:s,addSnippetRequest:l,onAddSnippetRequestHandled:d,className:f}={}){let p=i.useId(),[b,S]=i.useState(()=>t?[...t]:m()),C=e??b,[w,T]=i.useState(``),[E,D]=i.useState(!1),[O,k]=i.useState(``),[A,j]=i.useState(null),M=i.useRef(null),[N,P]=i.useState(!1),[F,I]=i.useState(null),[L,R]=i.useState(``),[z,B]=i.useState(``),[V,H]=i.useState(`exact`),[U,W]=i.useState(``);i.useEffect(()=>{if(e||t)return;let r=!1;return(async()=>{try{let e=n?await n():await _().list();!r&&Array.isArray(e)&&S(e)}catch{}})(),()=>{r=!0,M.current!==null&&window.clearTimeout(M.current)}},[e,t,n]),i.useEffect(()=>{l&&(I(null),R(l.trigger??``),B(l.expansion??``),H(l.matchMode??`exact`),W(``),P(!0),d?.())},[l,d]);let G=i.useMemo(()=>{let e=w.trim().toLowerCase();return e?C.filter(t=>t.trigger.toLowerCase().includes(e)||t.expansion.toLowerCase().includes(e)):C},[C,w]),K=i.useMemo(()=>O.trim()?v(O,C):null,[C,O]),q=i.useCallback(async t=>{let n=r?await r(t)??g(t):await _().add(t);e||S(e=>{let t=[n,...e];return h(t),t})},[e,r]),J=i.useCallback(()=>{I(null),R(``),B(``),H(`exact`),W(``),P(!0)},[]),Y=i.useCallback(e=>{I(e),R(e.trigger),B(e.expansion),H(e.matchMode),W(``),P(!0)},[]),X=i.useCallback(async t=>{t.preventDefault();let n=u(L),r=z.trim();if(!n)W(`Enter a short phrase to say.`);else if(!r)W(`Enter the text Open Flow should type.`);else{if(F){let t={id:F.id,trigger:n,expansion:r,matchMode:V},i=o?await o(t)??{...F,...t,updatedAt:Date.now()}:await _().update(t,F);e||S(e=>{let t=e.map(e=>e.id===F.id?i:e);return h(t),t})}else await q({trigger:n,expansion:r,matchMode:V,enabled:!0,aliases:[],description:``});P(!1)}},[e,q,F,z,V,o,L]),Z=i.useCallback(async t=>{let n={id:t.id,enabled:!t.enabled},r=o?await o(n)??{...t,enabled:!t.enabled,updatedAt:Date.now()}:await _().update(n,t);e||S(e=>{let n=e.map(e=>e.id===t.id?r:e);return h(n),n})},[e,o]),Q=i.useCallback(async t=>{s?await s(t):await _().remove(t),e||S(e=>{let n=e.filter(e=>e.id!==t);return h(n),n})},[e,s]),$=i.useCallback(async e=>{await y(e.expansion),j(e.id),M.current!==null&&window.clearTimeout(M.current),M.current=window.setTimeout(()=>j(null),1500)},[]);return a.jsxs(`div`,{className:`akai-snip-root${f?` ${f}`:``}`,children:[a.jsx(`style`,{children:x}),a.jsxs(`header`,{className:`akai-snip-header`,children:[a.jsxs(`div`,{children:[a.jsx(`h2`,{className:`akai-snip-title`,children:`Snippets`}),a.jsx(`p`,{className:`akai-snip-subtitle`,children:`Say a short shortcut phrase → Open Flow types the full text for you.`})]}),a.jsxs(`div`,{className:`akai-snip-header-actions`,children:[a.jsx(`button`,{type:`button`,className:`akai-snip-btn-outline${E?` is-active`:``}`,onClick:()=>D(e=>!e),children:`Test trigger`}),a.jsx(`button`,{type:`button`,className:`akai-snip-btn-mint`,"data-testid":`snippets-add-new-button`,onClick:J,children:`+ New snippet`})]})]}),E?a.jsxs(`section`,{className:`akai-snip-tester`,"aria-label":`Snippet trigger simulator`,children:[a.jsx(`input`,{type:`text`,className:`akai-snip-input`,"aria-label":`Test a spoken phrase`,placeholder:`Type a spoken phrase to test your snippets…`,value:O,onChange:e=>k(e.target.value)}),O.trim()?K?a.jsxs(`div`,{className:`akai-snip-test-match`,children:[a.jsxs(`span`,{className:`akai-snip-test-badge`,children:[`Matched “`,K.matchedPhrase,`”`]}),a.jsx(`p`,{className:`akai-snip-test-out`,children:K.expandedText})]}):a.jsx(`p`,{className:`akai-snip-test-miss`,children:`No active snippet matched that phrase.`}):null]}):null,C.length>0?a.jsx(`input`,{type:`search`,className:`akai-snip-input`,"aria-label":`Search snippets`,placeholder:`Search ${C.length} ${C.length===1?`snippet`:`snippets`}…`,value:w,onChange:e=>T(e.target.value)}):null,G.length===0?a.jsxs(`section`,{className:`akai-snip-empty`,children:[a.jsx(`p`,{className:`akai-snip-empty-title`,children:w.trim()?`No matching snippets`:`No snippets yet`}),a.jsx(`p`,{className:`akai-snip-empty-sub`,children:`Great for links, email intros, or addresses you type all the time.`}),w.trim()?null:a.jsx(`div`,{className:`akai-snip-starters`,children:c.map(e=>a.jsxs(`button`,{type:`button`,className:`akai-snip-starter-chip`,onClick:()=>void q({trigger:e.trigger,expansion:e.expansion,matchMode:e.matchMode,enabled:!0,aliases:[],description:``}),children:[`+ “`,e.trigger,`”`]},e.trigger))})]}):a.jsx(`ul`,{className:`akai-snip-list`,"aria-label":`Voice snippets`,children:G.map(e=>a.jsxs(`li`,{className:`akai-snip-row${e.enabled?``:` is-paused`}`,children:[a.jsxs(`div`,{className:`akai-snip-row-main`,children:[a.jsxs(`div`,{className:`akai-snip-trigger-line`,children:[a.jsxs(`span`,{className:`akai-snip-trigger-pill`,children:[`“`,e.trigger,`”`]}),a.jsx(`span`,{className:`akai-snip-arrow`,"aria-hidden":`true`,children:`→`})]}),a.jsx(`p`,{className:`akai-snip-expansion`,children:e.expansion})]}),a.jsxs(`div`,{className:`akai-snip-row-actions`,children:[a.jsx(`button`,{type:`button`,className:`akai-snip-icon-btn`,"aria-label":`Copy expansion for ${e.trigger}`,onClick:()=>void $(e),children:A===e.id?`Copied ✓`:`Copy`}),a.jsx(`button`,{type:`button`,role:`switch`,"aria-label":`${e.enabled?`Pause`:`Activate`} ${e.trigger}`,"aria-checked":e.enabled,className:`akai-snip-switch${e.enabled?` is-on`:``}`,onClick:()=>void Z(e),children:a.jsx(`span`,{className:`akai-snip-switch-thumb`})}),a.jsx(`button`,{type:`button`,className:`akai-snip-icon-btn`,"aria-label":`Edit ${e.trigger}`,onClick:()=>Y(e),children:`Edit`}),a.jsx(`button`,{type:`button`,className:`akai-snip-icon-btn is-danger`,"aria-label":`Delete ${e.trigger}`,onClick:()=>void Q(e.id),children:`×`})]})]},e.id))}),N?a.jsx(`div`,{className:`akai-snip-backdrop`,role:`presentation`,onClick:e=>{e.target===e.currentTarget&&P(!1)},children:a.jsxs(`div`,{className:`akai-snip-modal`,role:`dialog`,"aria-modal":`true`,"aria-labelledby":`${p}-modal-title`,children:[a.jsxs(`div`,{className:`akai-snip-modal-head`,children:[a.jsx(`h3`,{id:`${p}-modal-title`,className:`akai-snip-modal-title`,children:F?`Edit snippet`:`New snippet`}),a.jsx(`button`,{type:`button`,className:`akai-snip-icon-btn`,"aria-label":`Close modal`,onClick:()=>P(!1),children:`×`})]}),a.jsxs(`form`,{className:`akai-snip-modal-form`,onSubmit:e=>void X(e),children:[a.jsxs(`label`,{className:`akai-snip-field`,children:[a.jsx(`span`,{children:`When I say`}),a.jsx(`input`,{type:`text`,className:`akai-snip-input`,placeholder:`e.g. "my calendar"`,value:L,onChange:e=>{W(``),R(e.target.value)}})]}),a.jsxs(`label`,{className:`akai-snip-field`,children:[a.jsx(`span`,{children:`Type this instead`}),a.jsx(`textarea`,{rows:3,className:`akai-snip-textarea`,placeholder:`https://cal.com/your-name`,value:z,onChange:e=>{W(``),B(e.target.value)}})]}),a.jsxs(`label`,{className:`akai-snip-field`,children:[a.jsx(`span`,{children:`Match when`}),a.jsxs(`select`,{className:`akai-snip-input`,value:V,onChange:e=>H(e.target.value),children:[a.jsx(`option`,{value:`exact`,children:`I say only this phrase`}),a.jsx(`option`,{value:`prefix`,children:`I start my sentence with this phrase`}),a.jsx(`option`,{value:`contains`,children:`This phrase appears anywhere`})]})]}),U?a.jsx(`p`,{className:`akai-snip-error`,role:`alert`,children:U}):null,a.jsxs(`div`,{className:`akai-snip-modal-foot`,children:[a.jsx(`button`,{type:`button`,className:`akai-snip-btn-outline`,onClick:()=>P(!1),children:`Cancel`}),a.jsx(`button`,{type:`submit`,className:`akai-snip-btn-mint`,"data-testid":`add-snippet-submit-button`,children:F?`Save`:`Add snippet`})]})]})]})}):null]})}var x=`
.akai-snip-root {
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: #f4f4f2;
  font-family: 'Geist', -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
}

.akai-snip-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.akai-snip-title {
  margin: 0;
  font-size: 22px;
  font-weight: 500;
  letter-spacing: -0.025em;
  color: #ffffff;
}

.akai-snip-subtitle {
  margin: 4px 0 0;
  font-size: 13.5px;
  color: rgba(244, 244, 242, 0.58);
}

.akai-snip-header-actions {
  display: inline-flex;
  gap: 8px;
}

.akai-snip-btn-mint {
  height: 36px;
  padding: 0 15px;
  border-radius: 9px;
  border: none;
  background: #c2eae0;
  color: #090802;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
}

.akai-snip-btn-outline {
  height: 36px;
  padding: 0 14px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: #141413;
  color: #f4f4f2;
  font-size: 13px;
  cursor: pointer;
}

.akai-snip-btn-outline.is-active {
  border-color: rgba(194, 234, 224, 0.5);
  color: #c2eae0;
}

.akai-snip-input {
  width: 100%;
  height: 38px;
  padding: 0 12px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.11);
  background: #090802;
  color: #ffffff;
  font-size: 13.5px;
  outline: none;
}

.akai-snip-textarea {
  width: 100%;
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.11);
  background: #090802;
  color: #ffffff;
  font-family: inherit;
  font-size: 13.5px;
  resize: vertical;
  outline: none;
}

.akai-snip-input:focus,
.akai-snip-textarea:focus {
  border-color: #c2eae0;
  box-shadow: 0 0 0 3px rgba(194, 234, 224, 0.12);
}

.akai-snip-tester {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 14px;
  background: #141413;
  border: 1px solid rgba(194, 234, 224, 0.25);
}

.akai-snip-test-match {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.akai-snip-test-badge {
  align-self: flex-start;
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(194, 234, 224, 0.15);
  color: #c2eae0;
  font-size: 11.5px;
  font-weight: 600;
}

.akai-snip-test-out {
  margin: 0;
  font-size: 14px;
  color: #ffffff;
}

.akai-snip-test-miss {
  margin: 0;
  font-size: 13px;
  color: rgba(244, 244, 242, 0.55);
}

.akai-snip-empty {
  padding: 36px 20px;
  border-radius: 16px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.07);
  text-align: center;
}

.akai-snip-empty-title {
  margin: 0;
  font-size: 15.5px;
  font-weight: 500;
  color: #ffffff;
}

.akai-snip-empty-sub {
  margin: 6px 0 0;
  font-size: 13px;
  color: rgba(244, 244, 242, 0.54);
}

.akai-snip-starters {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 16px;
}

.akai-snip-starter-chip {
  height: 30px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid rgba(194, 234, 224, 0.3);
  background: rgba(194, 234, 224, 0.08);
  color: #c2eae0;
  font-size: 12.5px;
  cursor: pointer;
}

.akai-snip-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.akai-snip-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 14px 16px;
  border-radius: 12px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.akai-snip-row.is-paused {
  opacity: 0.52;
}

.akai-snip-row-main {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  flex: 1;
}

.akai-snip-trigger-line {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.akai-snip-trigger-pill {
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(194, 234, 224, 0.13);
  border: 1px solid rgba(194, 234, 224, 0.35);
  color: #c2eae0;
  font-size: 12.5px;
  font-weight: 600;
}

.akai-snip-arrow {
  color: rgba(244, 244, 242, 0.4);
}

.akai-snip-expansion {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.45;
  color: rgba(244, 244, 242, 0.82);
  word-break: break-word;
}

.akai-snip-row-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.akai-snip-switch {
  position: relative;
  width: 36px;
  height: 20px;
  padding: 0;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.08);
  cursor: pointer;
}

.akai-snip-switch.is-on {
  background: #c2eae0;
  border-color: #c2eae0;
}

.akai-snip-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 999px;
  background: #ffffff;
  transition: transform 0.15s ease;
}

.akai-snip-switch.is-on .akai-snip-switch-thumb {
  transform: translateX(16px);
  background: #090802;
}

.akai-snip-icon-btn {
  height: 28px;
  padding: 0 9px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: transparent;
  color: rgba(244, 244, 242, 0.65);
  font-size: 12px;
  cursor: pointer;
}

.akai-snip-icon-btn:hover {
  color: #ffffff;
  border-color: rgba(255, 255, 255, 0.25);
}

.akai-snip-icon-btn.is-danger:hover {
  color: #ff6b6b;
  border-color: rgba(255, 107, 107, 0.35);
}

.akai-snip-backdrop {
  position: fixed;
  inset: 0;
  z-index: 90;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.72);
  backdrop-filter: blur(6px);
}

.akai-snip-modal {
  width: 100%;
  max-width: 440px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 22px;
  border-radius: 16px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.12);
}

.akai-snip-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.akai-snip-modal-title {
  margin: 0;
  font-size: 17px;
  font-weight: 550;
  color: #ffffff;
}

.akai-snip-modal-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.akai-snip-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12.5px;
  color: rgba(244, 244, 242, 0.7);
}

.akai-snip-error {
  margin: 0;
  font-size: 12.5px;
  color: #f5b961;
}

.akai-snip-modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 6px;
}
`;export{b as SnippetsView,b as default};