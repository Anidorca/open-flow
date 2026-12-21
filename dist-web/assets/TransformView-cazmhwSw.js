import{a as e,o as t,t as n}from"./index-B8NMQFNQ.js";var r=t(e(),1),i=n(),a=[{id:`kw-email`,trigger:`email`,instruction:`Turns your voice into a polite email with greeting & sign-off`,exampleInput:`email tell Sarah Friday at 4 works great for our call`,kind:`email`,builtIn:!0},{id:`kw-coding-prompt`,trigger:`coding prompt`,instruction:`Turns rough ideas into a clear, step-by-step AI coding prompt`,exampleInput:`coding prompt build a dark login page with email and magic link`,kind:`coding-prompt`,builtIn:!0},{id:`kw-bullet-points`,trigger:`bullet points`,instruction:`Organizes your words into a crisp checklist`,exampleInput:`bullet points pick my mic, record calls automatically, and keep the app simple`,kind:`bullet-points`,builtIn:!0},{id:`kw-t3-note`,trigger:`t3 note`,instruction:`Polishes your thought and saves it straight to your T3 Note Bot`,exampleInput:`t3 note check why oauth login retries twice before Friday release`,kind:`t3-note`,builtIn:!0}],o=`open-flow:t3-notes:v1`,s=`open-flow:transform-keywords:v1`,c=44,l=100,u={endpointUrl:``,apiToken:``,channel:`#t3-notes`,authorName:``,autoIncludeRaw:!0},d=`coding prompt build a dark login page with email and magic link`;function f(e){return typeof e==`object`&&!!e}function p(){if(typeof window<`u`)return window}function m(){let e=p();return e?.openflow??e?.openFlow??e?.electronAPI}function h(e){return e.replace(/[.*+?^${}()|[\]\\]/g,`\\$&`)}function g(e){return typeof crypto<`u`&&typeof crypto.randomUUID==`function`?`${e}-${crypto.randomUUID()}`:`${e}-${Date.now()}-${Math.random().toString(36).slice(2,8)}`}function _(e){let t=e.trim();return t?t.split(/\s+/).length:0}function v(e){return e.replace(/\s+/g,` `).trim().slice(0,c)}function y(e){return!e||!e.trim()?``:e.replace(/\r\n?/g,`
`).split(`
`).map(e=>{let t=e.trim();return!t||!(t=t.replace(/\b(um+|uh+|er+|ah+|hmm+)\b[,\s]*/gi,` `).replace(/(?:^|[,\s])(you know|i mean|sort of|kind of|basically|literally)(?:[,\s]|$)/gi,` `).replace(/\b([a-zA-Z]{2,})\s+\1\b/gi,`$1`).replace(/\s+([,.;:!?])/g,`$1`).replace(/([,.;:!?])([^\s\d"'”’)\]])/g,`$1 $2`).replace(/,\s*([.!?])/g,`$1`).replace(/^[,\s]+/,``).replace(/\s{2,}/g,` `).trim())?``:(t=t.replace(/(^|[.!?]\s+)([a-z])/g,(e,t,n)=>`${t}${n.toUpperCase()}`),/[.!?…:]$/.test(t)||(t=`${t}.`),t)}).filter(Boolean).join(`
`)}function b(e,t=[]){let n=y(e);if(n){let e=n.split(/(?<=[.!?])\s+|\n+/)[0]?.replace(/^(hey|hi|hello|so|well|note to self|quick note)[,\s]+/i,``).replace(/[.!?]+$/,``).trim();if(e){let t=e.split(/\s+/).slice(0,8).join(` `);if(t.length>=3){let n=t.charAt(0).toUpperCase()+t.slice(1);return e.split(/\s+/).length>8?`${n}…`:n}}}return t.length>0?`${t.slice(0,3).join(` · `)} Note`:`Voice Prompt`}function ee(e,t){return{id:e.id,title:e.title,content:e.polishedPrompt,rawText:t.autoIncludeRaw?e.rawText:``,keywords:[...e.keywords],format:e.format,tone:e.tone,channel:e.channel||t.channel||`#t3-notes`,author:t.authorName.trim()||`Open Flow User`,source:`open-flow-transform`,createdAt:new Date(e.createdAt).toISOString(),createdAtMs:e.createdAt,metadata:{wordCountRaw:_(e.rawText),wordCountPolished:_(e.polishedPrompt),polishEngine:e.polishEngine}}}function x(e){let t=e.replace(/[.!?]+$/,``).trim();if(!t)return[];let n=t.split(/(?:,\s*and\s+|,\s+|\s+and\s+|\n+|;\s*)/i).map(e=>e.trim()).filter(Boolean);return(n.length>1?n:[t]).map(e=>(e.charAt(0).toUpperCase()+e.slice(1)).replace(/[.]+$/,``))}function S(e){let t=e.trim(),n=t.match(/^(?:tell|ask|let|write(?:\s+to)?|message)\s+([A-Z][a-z]+)\s+(?:that\s+)?(.+)$/i);if(n){let e=n[1].charAt(0).toUpperCase()+n[1].slice(1),t=n[2].trim();return t=t.charAt(0).toUpperCase()+t.slice(1),/[.!?]$/.test(t)||(t=`${t}.`),`Hi ${e},

${t}

Best,`}let r=t.match(/^(hi|hello|hey|dear)\s+([A-Z][a-z]+)[,:\s]+(.+)$/i);if(r){let e=r[2].charAt(0).toUpperCase()+r[2].slice(1),t=r[3].trim();return t=t.charAt(0).toUpperCase()+t.slice(1),/[.!?]$/.test(t)||(t=`${t}.`),`Hi ${e},

${t}

Best,`}return`Hi there,

${t}

Best,`}function C(e,t){let n=x(e),r=n.length>1?n.map((e,t)=>`${t+1}. ${e}.`):[`1. ${e}`,`2. Keep the code clean, typed, and easy to maintain.`,`3. Handle loading, empty, and error states gracefully.`];return[`# ${t}`,``,`## Goal`,e,``,`## Step-by-Step Requirements`,...r,``,`## Done When`,`- Everything works end-to-end with zero console or TypeScript errors.`].join(`
`)}function w(e){let t=x(e);return t.length===0?``:t.map(e=>`- [ ] ${e}`).join(`
`)}function T(e,t){let n=x(e);return[`# ${t}`,``,`## Summary`,e,``,`## Action Items`,...n.map(e=>`- [ ] ${e}`)].join(`
`)}function E(e,t,n){let r=e.instruction.toLowerCase();if(/\bemail|polite|greeting|sign-?off\b/.test(r))return S(t);if(/\bbullet|checklist|list|steps|decisions|next steps\b/.test(r)){let r=x(t);return[`# ${n}`,``,`_${e.instruction}_`,``,...r.map(e=>`- ${e}`)].join(`
`)}return[`# ${n}`,``,`## Instruction (${e.trigger})`,e.instruction,``,`## Your Message`,t].join(`
`)}function te(e,t){let n=e.trim();if(!n)return{matchedRule:null,matchedText:``,matchStart:-1,matchEnd:-1,cleanedBody:``,finalPrompt:``,title:`Voice Prompt`,format:`structured-prompt`};let r=null;for(let e of t){let t=e.trigger.trim();if(!t)continue;let i=RegExp(`(?<![A-Za-z0-9])${h(t)}(?![A-Za-z0-9])`,`i`).exec(n);if(!i||i.index===void 0)continue;let a=i.index,o=a+i[0].length,s=a<=8?1e3:0,c=e.builtIn?0:50,l=t.length*4,u=a*.5,d=s+c+l-u;(!r||d>r.score)&&(r={rule:e,start:a,end:o,text:i[0],score:d})}if(!r){let e=y(n);return{matchedRule:null,matchedText:``,matchStart:-1,matchEnd:-1,cleanedBody:e,finalPrompt:e,title:b(e),format:`concise-brief`}}let i=y([n.slice(0,r.start).trim(),n.slice(r.end).replace(/^[\s,:;-]+/,``).trim()].filter(Boolean).join(` `).trim()||n),a=b(i,[r.rule.trigger]),o=i,s=`structured-prompt`;switch(r.rule.kind){case`email`:o=S(i),s=`concise-brief`;break;case`coding-prompt`:o=C(i,a),s=`engineering-task`;break;case`bullet-points`:o=w(i),s=`concise-brief`;break;case`t3-note`:o=T(i,a),s=`t3-note`;break;default:o=E(r.rule,i,a),s=`structured-prompt`}return{matchedRule:r.rule,matchedText:r.text,matchStart:r.start,matchEnd:r.end,cleanedBody:i,finalPrompt:o,title:a,format:s}}function ne(){try{if(typeof window>`u`||!window.localStorage)return[];let e=window.localStorage.getItem(s);if(!e)return[];let t=JSON.parse(e);return Array.isArray(t)?t.filter(e=>f(e)).map(e=>{let t=typeof e.trigger==`string`?v(e.trigger):``,n=typeof e.instruction==`string`?e.instruction.trim():``;return!t||!n?null:{id:typeof e.id==`string`&&e.id?e.id:g(`kw`),trigger:t,instruction:n,exampleInput:typeof e.exampleInput==`string`&&e.exampleInput.trim()?e.exampleInput:`${t} organize these ideas clearly`,kind:`custom`,builtIn:!1}}).filter(e=>e!==null):[]}catch{return[]}}function D(e){try{if(typeof window>`u`||!window.localStorage)return;window.localStorage.setItem(s,JSON.stringify(e))}catch{}}function re(){try{if(typeof window>`u`||!window.localStorage)return[];let e=window.localStorage.getItem(o);if(!e)return[];let t=JSON.parse(e);return Array.isArray(t)?t.filter(e=>f(e)&&typeof e.id==`string`&&typeof e.title==`string`&&typeof e.polishedPrompt==`string`):[]}catch{return[]}}function ie(e){try{if(typeof window>`u`||!window.localStorage)return;window.localStorage.setItem(o,JSON.stringify(e.slice(0,l)))}catch{}}async function ae(e){if(typeof navigator<`u`&&navigator.clipboard?.writeText)try{return await navigator.clipboard.writeText(e),!0}catch{}if(typeof document<`u`&&document.body){let t=document.createElement(`textarea`);t.value=e,t.style.position=`fixed`,t.style.opacity=`0`,document.body.appendChild(t),t.select();try{return document.execCommand(`copy`)}catch{return!1}finally{document.body.removeChild(t)}}return!1}function oe(){return i.jsxs(`svg`,{width:`15`,height:`15`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:[i.jsx(`rect`,{x:`5.75`,y:`2`,width:`4.5`,height:`7`,rx:`2.25`,stroke:`currentColor`,strokeWidth:`1.5`}),i.jsx(`path`,{d:`M3.5 7.75a4.5 4.5 0 009 0M8 12.25v2`,stroke:`currentColor`,strokeWidth:`1.5`,strokeLinecap:`round`})]})}function se(){return i.jsxs(`svg`,{width:`14`,height:`14`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:[i.jsx(`rect`,{x:`5.5`,y:`5.5`,width:`8`,height:`8.5`,rx:`1.6`,stroke:`currentColor`,strokeWidth:`1.4`}),i.jsx(`path`,{d:`M10.5 5.5V3.6A1.6 1.6 0 008.9 2H3.6A1.6 1.6 0 002 3.6v6.3a1.6 1.6 0 001.6 1.6h1.9`,stroke:`currentColor`,strokeWidth:`1.4`})]})}function ce(){return i.jsx(`svg`,{width:`13`,height:`13`,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:i.jsx(`path`,{d:`M3.25 8.5l3 3 6.5-6.75`,stroke:`currentColor`,strokeWidth:`1.9`,strokeLinecap:`round`,strokeLinejoin:`round`})})}function O({initialRawText:e,initialNotes:t,initialBotConfig:n,onSaveNote:o,onSendToT3NoteBot:s,onStartRecording:c,onStopRecording:h,className:_}={}){let y=r.useId(),b=r.useId(),x=r.useId(),[S,C]=r.useState(()=>ne()),[w,T]=r.useState(``),[E,O]=r.useState(``),[k,A]=r.useState(``),[j,M]=r.useState(e===void 0?d:e),[N,P]=r.useState(!1),[F,ue]=r.useState(`default`),[I,L]=r.useState(!1),[R,z]=r.useState(``),[B,V]=r.useState(()=>t?[...t]:re()),H=r.useMemo(()=>({...u,...n}),[n]),U=r.useRef(null),W=r.useRef(null),G=r.useRef(null),K=r.useRef(null),q=r.useRef(null),J=r.useRef(!1),Y=r.useRef(!1),de=r.useRef([]);r.useEffect(()=>{J.current=N},[N]),r.useEffect(()=>{let e=!1,t=m();return(async()=>{try{let n=await t?.settings?.get?.();!e&&n?.audio?.inputDeviceId&&ue(n.audio.inputDeviceId)}catch{}try{let n=await t?.keywordRules?.list?.();!e&&Array.isArray(n)&&n.length>0&&C(e=>{let t=new Map;for(let e of n){let n=e.keywords?.[0]?.trim();n&&t.set(n.toLowerCase(),e)}let r=e.map(e=>{let n=t.get(e.trigger.toLowerCase());return n&&n.id&&n.id!==e.id?{...e,id:n.id}:e}),i=new Set([...a.map(e=>e.trigger.toLowerCase()),...r.map(e=>e.trigger.toLowerCase())]),o=[];for(let e of n){let t=e.keywords?.[0]?.trim(),n=e.replacementText?.trim()||e.name?.trim();t&&n&&!i.has(t.toLowerCase())&&(i.add(t.toLowerCase()),o.push({id:e.id,trigger:t,instruction:n,exampleInput:`${t} organize my thoughts cleanly`,kind:`custom`,builtIn:!1}))}let s=o.length>0?[...r,...o]:r;return D(s),s})}catch{}})(),()=>{e=!0}},[]);let X=r.useCallback(()=>{if(U.current){try{U.current.onresult=null,U.current.onerror=null,U.current.onend=null,U.current.stop()}catch{}U.current=null}if(W.current){for(let e of W.current.getTracks())try{e.stop()}catch{}W.current=null}for(let e of de.current)try{e()}catch{}de.current=[]},[]);r.useEffect(()=>{let e=m();if(!e||e.isWebShim)return;let t=[],n=e=>{typeof e==`function`&&t.push(e)},r=e=>{f(e)&&(e.isRecording===!1||typeof e.status==`string`&&e.status!==`listening`)&&J.current&&(J.current=!1,P(!1),e.status===`error`&&(Y.current=!1,X()))},i=e=>{let t=J.current;J.current=!1,P(!1),f(e)&&e.reason===`cancelled`?(Y.current=!1,X()):t&&(Y.current=!0,q.current!==null&&window.clearTimeout(q.current),q.current=window.setTimeout(()=>{Y.current=!1,X()},2e4))};return typeof e.events?.onStateChanged==`function`?n(e.events.onStateChanged(r)):typeof e.on==`function`&&n(e.on(`event:state-changed`,r)),typeof e.events?.onRecordingStop==`function`?n(e.events.onRecordingStop(i)):typeof e.on==`function`&&n(e.on(`event:recording-stop`,i)),typeof e.events?.onPartialTranscript==`function`&&n(e.events.onPartialTranscript(e=>{(J.current||Y.current)&&e?.text?.trim()&&M(e.text.trim())})),typeof e.events?.onTranscriptCreated==`function`&&n(e.events.onTranscriptCreated(e=>{if(!J.current&&!Y.current)return;let t=(e?.rawText||e?.formattedText||``).trim();t&&M(t),Y.current=!1,q.current!==null&&(window.clearTimeout(q.current),q.current=null)})),()=>{for(let e of t)try{e()}catch{}}},[X]),r.useEffect(()=>()=>{Y.current=!1,X(),G.current!==null&&window.clearTimeout(G.current),K.current!==null&&window.clearTimeout(K.current),q.current!==null&&window.clearTimeout(q.current)},[X]);let Z=r.useMemo(()=>[...a,...S],[S]),Q=r.useMemo(()=>te(j,Z),[Z,j]),$=r.useCallback(e=>{z(e),K.current!==null&&window.clearTimeout(K.current),K.current=window.setTimeout(()=>z(``),2600)},[]),et=r.useCallback(async e=>{e.preventDefault();let t=v(w),n=E.trim();if(!t){A(`Type the word or phrase you will say.`);return}if(!n){A(`Describe how your prompt should change.`);return}if(Z.some(e=>e.trigger.toLowerCase()===t.toLowerCase())){A(`"${t}" already exists.`);return}let r=g(`kw`),i={id:r,trigger:t,instruction:n,exampleInput:`${t} organize these notes cleanly`,kind:`custom`,builtIn:!1};C(e=>{let t=[...e,i];return D(t),t}),T(``),O(``),A(``),$(`Added keyword "${t}" ✓`);let a=m();try{let e=await a?.keywordRules?.add?.({name:t,keywords:[t],action:`transform`,replacementText:n,matchPosition:`anywhere`,stripKeyword:!0,enabled:!0}),i=e&&typeof e.id==`string`&&e.id.trim()?e.id.trim():null;i&&i!==r&&C(e=>{if(!e.some(e=>e.id===r))return Promise.resolve(a?.keywordRules?.delete?.(i)).catch(()=>void 0),e;let t=e.map(e=>e.id===r?{...e,id:i}:e);return D(t),t})}catch{}},[Z,E,w,$]),tt=r.useCallback(async e=>{C(t=>{let n=t.filter(t=>t.id!==e);return D(n),n});let t=m();try{await t?.keywordRules?.delete?.(e)}catch{}},[]),nt=r.useCallback(async()=>{if(N){if(J.current=!1,P(!1),h){let e=await h();typeof e==`string`&&e.trim()&&M(e.trim()),X();return}let e=m();if(e&&!e.isWebShim&&e.dictation?.stop){try{let t=await e.dictation.stop(),n=(t?.rawText||t?.formattedText||``).trim();n&&M(n)}catch{}Y.current=!1}X();return}if(J.current=!0,P(!0),c){await c();return}let e=m();if(e&&!e.isWebShim&&e.dictation?.start)try{Y.current=!0,await e.dictation.start({mode:`toggle`});return}catch{Y.current=!1}try{if(typeof navigator<`u`&&navigator.mediaDevices?.getUserMedia){let e=F&&F!=="default"?{audio:{deviceId:{exact:F}}}:{audio:!0};try{W.current=await navigator.mediaDevices.getUserMedia(e)}catch{W.current=await navigator.mediaDevices.getUserMedia({audio:!0})}}let e=p(),t=e?.SpeechRecognition??e?.webkitSpeechRecognition;if(t){let e=new t;e.continuous=!0,e.interimResults=!0,e.lang=`en-US`,e.onresult=e=>{let t=[];for(let n=0;n<e.results.length;n+=1){let r=(e.results[n]?.[0]?.transcript??``).trim();r&&t.push(r)}let n=t.join(` `).trim();n&&M(n)},e.onerror=()=>{P(!1),X()},e.onend=()=>{P(!1),X()},e.start(),U.current=e}}catch{P(!1),X()}},[N,c,h,F,X]),rt=r.useCallback(async()=>{Q.finalPrompt.trim()&&(await ae(Q.finalPrompt),L(!0),G.current!==null&&window.clearTimeout(G.current),G.current=window.setTimeout(()=>L(!1),1800))},[Q.finalPrompt]),it=r.useCallback(async()=>{if(!Q.finalPrompt.trim())return;let e=Date.now(),t={id:g(`t3`),title:Q.title,rawText:j.trim(),polishedPrompt:Q.finalPrompt,keywords:Q.matchedRule?[Q.matchedRule.trigger]:[],format:Q.format,tone:`standard`,channel:H.channel||`#t3-notes`,status:`saved`,polishEngine:`local`,createdAt:e,updatedAt:e,sentAt:null,endpointUsed:null,errorMessage:null},n=ee(t,H);try{if(o&&await o(t),s)await s(n,t),t.status=`sent`,t.sentAt=Date.now();else{let n=m();n?.t3?.sendNote&&(await n.t3.sendNote({id:t.id,title:t.title,body:t.polishedPrompt,rawTranscript:t.rawText,tags:t.keywords,createdAt:e}),t.status=`sent`,t.sentAt=Date.now())}}catch{}V(e=>{let n=[t,...e].slice(0,l);return ie(n),n}),$(`Saved to T3 Notes ✓`)},[H,o,s,Q,j,$]),at=r.useCallback(e=>{V(t=>{let n=t.filter(t=>t.id!==e);return ie(n),n})},[]);return i.jsxs(`div`,{className:`akai-tf-root${_?` ${_}`:``}`,"data-testid":`transform-view`,children:[i.jsx(`style`,{children:le}),i.jsxs(`header`,{className:`akai-tf-header`,children:[i.jsx(`p`,{className:`akai-tf-subtitle`,children:`Say a keyword while talking → Open Flow spots it and rewrites your voice into a polished prompt.`}),R?i.jsx(`span`,{className:`akai-tf-toast`,role:`status`,children:R}):null]}),i.jsx(`section`,{className:`akai-tf-cards`,"aria-label":`Voice keywords`,children:Z.map(e=>{let t=Q.matchedRule?.id===e.id;return i.jsxs(`div`,{className:`akai-tf-card${t?` is-matched`:``}`,children:[i.jsxs(`div`,{className:`akai-tf-card-top`,children:[i.jsx(`span`,{className:`akai-tf-card-say-label`,children:`If you say`}),i.jsxs(`span`,{className:`akai-tf-keyword-pill`,children:[`“`,e.trigger,`”`]}),e.builtIn?null:i.jsx(`button`,{type:`button`,className:`akai-tf-card-remove`,"aria-label":`Remove keyword ${e.trigger}`,onClick:()=>void tt(e.id),children:`×`})]}),i.jsx(`p`,{className:`akai-tf-card-arrow`,"aria-hidden":`true`,children:`↓ How your prompt changes`}),i.jsx(`p`,{className:`akai-tf-card-desc`,children:e.instruction}),i.jsxs(`button`,{type:`button`,className:`akai-tf-try-btn`,onClick:()=>M(e.exampleInput),children:[`Try “`,e.trigger,`”`]})]},e.id)})}),i.jsxs(`form`,{className:`akai-tf-add-bar`,onSubmit:e=>void et(e),children:[i.jsxs(`div`,{className:`akai-tf-add-field`,children:[i.jsx(`label`,{htmlFor:y,className:`akai-tf-field-label`,children:`When I say:`}),i.jsx(`input`,{id:y,type:`text`,className:`akai-tf-input`,placeholder:`e.g. "meeting summary"`,value:w,onChange:e=>{A(``),T(e.target.value)}})]}),i.jsxs(`div`,{className:`akai-tf-add-field is-wide`,children:[i.jsx(`label`,{htmlFor:b,className:`akai-tf-field-label`,children:`Change prompt like this:`}),i.jsx(`input`,{id:b,type:`text`,className:`akai-tf-input`,placeholder:`e.g. "List key decisions and next steps"`,value:E,onChange:e=>{A(``),O(e.target.value)}})]}),i.jsx(`button`,{type:`submit`,className:`akai-tf-add-btn`,children:`+ Add`})]}),k?i.jsx(`p`,{className:`akai-tf-error`,role:`alert`,children:k}):null,i.jsxs(`section`,{className:`akai-tf-live-card`,"aria-label":`Live keyword preview`,children:[i.jsxs(`div`,{className:`akai-tf-live-toolbar`,children:[i.jsxs(`div`,{className:`akai-tf-live-toolbar-left`,children:[i.jsxs(`button`,{type:`button`,className:`akai-tf-speak-btn${N?` is-recording`:``}`,onClick:()=>void nt(),children:[i.jsx(oe,{}),i.jsx(`span`,{children:N?`Stop Speaking`:`Speak`})]}),i.jsx(`span`,{className:`akai-tf-live-hint`,children:`or type below to test any keyword live`})]}),j?i.jsx(`button`,{type:`button`,className:`akai-tf-subtle-btn`,onClick:()=>M(``),children:`Clear`}):null]}),i.jsx(`label`,{htmlFor:x,className:`akai-tf-sr-only`,children:`What you say`}),i.jsx(`textarea`,{id:x,rows:2,className:`akai-tf-textarea`,placeholder:`Try: "coding prompt build a dark login page with email and magic link"`,value:j,onChange:e=>M(e.target.value)}),i.jsxs(`div`,{className:`akai-tf-split`,children:[i.jsxs(`div`,{className:`akai-tf-pane`,children:[i.jsxs(`div`,{className:`akai-tf-pane-head`,children:[i.jsx(`span`,{className:`akai-tf-pane-title`,children:`What You Said`}),Q.matchedRule?i.jsxs(`span`,{className:`akai-tf-spot-pill`,children:[`Spotted “`,Q.matchedRule.trigger,`”`]}):i.jsx(`span`,{className:`akai-tf-spot-pill is-idle`,children:`No keyword yet`})]}),i.jsx(`div`,{className:`akai-tf-said-box`,"data-testid":`transform-what-you-said`,children:(()=>{let e=j.trim();if(!e)return i.jsx(`span`,{className:`akai-tf-muted`,children:`Speak or type a sentence starting with a keyword like “coding prompt” or “email”.`});if(!Q.matchedRule||Q.matchStart<0)return i.jsx(`span`,{children:e});let t=e.slice(0,Q.matchStart),n=e.slice(Q.matchStart,Q.matchEnd),r=e.slice(Q.matchEnd);return i.jsxs(i.Fragment,{children:[t,i.jsx(`mark`,{className:`akai-tf-keyword-mark`,children:n}),r]})})()})]}),i.jsxs(`div`,{className:`akai-tf-pane is-output`,children:[i.jsxs(`div`,{className:`akai-tf-pane-head`,children:[i.jsx(`span`,{className:`akai-tf-pane-title`,children:`Your Final Prompt`}),Q.matchedRule?i.jsxs(`span`,{className:`akai-tf-changed-badge`,"data-testid":`transform-changed-badge`,children:[`Changed by keyword: “`,Q.matchedRule.trigger,`”`]}):i.jsx(`span`,{className:`akai-tf-spot-pill is-idle`,children:`Cleaned voice`})]}),i.jsx(`pre`,{className:`akai-tf-final-box`,"data-testid":`transform-final-prompt`,children:Q.finalPrompt||`Your rewritten prompt appears here.`}),i.jsxs(`div`,{className:`akai-tf-pane-actions`,children:[i.jsxs(`button`,{type:`button`,className:`akai-tf-btn-mint`,disabled:!Q.finalPrompt.trim(),onClick:()=>void rt(),children:[I?i.jsx(ce,{}):i.jsx(se,{}),i.jsx(`span`,{children:I?`Copied ✓`:`Copy`})]}),i.jsx(`button`,{type:`button`,className:`akai-tf-btn-outline`,disabled:!Q.finalPrompt.trim(),onClick:()=>void it(),children:i.jsx(`span`,{children:`Save to T3 Notes`})})]})]})]})]}),B.length>0?i.jsxs(`section`,{className:`akai-tf-notes`,"aria-label":`Saved T3 Notes`,children:[i.jsxs(`h3`,{className:`akai-tf-notes-heading`,children:[`Saved T3 Notes (`,B.length,`)`]}),i.jsx(`div`,{className:`akai-tf-notes-list`,children:B.slice(0,6).map(e=>i.jsxs(`div`,{className:`akai-tf-note-row`,children:[i.jsxs(`div`,{className:`akai-tf-note-main`,children:[i.jsx(`strong`,{className:`akai-tf-note-title`,children:e.title}),i.jsx(`p`,{className:`akai-tf-note-preview`,children:e.polishedPrompt})]}),i.jsxs(`div`,{className:`akai-tf-note-actions`,children:[i.jsx(`button`,{type:`button`,className:`akai-tf-subtle-btn`,onClick:()=>void ae(e.polishedPrompt).then(()=>$(`Copied note ✓`)),children:`Copy`}),i.jsx(`button`,{type:`button`,className:`akai-tf-subtle-btn`,onClick:()=>at(e.id),children:`Delete`})]})]},e.id))})]}):null]})}var le=`
.akai-tf-root {
  display: flex;
  flex-direction: column;
  gap: 20px;
  color: #f4f4f2;
  font-family: 'Geist', -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
}

.akai-tf-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  border: 0;
}

.akai-tf-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.akai-tf-subtitle {
  margin: 0;
  font-size: 14px;
  color: rgba(244, 244, 242, 0.62);
}

.akai-tf-toast {
  padding: 6px 12px;
  border-radius: 999px;
  background: rgba(44, 232, 144, 0.14);
  border: 1px solid rgba(44, 232, 144, 0.35);
  color: #2ce890;
  font-size: 12.5px;
  font-weight: 500;
}

.akai-tf-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
}

.akai-tf-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border-radius: 14px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.08);
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.akai-tf-card.is-matched {
  border-color: rgba(194, 234, 224, 0.55);
  box-shadow: 0 0 24px rgba(194, 234, 224, 0.12);
}

.akai-tf-card-top {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.akai-tf-card-say-label {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: rgba(244, 244, 242, 0.45);
}

.akai-tf-keyword-pill {
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(194, 234, 224, 0.13);
  border: 1px solid rgba(194, 234, 224, 0.38);
  color: #c2eae0;
  font-size: 12.5px;
  font-weight: 600;
}

.akai-tf-card-remove {
  margin-left: auto;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: rgba(244, 244, 242, 0.45);
  cursor: pointer;
  font-size: 15px;
  line-height: 1;
}

.akai-tf-card-remove:hover {
  color: #ff6b6b;
  background: rgba(255, 107, 107, 0.12);
}

.akai-tf-card-arrow {
  margin: 2px 0 0;
  font-size: 11px;
  color: rgba(194, 234, 224, 0.65);
}

.akai-tf-card-desc {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.45;
  color: rgba(244, 244, 242, 0.86);
  flex: 1;
}

.akai-tf-try-btn {
  align-self: flex-start;
  margin-top: 4px;
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.04);
  color: #f4f4f2;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease;
}

.akai-tf-try-btn:hover {
  border-color: rgba(194, 234, 224, 0.5);
  color: #c2eae0;
  background: rgba(194, 234, 224, 0.09);
}

.akai-tf-add-bar {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  padding: 14px 16px;
  border-radius: 14px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.08);
  flex-wrap: wrap;
}

.akai-tf-add-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  flex: 1 1 180px;
  min-width: 0;
}

.akai-tf-add-field.is-wide {
  flex: 2 1 260px;
}

.akai-tf-field-label {
  font-size: 12px;
  font-weight: 500;
  color: rgba(244, 244, 242, 0.65);
}

.akai-tf-input {
  height: 38px;
  padding: 0 12px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: #090802;
  color: #ffffff;
  font-size: 13.5px;
  outline: none;
}

.akai-tf-input:focus {
  border-color: #c2eae0;
  box-shadow: 0 0 0 3px rgba(194, 234, 224, 0.12);
}

.akai-tf-input::placeholder {
  color: rgba(244, 244, 242, 0.34);
}

.akai-tf-add-btn {
  height: 38px;
  padding: 0 18px;
  border-radius: 9px;
  border: none;
  background: #c2eae0;
  color: #090802;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
}

.akai-tf-add-btn:hover {
  filter: brightness(1.06);
}

.akai-tf-error {
  margin: -12px 0 0;
  font-size: 12.5px;
  color: #f5b961;
}

.akai-tf-live-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px;
  border-radius: 16px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.09);
}

