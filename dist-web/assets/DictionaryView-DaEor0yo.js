import{a as e,o as t,r as n,t as r}from"./index-BJUSbXe8.js";var i=t(e(),1),a=r(),o=`open-flow:dictionary:v1`,s=new Set([`general`,`name`,`technical`,`acronym`,`custom`]),c=[{phrase:`Open Flow`,category:`general`},{phrase:`Anthropic`,category:`name`},{phrase:`PostgreSQL`,replacement:`post gres`,category:`technical`}];function l(e){return typeof e==`object`&&!!e}function u(e){return e.replace(/^[\s\u200B-\u200D\uFEFF]+|[\s\u200B-\u200D\uFEFF]+$/g,``)}function d(){return typeof crypto<`u`&&typeof crypto.randomUUID==`function`?crypto.randomUUID():`dict-${Date.now()}-${Math.random().toString(36).slice(2,9)}`}function f(e){if(!l(e))return null;let t=u(typeof e.phrase==`string`?e.phrase:typeof e.word==`string`?e.word:typeof e.term==`string`?e.term:``);if(!t)return null;let n=typeof e.replacement==`string`?u(e.replacement):``,r=typeof e.category==`string`&&s.has(e.category)?e.category:`general`,i=Date.now();return{id:typeof e.id==`string`&&e.id.trim()?e.id:d(),phrase:t,replacement:n||null,aliases:Array.isArray(e.aliases)?e.aliases.filter(e=>typeof e==`string`&&e.trim().length>0):[],caseSensitive:typeof e.caseSensitive==`boolean`&&e.caseSensitive,enabled:typeof e.enabled!=`boolean`||e.enabled,category:r,usageCount:typeof e.usageCount==`number`&&Number.isFinite(e.usageCount)?e.usageCount:0,createdAt:typeof e.createdAt==`number`&&Number.isFinite(e.createdAt)?e.createdAt:i,updatedAt:typeof e.updatedAt==`number`&&Number.isFinite(e.updatedAt)?e.updatedAt:i}}function p(){try{if(typeof window>`u`||!window.localStorage)return[];let e=window.localStorage.getItem(o);if(!e)return[];let t=JSON.parse(e);return Array.isArray(t)?t.map(f).filter(e=>e!==null):[]}catch{return[]}}function m(e){try{if(typeof window>`u`||!window.localStorage)return;window.localStorage.setItem(o,JSON.stringify(e))}catch{}}function h(e){let t=Date.now();return{id:d(),phrase:e.phrase,replacement:e.replacement??null,aliases:e.aliases??[],caseSensitive:e.caseSensitive??!1,enabled:e.enabled??!0,category:e.category??`general`,usageCount:0,createdAt:t,updatedAt:t}}function g(){let e=typeof window<`u`?window:void 0,t=e?[e.openflow,e.openFlow,e.electronAPI,e.api].filter(l):[];for(let e of t){if(typeof e.invoke==`function`){let t=e.invoke;return{list:async()=>{let e=await t(n.DICTIONARY_LIST);return Array.isArray(e)?e.map(f).filter(e=>e!==null):[]},add:async e=>f(await t(n.DICTIONARY_ADD,e))??h(e),update:async(e,r)=>f(await t(n.DICTIONARY_UPDATE,e))??{...r,...e,updatedAt:Date.now()},remove:async e=>{let r=await t(n.DICTIONARY_DELETE,e);return typeof r!=`boolean`||r}}}if(l(e.dictionary)&&typeof e.dictionary.list==`function`){let t=e.dictionary;return{list:async()=>{let e=await t.list();return Array.isArray(e)?e.map(f).filter(e=>e!==null):[]},add:async e=>typeof t.add==`function`?f(await t.add(e))??h(e):h(e),update:async(e,n)=>typeof t.update==`function`?f(await t.update(e))??{...n,...e,updatedAt:Date.now()}:{...n,...e,updatedAt:Date.now()},remove:async e=>{let n=typeof t.delete==`function`?t.delete:typeof t.remove==`function`?t.remove:null;if(!n)return!0;let r=await n(e);return typeof r!=`boolean`||r}}}}return{list:async()=>p(),add:async e=>{let t=h(e);return m([t,...p()]),t},update:async(e,t)=>{let n={...t,...e,updatedAt:Date.now()};return m(p().map(e=>e.id===t.id?n:e)),n},remove:async e=>{let t=p(),n=t.filter(t=>t.id!==e);return m(n),n.length!==t.length}}}function _(e,t,n,r){let i=u(t),a=i.toLowerCase();return e.some(e=>r&&e.id===r?!1:!e.caseSensitive||!n?e.phrase.toLowerCase()===a:e.phrase===i)}function v({entries:e,initialEntries:t,onLoad:n,onAdd:r,onUpdate:o,onDelete:s,addWordRequest:l,onAddWordRequestHandled:d,className:f}={}){let v=i.useId(),[b,x]=i.useState(()=>t?[...t]:p()),S=e??b,[C,w]=i.useState(``),[T,E]=i.useState(``),[D,O]=i.useState(``),[k,A]=i.useState(``),[j,M]=i.useState(!1),[N,P]=i.useState(null),[F,I]=i.useState(``),[L,R]=i.useState(``),[z,B]=i.useState(!1),[V,H]=i.useState(``);i.useEffect(()=>{if(e||t)return;let r=!1;return(async()=>{try{let e=n?await n():await g().list();!r&&Array.isArray(e)&&x(e)}catch{}})(),()=>{r=!0}},[e,t,n]),i.useEffect(()=>{l&&(P(null),I(l.phrase??``),R(l.replacement??``),B(!1),H(``),M(!0),d?.())},[l,d]);let U=i.useMemo(()=>{let e=C.trim().toLowerCase();return e?S.filter(t=>t.phrase.toLowerCase().includes(e)||(t.replacement?.toLowerCase().includes(e)??!1)):S},[S,C]),W=i.useCallback(async t=>{let n=r?await r(t)??h(t):await g().add(t);e||x(e=>{let t=[n,...e];return m(t),t})},[e,r]),G=i.useCallback(async e=>{e.preventDefault();let t=u(T);t&&(_(S,t,!1)?A(`"${t}" already exists in your dictionary.`):(A(``),await W({phrase:t,replacement:u(D)||null,aliases:[],caseSensitive:!1,enabled:!0,category:`general`}),E(``),O(``)))},[W,S,D,T]),K=i.useCallback(()=>{P(null),I(``),R(``),B(!1),H(``),M(!0)},[]),q=i.useCallback(e=>{P(e),I(e.phrase),R(e.replacement??``),B(e.caseSensitive),H(``),M(!0)},[]),J=i.useCallback(async t=>{t.preventDefault();let n=u(F);if(!n){H(`Enter a word or name.`);return}if(_(S,n,z,N?.id??null)){H(`"${n}" already exists in your dictionary.`);return}let r=u(L)||null;if(N){let t={id:N.id,phrase:n,replacement:r,caseSensitive:z},i=o?await o(t)??{...N,...t,updatedAt:Date.now()}:await g().update(t,N);e||x(e=>{let t=e.map(e=>e.id===N.id?i:e);return m(t),t})}else await W({phrase:n,replacement:r,aliases:[],caseSensitive:z,enabled:!0,category:`general`});M(!1)},[e,W,N,S,z,F,L,o]),Y=i.useCallback(async t=>{let n={id:t.id,enabled:!t.enabled},r=o?await o(n)??{...t,enabled:!t.enabled,updatedAt:Date.now()}:await g().update(n,t);e||x(e=>{let n=e.map(e=>e.id===t.id?r:e);return m(n),n})},[e,o]),X=i.useCallback(async t=>{s?await s(t):await g().remove(t),e||x(e=>{let n=e.filter(e=>e.id!==t);return m(n),n})},[e,s]);return a.jsxs(`div`,{className:`akai-dict-root${f?` ${f}`:``}`,children:[a.jsx(`style`,{children:y}),a.jsxs(`header`,{className:`akai-dict-header`,children:[a.jsxs(`div`,{children:[a.jsx(`h2`,{className:`akai-dict-title`,children:`Dictionary`}),a.jsx(`p`,{className:`akai-dict-subtitle`,children:`Teach Open Flow names and special words so it always spells them right.`})]}),a.jsx(`button`,{type:`button`,className:`akai-dict-btn-mint`,"data-testid":`dictionary-add-new-button`,onClick:K,children:`+ Add word`})]}),a.jsxs(`form`,{className:`akai-dict-quickbar`,onSubmit:e=>void G(e),children:[a.jsx(`input`,{type:`text`,className:`akai-dict-input`,"aria-label":`Quick add word or phrase`,placeholder:`Word to spell right (e.g. Anid, Orca)`,value:T,onChange:e=>{A(``),E(e.target.value)}}),a.jsx(`input`,{type:`text`,className:`akai-dict-input`,"aria-label":`Quick add spoken or misspelled form`,placeholder:`If misheard as… (optional)`,value:D,onChange:e=>O(e.target.value)}),a.jsx(`button`,{type:`submit`,className:`akai-dict-btn-outline`,children:`Add`})]}),k?a.jsx(`p`,{className:`akai-dict-error`,role:`alert`,children:k}):null,S.length>0?a.jsx(`input`,{type:`search`,className:`akai-dict-search`,"aria-label":`Search dictionary`,placeholder:`Search ${S.length} saved ${S.length===1?`word`:`words`}…`,value:C,onChange:e=>w(e.target.value)}):null,U.length===0?a.jsxs(`section`,{className:`akai-dict-empty`,children:[a.jsx(`p`,{className:`akai-dict-empty-title`,children:C.trim()?`No matching words`:`No custom words yet`}),a.jsx(`p`,{className:`akai-dict-empty-sub`,children:`Add names of people, companies, or words that get spelled wrong.`}),C.trim()?null:a.jsx(`div`,{className:`akai-dict-starters`,children:c.map(e=>a.jsxs(`button`,{type:`button`,className:`akai-dict-starter-chip`,onClick:()=>void W({phrase:e.phrase,replacement:e.replacement??null,category:e.category,caseSensitive:!1,enabled:!0,aliases:[]}),children:[`+ `,e.phrase]},e.phrase))})]}):a.jsx(`ul`,{className:`akai-dict-list`,"aria-label":`Dictionary entries`,children:U.map(e=>a.jsxs(`li`,{className:`akai-dict-row${e.enabled?``:` is-paused`}`,children:[a.jsxs(`div`,{className:`akai-dict-row-main`,children:[e.replacement?a.jsxs(`span`,{className:`akai-dict-pair`,children:[a.jsx(`span`,{className:`akai-dict-from`,children:e.replacement}),a.jsx(`span`,{className:`akai-dict-arrow`,"aria-hidden":`true`,children:`→`}),a.jsx(`strong`,{className:`akai-dict-word`,children:e.phrase})]}):a.jsx(`strong`,{className:`akai-dict-word`,children:e.phrase}),e.caseSensitive?a.jsx(`span`,{className:`akai-dict-tag`,children:`Exact case`}):null]}),a.jsxs(`div`,{className:`akai-dict-row-actions`,children:[a.jsx(`button`,{type:`button`,role:`switch`,"aria-label":`${e.enabled?`Disable`:`Enable`} ${e.phrase}`,"aria-checked":e.enabled,className:`akai-dict-switch${e.enabled?` is-on`:``}`,onClick:()=>void Y(e),children:a.jsx(`span`,{className:`akai-dict-switch-thumb`})}),a.jsx(`button`,{type:`button`,className:`akai-dict-icon-btn`,"aria-label":`Edit ${e.phrase}`,onClick:()=>q(e),children:`Edit`}),a.jsx(`button`,{type:`button`,className:`akai-dict-icon-btn is-danger`,"aria-label":`Delete ${e.phrase}`,onClick:()=>void X(e.id),children:`×`})]})]},e.id))}),j?a.jsx(`div`,{className:`akai-dict-backdrop`,role:`presentation`,onClick:e=>{e.target===e.currentTarget&&M(!1)},children:a.jsxs(`div`,{className:`akai-dict-modal`,role:`dialog`,"aria-modal":`true`,"aria-labelledby":`${v}-modal-title`,children:[a.jsxs(`div`,{className:`akai-dict-modal-head`,children:[a.jsx(`h3`,{id:`${v}-modal-title`,className:`akai-dict-modal-title`,children:N?`Edit word`:`Add word`}),a.jsx(`button`,{type:`button`,className:`akai-dict-icon-btn`,"aria-label":`Close modal`,onClick:()=>M(!1),children:`×`})]}),a.jsxs(`form`,{className:`akai-dict-modal-form`,onSubmit:e=>void J(e),children:[a.jsxs(`label`,{className:`akai-dict-field`,children:[a.jsx(`span`,{children:`Correct spelling`}),a.jsx(`input`,{type:`text`,className:`akai-dict-input`,"data-testid":`add-word-input`,placeholder:`e.g. Anid or PostgreSQL`,value:F,onChange:e=>{H(``),I(e.target.value)}})]}),a.jsxs(`label`,{className:`akai-dict-field`,children:[a.jsx(`span`,{children:`If misheard as (optional)`}),a.jsx(`input`,{type:`text`,className:`akai-dict-input`,placeholder:`e.g. post gres`,value:L,onChange:e=>R(e.target.value)})]}),a.jsxs(`label`,{className:`akai-dict-check-row`,children:[a.jsx(`input`,{type:`checkbox`,checked:z,onChange:e=>{H(``),B(e.target.checked)}}),a.jsx(`span`,{children:`Case-sensitive matching`})]}),V?a.jsx(`p`,{className:`akai-dict-error`,role:`alert`,children:V}):null,a.jsxs(`div`,{className:`akai-dict-modal-foot`,children:[a.jsx(`button`,{type:`button`,className:`akai-dict-btn-outline`,onClick:()=>M(!1),children:`Cancel`}),a.jsx(`button`,{type:`submit`,className:`akai-dict-btn-mint`,"data-testid":`add-word-submit-button`,children:N?`Save`:`Add word`})]})]})]})}):null]})}var y=`
.akai-dict-root {
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: #f4f4f2;
  font-family: 'Geist', -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
}

.akai-dict-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.akai-dict-title {
  margin: 0;
  font-size: 22px;
  font-weight: 500;
  letter-spacing: -0.025em;
  color: #ffffff;
}

.akai-dict-subtitle {
  margin: 4px 0 0;
  font-size: 13.5px;
  color: rgba(244, 244, 242, 0.58);
}

.akai-dict-quickbar {
  display: flex;
  gap: 8px;
  padding: 12px;
  border-radius: 14px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.08);
  flex-wrap: wrap;
}

.akai-dict-input,
.akai-dict-search {
  flex: 1 1 180px;
  min-width: 0;
  height: 38px;
  padding: 0 12px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.11);
  background: #090802;
  color: #ffffff;
  font-size: 13.5px;
  outline: none;
}

.akai-dict-input:focus,
.akai-dict-search:focus {
  border-color: #c2eae0;
  box-shadow: 0 0 0 3px rgba(194, 234, 224, 0.12);
}

.akai-dict-input::placeholder,
.akai-dict-search::placeholder {
  color: rgba(244, 244, 242, 0.35);
}

.akai-dict-btn-mint {
  height: 38px;
  padding: 0 16px;
  border-radius: 9px;
  border: none;
  background: #c2eae0;
  color: #090802;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.akai-dict-btn-outline {
  height: 38px;
  padding: 0 15px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.05);
  color: #f4f4f2;
  font-size: 13.5px;
  font-weight: 500;
  cursor: pointer;
}

.akai-dict-btn-outline:hover {
  border-color: rgba(194, 234, 224, 0.45);
  color: #c2eae0;
}

.akai-dict-error {
  margin: 0;
  font-size: 12.5px;
  color: #f5b961;
}

.akai-dict-empty {
  padding: 36px 20px;
  border-radius: 16px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.07);
  text-align: center;
}

.akai-dict-empty-title {
  margin: 0;
  font-size: 15.5px;
  font-weight: 500;
  color: #ffffff;
}

.akai-dict-empty-sub {
  margin: 6px 0 0;
  font-size: 13px;
  color: rgba(244, 244, 242, 0.54);
}

.akai-dict-starters {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 16px;
}

.akai-dict-starter-chip {
  height: 30px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid rgba(194, 234, 224, 0.3);
  background: rgba(194, 234, 224, 0.08);
  color: #c2eae0;
  font-size: 12.5px;
  cursor: pointer;
}

.akai-dict-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.akai-dict-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 16px;
  border-radius: 12px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.akai-dict-row.is-paused {
  opacity: 0.52;
}

.akai-dict-row-main {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex-wrap: wrap;
}

.akai-dict-pair {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.akai-dict-from {
  font-size: 13.5px;
  color: rgba(244, 244, 242, 0.52);
}

.akai-dict-arrow {
  color: #c2eae0;
}

.akai-dict-word {
  font-size: 14.5px;
  font-weight: 550;
  color: #ffffff;
}

.akai-dict-tag {
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(194, 234, 224, 0.12);
  color: #c2eae0;
  font-size: 11px;
}

.akai-dict-row-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.akai-dict-switch {
  position: relative;
  width: 36px;
  height: 20px;
  padding: 0;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.08);
  cursor: pointer;
}

.akai-dict-switch.is-on {
  background: #c2eae0;
  border-color: #c2eae0;
}

.akai-dict-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 999px;
  background: #ffffff;
  transition: transform 0.15s ease;
}

.akai-dict-switch.is-on .akai-dict-switch-thumb {
  transform: translateX(16px);
  background: #090802;
}

.akai-dict-icon-btn {
  height: 28px;
  padding: 0 9px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: transparent;
  color: rgba(244, 244, 242, 0.65);
  font-size: 12px;
  cursor: pointer;
}

.akai-dict-icon-btn:hover {
  color: #ffffff;
  border-color: rgba(255, 255, 255, 0.25);
}

.akai-dict-icon-btn.is-danger:hover {
  color: #ff6b6b;
  border-color: rgba(255, 107, 107, 0.35);
}

.akai-dict-backdrop {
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

.akai-dict-modal {
  width: 100%;
  max-width: 420px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 22px;
  border-radius: 16px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.12);
}

.akai-dict-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.akai-dict-modal-title {
  margin: 0;
  font-size: 17px;
  font-weight: 550;
  color: #ffffff;
}

.akai-dict-modal-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.akai-dict-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12.5px;
  color: rgba(244, 244, 242, 0.7);
}

.akai-dict-check-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: rgba(244, 244, 242, 0.78);
  cursor: pointer;
}

.akai-dict-modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 6px;
}
`;export{v as DictionaryView,v as default};