.akai-tf-live-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.akai-tf-live-toolbar-left {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.akai-tf-speak-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 36px;
  padding: 0 14px;
  border-radius: 9px;
  border: 1px solid rgba(194, 234, 224, 0.4);
  background: rgba(194, 234, 224, 0.12);
  color: #c2eae0;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.akai-tf-speak-btn.is-recording {
  background: #2ce890;
  border-color: #2ce890;
  color: #090802;
}

.akai-tf-live-hint {
  font-size: 12.5px;
  color: rgba(244, 244, 242, 0.48);
}

.akai-tf-textarea {
  width: 100%;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #090802;
  color: #ffffff;
  font-family: inherit;
  font-size: 14px;
  line-height: 1.5;
  resize: vertical;
  outline: none;
}

.akai-tf-textarea:focus {
  border-color: #c2eae0;
  box-shadow: 0 0 0 3px rgba(194, 234, 224, 0.12);
}

.akai-tf-split {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

@media (max-width: 780px) {
  .akai-tf-split {
    grid-template-columns: minmax(0, 1fr);
  }
}

.akai-tf-pane {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 12px;
  background: #090802;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.akai-tf-pane.is-output {
  border-color: rgba(194, 234, 224, 0.25);
}

.akai-tf-pane-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.akai-tf-pane-title {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: rgba(244, 244, 242, 0.55);
}

.akai-tf-spot-pill {
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(194, 234, 224, 0.12);
  color: #c2eae0;
  font-size: 11.5px;
  font-weight: 500;
}

.akai-tf-spot-pill.is-idle {
  background: rgba(255, 255, 255, 0.06);
  color: rgba(244, 244, 242, 0.5);
}

.akai-tf-changed-badge {
  padding: 3px 10px;
  border-radius: 999px;
  background: rgba(194, 234, 224, 0.18);
  border: 1px solid rgba(194, 234, 224, 0.45);
  color: #c2eae0;
  font-size: 11.5px;
  font-weight: 600;
}

.akai-tf-said-box {
  min-height: 110px;
  font-size: 14.5px;
  line-height: 1.6;
  color: #f4f4f2;
  white-space: pre-wrap;
  word-break: break-word;
}

.akai-tf-keyword-mark {
  padding: 2px 6px;
  border-radius: 6px;
  background: rgba(194, 234, 224, 0.24);
  border: 1px solid rgba(194, 234, 224, 0.65);
  color: #c2eae0;
  font-weight: 600;
  box-shadow: 0 0 14px rgba(194, 234, 224, 0.25);
}

.akai-tf-muted {
  color: rgba(244, 244, 242, 0.4);
}

.akai-tf-final-box {
  margin: 0;
  min-height: 110px;
  font-family: inherit;
  font-size: 13.5px;
  line-height: 1.55;
  color: #ffffff;
  white-space: pre-wrap;
  word-break: break-word;
  flex: 1;
}

.akai-tf-pane-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding-top: 6px;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
}

.akai-tf-btn-mint {
  display: inline-flex;
  align-items: center;
  gap: 6px;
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

.akai-tf-btn-mint:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.akai-tf-btn-outline {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 14px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.05);
  color: #f4f4f2;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}

.akai-tf-btn-outline:hover:not(:disabled) {
  border-color: rgba(194, 234, 224, 0.45);
  color: #c2eae0;
}

.akai-tf-btn-outline:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.akai-tf-subtle-btn {
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: transparent;
  color: rgba(244, 244, 242, 0.62);
  font-size: 12px;
  cursor: pointer;
}

.akai-tf-subtle-btn:hover {
  color: #ffffff;
  border-color: rgba(255, 255, 255, 0.24);
}

.akai-tf-notes {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.akai-tf-notes-heading {
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  color: rgba(244, 244, 242, 0.58);
}

.akai-tf-notes-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.akai-tf-note-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 12px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.akai-tf-note-main {
  min-width: 0;
  flex: 1;
}

.akai-tf-note-title {
  display: block;
  font-size: 13.5px;
  color: #ffffff;
}

.akai-tf-note-preview {
  margin: 3px 0 0;
  font-size: 12.5px;
  color: rgba(244, 244, 242, 0.56);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.akai-tf-note-actions {
  display: inline-flex;
  gap: 6px;
  flex-shrink: 0;
}
`;export{O as TransformView,O as default};