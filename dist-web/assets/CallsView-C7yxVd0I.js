import{a as e,o as t,r as n,t as r}from"./index-CwAgZ2Ch.js";var i=t(e(),1),a=r(),o=`open-flow:calls:v1`,s=8e3,c=16e3,l=36,u=[`#c2eae0`,`#2ce890`,`#a5b4fc`,`#f5b961`,`#f472b6`,`#38bdf8`];function d(e){return typeof e==`object`&&!!e}function f(){if(typeof window<`u`)return window}function p(){let e=f();return e?.openflow??e?.openFlow??e?.electronAPI}function m(e){return!!(e&&e.isWebShim!==!0)}function h(e){return e.replace(/^Default\s*-\s*/i,``).replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i,``).trim()}function g(e=`call`){return typeof crypto<`u`&&typeof crypto.randomUUID==`function`?`${e}-${crypto.randomUUID()}`:`${e}-${Date.now()}-${Math.random().toString(36).slice(2,9)}`}function _(e){return typeof e==`string`?e.trim():``}function ee(e){return!Number.isFinite(e)||e<=0?0:e>=1?1:e}function te(e){return u[Math.abs(e)%u.length]}function ne(){return[{id:`spk-1`,name:`You`,role:`Host`,color:u[0]},{id:`spk-2`,name:`Speaker 2`,role:`Participant`,color:u[1]}]}function re(e,t=l){let n=0x811c9dc5;for(let t=0;t<e.length;t+=1)n^=e.charCodeAt(t),n=Math.imul(n,16777619);let r=[];for(let e=0;e<t;e+=1){n^=n<<13,n^=n>>>17,n^=n<<5;let i=(n>>>0)%1e3/1e3,a=.35+.65*Math.sin(Math.PI*(e+.5)/t);r.push(Number((.18+i*.72*a).toFixed(3)))}return r}function v(e){let t=Math.floor((Number.isFinite(e)&&e>0?e:0)/1e3),n=Math.floor(t/3600),r=Math.floor(t%3600/60),i=t%60;return n>0?`${n}:${String(r).padStart(2,`0`)}:${String(i).padStart(2,`0`)}`:`${String(r).padStart(2,`0`)}:${String(i).padStart(2,`0`)}`}function y(e){if(!Number.isFinite(e)||e<=0)return`Just now`;try{let t=new Date(e),n=new Date;return t.getFullYear()===n.getFullYear()&&t.getMonth()===n.getMonth()&&t.getDate()===n.getDate()?`Today, ${t.toLocaleTimeString([],{hour:`numeric`,minute:`2-digit`})}`:t.toLocaleString([],{month:`short`,day:`numeric`,hour:`numeric`,minute:`2-digit`})}catch{return`Just now`}}function ie(e){let t=[];if(t.push(`# ${e.title}`),t.push(`${y(e.createdAt)} · Duration: ${v(e.durationMs)}`),e.segments.length>0){t.push(``),t.push(`## Key Notes`);let n=e.segments.slice(0,6);for(let e of n)t.push(`- ${e.speakerName}: ${e.text}`)}else e.summaryNotes.trim()&&t.push(``,e.summaryNotes.trim());return t.join(`
`)}function ae(e){let t=[`# ${e.title}`,``,`- **Recorded:** ${y(e.createdAt)}`,`- **Duration:** ${v(e.durationMs)}`];if(e.summaryNotes.trim()&&t.push(``,`## Summary`,``,e.summaryNotes.trim()),e.segments.length>0){t.push(``,`## Transcript`);for(let n of e.segments)t.push(`- **[${v(n.startMs)}] ${n.speakerName}:** ${n.text}`)}return t.join(`
`)}function b(e){if(!d(e))return null;let t=_(e.id);if(!t)return null;let n=typeof e.createdAt==`number`&&Number.isFinite(e.createdAt)?e.createdAt:typeof e.startedAt==`number`&&Number.isFinite(e.startedAt)?e.startedAt:Date.now(),r=typeof e.updatedAt==`number`&&Number.isFinite(e.updatedAt)?e.updatedAt:n,i=Array.isArray(e.speakers)?e.speakers:[],a=[];for(let e=0;e<i.length;e+=1){let t=i[e];d(t)&&a.push({id:_(t.id)||`spk-${e+1}`,name:_(t.name)||`Speaker ${e+1}`,role:_(t.role)||void 0,color:_(t.color)||te(e)})}let o=a.length>0?a:ne(),s=d(e.transcript)?e.transcript:null,c=Array.isArray(e.segments)?e.segments:s&&Array.isArray(s.segments)?s.segments:[],l=[];for(let e of c){if(!d(e))continue;let t=typeof e.text==`string`?e.text.trim():``;if(!t)continue;let n=typeof e.startMs==`number`&&Number.isFinite(e.startMs)&&e.startMs>=0?e.startMs:0,r=typeof e.endMs==`number`&&Number.isFinite(e.endMs)&&e.endMs>=n?e.endMs:n+2e3;l.push({id:_(e.id)||g(`seg`),speakerId:_(e.speakerId)||o[0].id,speakerName:_(e.speakerName)||_(e.speakerLabel)||`You`,startMs:n,endMs:r,text:t,note:typeof e.note==`string`&&e.note.trim()?e.note.trim():void 0,confidence:typeof e.confidence==`number`&&Number.isFinite(e.confidence)?ee(e.confidence):void 0,edited:!!e.edited})}let u=Array.isArray(e.speakerNotes)?e.speakerNotes:[],f=[];for(let e of u){if(!d(e))continue;let t=typeof e.content==`string`?e.content.trim():``;if(!t)continue;let i=_(e.category),a=i===`action`||i===`decision`||i===`question`||i===`note`?i:`note`;f.push({id:_(e.id)||g(`note`),speakerId:_(e.speakerId)||null,speakerName:_(e.speakerName)||`You`,category:a,content:t,timestampMs:typeof e.timestampMs==`number`&&Number.isFinite(e.timestampMs)?e.timestampMs:void 0,completed:!!e.completed,createdAt:typeof e.createdAt==`number`&&Number.isFinite(e.createdAt)?e.createdAt:n,updatedAt:typeof e.updatedAt==`number`&&Number.isFinite(e.updatedAt)?e.updatedAt:r})}let p=_(e.status),m=p===`recording`?`recording`:p===`paused`?`paused`:p===`processing`||p===`transcribing`?`transcribing`:p===`completed`||p===`ready`?`ready`:p===`failed`||p===`error`?`error`:l.length>0?`ready`:`idle`,h=typeof e.durationMs==`number`&&Number.isFinite(e.durationMs)&&e.durationMs>=0?e.durationMs:l.length>0?Math.max(...l.map(e=>e.endMs)):0,v=typeof e.summaryNotes==`string`&&e.summaryNotes.trim()?e.summaryNotes:s&&typeof s.summary==`string`&&s.summary.trim()?s.summary:typeof e.notes==`string`?e.notes:``;return{id:t,title:_(e.title)||`Voice Call`,source:e.source===`upload`?`upload`:`live`,status:m,createdAt:n,updatedAt:r,durationMs:h,audioUrl:_(e.audioUrl)||null,audioMimeType:_(e.audioMimeType)||null,fileName:_(e.fileName)||null,fileSizeBytes:typeof e.fileSizeBytes==`number`&&Number.isFinite(e.fileSizeBytes)?e.fileSizeBytes:null,waveform:Array.isArray(e.waveform)?e.waveform.map(e=>ee(typeof e==`number`?e:.2)).slice(0,64):re(t),language:_(e.language)||`auto`,sttProvider:_(e.sttProvider)||null,sttModel:_(e.sttModel)||null,speakers:o,segments:l,speakerNotes:f,summaryNotes:v,error:_(e.error)||null}}function oe(e,t,n){let r=0;for(let t of e)r+=t.length;if(r===0)return new Float32Array;let i=new Float32Array(r),a=0;for(let t of e)i.set(t,a),a+=t.length;if(!Number.isFinite(t)||t<=0||t===n)return i;let o=t/n,s=Math.max(1,Math.round(r/o)),c=new Float32Array(s);for(let e=0;e<s;e+=1){let t=e*o,n=Math.floor(t),a=Math.min(r-1,n+1),s=t-n;c[e]=i[n]*(1-s)+i[a]*s}return c}function se(e,t){let n=e.length*2,r=new ArrayBuffer(44+n),i=new DataView(r),a=(e,t)=>{for(let n=0;n<t.length;n+=1)i.setUint8(e+n,t.charCodeAt(n))};a(0,`RIFF`),i.setUint32(4,36+n,!0),a(8,`WAVE`),a(12,`fmt `),i.setUint32(16,16,!0),i.setUint16(20,1,!0),i.setUint16(22,1,!0),i.setUint32(24,t,!0),i.setUint32(28,t*2,!0),i.setUint16(32,2,!0),i.setUint16(34,16,!0),a(36,`data`),i.setUint32(40,n,!0);let o=44;for(let t=0;t<e.length;t+=1){let n=Math.max(-1,Math.min(1,e[t])),r=Math.round(n<0?n*32768:n*32767);i.setInt16(o,r,!0),o+=2}return new Uint8Array(r)}function ce(e){let t=``,n=8192;for(let r=0;r<e.length;r+=n){let i=e.subarray(r,Math.min(e.length,r+n));t+=String.fromCharCode(...i)}return typeof btoa==`function`?btoa(t):``}function le(){try{if(typeof window>`u`||!window.localStorage)return[];let e=window.localStorage.getItem(o);if(!e)return[];let t=JSON.parse(e);return Array.isArray(t)?t.map(b).filter(e=>e!==null).sort((e,t)=>t.createdAt-e.createdAt):[]}catch{return[]}}function x(e){try{if(typeof window>`u`||!window.localStorage)return;window.localStorage.setItem(o,JSON.stringify(e.slice(0,60)))}catch{}}async function ue(e){if(typeof navigator<`u`&&navigator.clipboard?.writeText)try{return await navigator.clipboard.writeText(e),!0}catch{}if(typeof document<`u`&&document.body){let t=document.createElement(`textarea`);t.value=e,t.style.position=`fixed`,t.style.opacity=`0`,document.body.appendChild(t),t.select();try{return document.execCommand(`copy`)}catch{return!1}finally{document.body.removeChild(t)}}return!1}function S({calls:e,initialCalls:t,initialSelectedId:r,onStartCall:o,onStopCall:l,onSaveCall:u,onDeleteCall:d,className:_}={}){let[te,S]=i.useState(()=>t&&t.length>0?t.map(b).filter(e=>e!==null):le()),C=i.useMemo(()=>e?e.map(b).filter(e=>e!==null):te,[e,te]),[w,T]=i.useState(()=>r??C[0]?.id??null),[E,D]=i.useState(!0),[O,et]=i.useState(`default`),[k,tt]=i.useState(`Default Microphone`),[A,nt]=i.useState(null),[j,rt]=i.useState(0),[it,M]=i.useState(0),[at,N]=i.useState(``),[ot,st]=i.useState(null),P=i.useRef(null),F=i.useRef(null),I=i.useRef(0),L=i.useRef(null),R=i.useRef(null),z=i.useRef(null),B=i.useRef([]),ct=i.useRef(48e3),V=i.useRef(null),H=i.useRef(null),U=i.useRef(null),W=i.useRef(null),lt=i.useRef(`default`);i.useEffect(()=>{lt.current=O},[O]);let G=i.useCallback(e=>{S(t=>{let n=t.findIndex(t=>t.id===e.id)>=0?t.map(t=>{if(t.id!==e.id)return t;let n=e.segments.length===0&&t.segments.length>0&&e.status===`recording`?t.segments:e.segments;return{...t,...e,segments:n}}):[e,...t];return x(n),n}),u?.(e)},[u]),K=i.useCallback((e,t,n=`You`,r=4e3)=>{let i=t.trim();i&&S(t=>{let a=t.map(t=>{if(t.id!==e)return t;let a=t.segments[t.segments.length-1];if(a&&a.text.trim().toLowerCase()===i.toLowerCase())return t;let o=Math.max(0,Date.now()-t.createdAt-r),s=Math.max(o+1e3,Date.now()-t.createdAt),c={id:g(`seg`),speakerId:t.speakers[0]?.id??`spk-1`,speakerName:n,startMs:o,endMs:s,text:i};return{...t,segments:[...t.segments,c],durationMs:Math.max(t.durationMs,s),updatedAt:Date.now()}});return x(a),a})},[]),ut=i.useCallback(async(e,t,r)=>{if(t.byteLength<=44)return;let i=ce(t);if(!i)return;let a=p(),o={callId:e,audioBase64:i,mimeType:`audio/wav`,speaker:`You`,durationMs:r};try{let t;if(typeof a?.calls?.transcribeChunk==`function`?t=await a.calls.transcribeChunk(o):typeof a?.invoke==`function`&&!a.isWebShim&&(t=await a.invoke(n.CALLS_TRANSCRIBE_CHUNK,o)),t?.call){let e=b(t.call);e&&G(e)}else t?.text&&t.text.trim()&&K(e,t.text.trim(),`You`,r)}catch{}},[K,G]),q=i.useCallback(async(e,t=600)=>{let n=B.current;if(n.length===0)return;B.current=[];let r=oe(n,ct.current,c),i=Math.round(r.length/c*1e3);if(i<t)return;let a=0,o=0;for(let e=0;e<r.length;e+=1){let t=r[e],n=Math.abs(t);n>o&&(o=n),a+=t*t}let s=Math.sqrt(a/r.length);if(o<.004&&s<.0012)return;let l=se(r,c);await ut(e,l,i)},[ut]),J=i.useCallback(()=>{H.current!==null&&(window.clearInterval(H.current),H.current=null),P.current=null,nt(null),M(0)},[]),Y=i.useCallback((e,t)=>{let n=P.current===e&&H.current!==null;P.current=e,nt(e),T(e);let r=typeof t==`number`&&Number.isFinite(t)&&t>0?t:Date.now();n||(I.current=r,rt(Math.max(0,Math.floor((Date.now()-r)/1e3))),H.current!==null&&window.clearInterval(H.current),H.current=window.setInterval(()=>{let e=Math.max(0,Math.floor((Date.now()-I.current)/1e3));rt(e)},500))},[]),X=i.useCallback(async(e=!1,t)=>{let n=t===void 0?F.current:null;if(t===void 0&&(F.current=null),V.current!==null&&(window.clearInterval(V.current),V.current=null),U.current){try{U.current.onresult=null,U.current.onerror=null,U.current.onend=null,U.current.stop()}catch{}U.current=null}if(e&&n?await q(n,400):B.current=[],z.current){try{z.current.onaudioprocess=null,z.current.disconnect()}catch{}z.current=null}if(L.current){for(let e of L.current.getTracks())try{e.stop()}catch{}L.current=null}if(R.current){let e=R.current;R.current=null,e.state!==`closed`&&e.close().catch(()=>void 0)}M(0)},[q]),Z=i.useCallback(async e=>{let t=p();if(m(t)||F.current===e)return;let n=F.current!==null;if(F.current=e,B.current=[],n&&await X(!1,e),F.current===e&&typeof navigator<`u`&&navigator.mediaDevices?.getUserMedia)try{let n=lt.current,r;if(n&&n!=="default")try{r=await navigator.mediaDevices.getUserMedia({audio:{deviceId:{exact:n},echoCancellation:!0,noiseSuppression:!0,autoGainControl:!0}})}catch{r=await navigator.mediaDevices.getUserMedia({audio:!0})}else r=await navigator.mediaDevices.getUserMedia({audio:!0});if(F.current!==e){for(let e of r.getTracks())e.stop();return}L.current=r;let i=window.AudioContext||window.webkitAudioContext;if(i){let t=new i;R.current=t,ct.current=t.sampleRate||48e3;let n=t.createMediaStreamSource(r),a=t.createScriptProcessor(4096,1,1),o=t.createGain();o.gain.value=0,a.onaudioprocess=t=>{if(F.current!==e)return;let n=t.inputBuffer.getChannelData(0),r=new Float32Array(n.length);r.set(n),B.current.push(r);let i=0;for(let e=0;e<n.length;e+=8)i+=n[e]*n[e];let a=Math.sqrt(i/Math.max(1,Math.ceil(n.length/8)));M(Math.min(1,a*4.5))},n.connect(a),a.connect(o),o.connect(t.destination),z.current=a,V.current=window.setInterval(()=>{F.current===e&&q(e,600)},s)}let a=!!t?.calls?.transcribeChunk,o=f(),c=o?.SpeechRecognition??o?.webkitSpeechRecognition;if(!a&&c)try{let t=new c;t.continuous=!0,t.interimResults=!1,t.lang=`en-US`,t.onresult=t=>{for(let n=t.resultIndex;n<t.results.length;n+=1){let r=t.results[n];if(r?.isFinal){let t=(r[0]?.transcript??``).trim();t&&K(e,t,`You`,3e3)}}},t.start(),U.current=t}catch{}}catch{F.current=null,N(`Could not open microphone — check Mic permissions in Settings.`)}},[K,q,X]);i.useEffect(()=>{let e=!1,t=p(),r=m(t),i=async(t,n)=>{if(typeof navigator<`u`&&navigator.mediaDevices?.enumerateDevices)try{let r=(await navigator.mediaDevices.enumerateDevices()).filter(e=>e.kind===`audioinput`),i=t&&t!=="default"?r.find(e=>e.deviceId===t)??(n?r.find(e=>h(e.label).toLowerCase()===h(n).toLowerCase()):void 0):r.find(e=>e.deviceId==="default")??r[0],a=i?.label?h(i.label):``;if(!e&&a){tt(a);return}}catch{}if(!e){let e=n?h(n):``;tt(e||(t&&t!=="default"?t:`Default Microphone`))}};(async()=>{try{let n=await t?.settings?.get?.();if(!e&&n){let e=n.calls?.autoDetectCalls??!0;D(e);let t=n.audio?.inputDeviceId||`default`,r=n.audio?.inputDeviceLabel||``;et(t),await i(t,r)}else await i(`default`)}catch{await i(`default`)}try{let n=await t?.calls?.list?.();if(!e&&Array.isArray(n)&&n.length>0){let e=n.map(b).filter(e=>e!==null).sort((e,t)=>t.createdAt-e.createdAt);if(e.length>0){S(t=>{let n=new Map;for(let e of t)n.set(e.id,e);for(let t of e)n.set(t.id,t);return Array.from(n.values()).sort((e,t)=>t.createdAt-e.createdAt)}),T(t=>t??e[0].id);let t=e.find(e=>e.status===`recording`);t&&(Y(t.id,t.createdAt),r||Z(t.id))}}}catch{}})();let a=t?.events?.onSettingsChanged?.(t=>{if(!e&&t&&(typeof t.calls?.autoDetectCalls==`boolean`&&D(t.calls.autoDetectCalls),typeof t.audio?.inputDeviceId==`string`||typeof t.audio?.inputDeviceLabel==`string`)){let e=t.audio?.inputDeviceId||`default`;et(e),i(e,t.audio?.inputDeviceLabel)}}),o=r?t?.events?.onAudioLevel?.(t=>{!e&&P.current&&typeof t?.level==`number`&&Number.isFinite(t.level)&&M(ee(t.level))}):void 0,s=t=>{if(e)return;let n=b(t);n&&(G(n),n.status===`recording`?(N(``),Y(n.id,n.createdAt),!r&&F.current!==n.id&&Z(n.id)):P.current===n.id&&(n.status===`ready`||n.status===`error`||n.status===`idle`)&&(J(),r||X(!1)))},c;return typeof t?.events?.onCallUpdated==`function`?c=t.events.onCallUpdated(s):typeof t?.on==`function`&&(c=t.on(n.EVENT_CALL_UPDATED,s)),()=>{e=!0,typeof a==`function`&&a(),typeof o==`function`&&o(),typeof c==`function`&&c()}},[Y,Z,J,X,G]),i.useEffect(()=>()=>{H.current!==null&&(window.clearInterval(H.current),H.current=null),m(p())||X(!1),W.current!==null&&window.clearTimeout(W.current)},[X]);let dt=i.useCallback(()=>{let e=!E;D(e);let t=p();if(t?.settings?.update){let n={calls:{autoDetectCalls:e}};Promise.resolve(t.settings.update(n)).catch(()=>void 0)}},[E]),en=i.useCallback(async()=>{N(``);let e=Date.now(),t=`Call · ${new Date(e).toLocaleTimeString([],{hour:`numeric`,minute:`2-digit`})}`,n=p(),r=null;if(n?.calls?.start&&!n.isWebShim)try{r=b(await n.calls.start({title:t,audioSource:`microphone`}))}catch{}r||={id:g(`call`),title:t,source:`live`,status:`recording`,createdAt:e,updatedAt:e,durationMs:0,audioUrl:null,audioMimeType:`audio/wav`,fileName:null,fileSizeBytes:null,waveform:re(String(e)),language:`auto`,sttProvider:null,sttModel:null,speakers:ne(),segments:[],speakerNotes:[],summaryNotes:``,error:null},G(r),await o?.({callId:r.id,title:r.title,deviceId:O}),Y(r.id,r.createdAt),m(n)||await Z(r.id)},[o,O,Y,Z,G]),tn=i.useCallback(async()=>{let e=P.current;if(!e)return;let t=Math.max(1e3,Date.now()-I.current),n=p();m(n)||await X(!0),J();let r=null;if(n?.calls?.stop&&!n.isWebShim)try{r=b(await n.calls.stop(e))}catch{}r?(!r.summaryNotes.trim()&&r.segments.length>0&&(r={...r,summaryNotes:ie(r)}),G(r)):S(n=>{let r=n.map(n=>{if(n.id!==e)return n;let r={...n,status:`ready`,durationMs:Math.max(n.durationMs,t),updatedAt:Date.now()};return!r.summaryNotes.trim()&&r.segments.length>0&&(r.summaryNotes=ie(r)),r});return x(r),r}),await l?.({callId:e,blob:null,durationMs:t})},[l,J,X,G]),nn=i.useCallback(async e=>{P.current===e&&(m(p())||await X(!1),J()),S(t=>{let n=t.filter(t=>t.id!==e);return x(n),w===e&&T(n[0]?.id??null),n}),await d?.(e);let t=p();try{await t?.calls?.delete?.(e)}catch{}},[d,w,J,X]),Q=i.useMemo(()=>C.find(e=>e.id===w)??C[0]??null,[C,w]),rn=i.useCallback(async e=>{await ue(ae(e)),st(e.id),W.current!==null&&window.clearTimeout(W.current),W.current=window.setTimeout(()=>st(null),1800)},[]),$=!!A;return a.jsxs(`div`,{className:`akai-calls-root${_?` ${_}`:``}`,"data-testid":`calls-view`,children:[a.jsx(`style`,{children:de}),a.jsxs(`section`,{className:`akai-calls-hero`,"aria-label":`Call recording controls`,children:[a.jsxs(`div`,{className:`akai-calls-hero-top`,children:[a.jsx(`div`,{className:`akai-calls-hero-copy`,children:a.jsxs(`p`,{className:`akai-calls-subtitle`,children:[`Open Flow listens on `,a.jsx(`strong`,{children:k}),` and writes down call notes automatically.`]})}),a.jsx(`button`,{type:`button`,className:`akai-calls-main-btn${$?` is-stop`:``}`,onClick:()=>void($?tn():en()),children:a.jsx(`span`,{children:$?`Stop & Save Notes`:`Start Recording Call`})})]}),a.jsxs(`div`,{className:`akai-calls-controls-row`,children:[a.jsxs(`div`,{className:`akai-calls-switch-wrap`,children:[a.jsx(`button`,{type:`button`,role:`switch`,"aria-label":`Auto-record calls over my microphone`,"aria-checked":E,className:`akai-calls-switch${E?` is-on`:``}`,onClick:dt,children:a.jsx(`span`,{className:`akai-calls-switch-thumb`})}),a.jsx(`span`,{className:`akai-calls-switch-label`,children:`Auto-record calls over my microphone`})]}),a.jsxs(`div`,{className:`akai-calls-status-pill${$?` is-live`:``}`,role:`status`,"aria-live":`polite`,children:[a.jsx(`span`,{className:`akai-calls-status-dot${$?` is-live`:E?` is-armed`:``}`,"aria-hidden":`true`}),$?a.jsxs(`span`,{children:[`● Recording Call on `,k,` · `,v(j*1e3)]}):E?a.jsxs(`span`,{children:[`Listening for Zoom, Meet, Teams, Slack, FaceTime… · Mic: `,k]}):a.jsxs(`span`,{children:[`Auto-record paused · Mic: `,k]})]})]}),$?a.jsx(`div`,{className:`akai-calls-meter`,"aria-hidden":`true`,children:a.jsx(`div`,{className:`akai-calls-meter-fill`,style:{width:`${Math.max(5,Math.round(it*100))}%`}})}):null,at?a.jsx(`p`,{className:`akai-calls-notice`,role:`alert`,children:at}):null]}),C.length===0?a.jsxs(`section`,{className:`akai-calls-empty`,children:[a.jsx(`p`,{className:`akai-calls-empty-title`,children:`No recorded calls yet`}),a.jsxs(`p`,{className:`akai-calls-empty-sub`,children:[`Join a call on Zoom, Meet, Teams, Slack, or FaceTime — or click`,` `,a.jsx(`strong`,{children:`Start Recording Call`}),` above to transcribe over `,k,`.`]})]}):a.jsxs(`div`,{className:`akai-calls-layout`,children:[a.jsx(`aside`,{className:`akai-calls-list`,"aria-label":`Recorded calls`,children:C.map(e=>{let t=Q?.id===e.id,n=e.status===`recording`||A===e.id;return a.jsxs(`div`,{className:`akai-calls-item${t?` is-selected`:``}`,children:[a.jsxs(`button`,{type:`button`,className:`akai-calls-item-btn`,onClick:()=>T(e.id),children:[a.jsxs(`div`,{className:`akai-calls-item-head`,children:[a.jsxs(`span`,{className:`akai-calls-item-title`,children:[n?a.jsx(`span`,{className:`akai-calls-live-dot`,"aria-hidden":`true`}):null,e.title]}),a.jsx(`span`,{className:`akai-calls-item-dur`,children:v(n?j*1e3:e.durationMs)})]}),a.jsxs(`span`,{className:`akai-calls-item-meta`,children:[y(e.createdAt),` · `,e.segments.length,` `,e.segments.length===1?`line`:`lines`]})]}),a.jsx(`button`,{type:`button`,className:`akai-calls-del-btn`,"aria-label":`Delete ${e.title}`,onClick:()=>void nn(e.id),children:`×`})]},e.id)})}),Q?a.jsxs(`section`,{className:`akai-calls-detail`,"aria-label":`Call transcript and notes`,children:[a.jsxs(`div`,{className:`akai-calls-detail-head`,children:[a.jsxs(`div`,{children:[a.jsx(`h3`,{className:`akai-calls-detail-title`,children:Q.title}),a.jsxs(`span`,{className:`akai-calls-detail-meta`,children:[y(Q.createdAt),` ·`,` `,v(A===Q.id?j*1e3:Q.durationMs)]})]}),a.jsx(`button`,{type:`button`,className:`akai-calls-copy-btn`,onClick:()=>void rn(Q),children:ot===Q.id?`Copied ✓`:`Copy Notes`})]}),Q.summaryNotes.trim()?a.jsxs(`div`,{className:`akai-calls-block`,children:[a.jsx(`span`,{className:`akai-calls-block-label`,children:`Summary & Notes`}),a.jsx(`pre`,{className:`akai-calls-summary-text`,children:Q.summaryNotes})]}):null,a.jsxs(`div`,{className:`akai-calls-block is-transcript`,children:[a.jsx(`span`,{className:`akai-calls-block-label`,children:`Transcript`}),Q.segments.length===0?a.jsx(`p`,{className:`akai-calls-waiting`,children:A===Q.id?`Listening on ${k}… spoken lines will appear here automatically every few seconds.`:`No spoken lines were saved for this call yet.`}):a.jsx(`ul`,{className:`akai-calls-seg-list`,children:Q.segments.map(e=>a.jsxs(`li`,{className:`akai-calls-seg-row`,children:[a.jsx(`span`,{className:`akai-calls-seg-time`,children:v(e.startMs)}),a.jsxs(`div`,{className:`akai-calls-seg-body`,children:[a.jsx(`span`,{className:`akai-calls-seg-speaker`,children:e.speakerName}),a.jsx(`p`,{className:`akai-calls-seg-text`,children:e.text})]})]},e.id))})]})]}):null]})]})}var de=`
.akai-calls-root {
  display: flex;
  flex-direction: column;
  gap: 18px;
  color: #f4f4f2;
  font-family: 'Geist', -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
}

.akai-calls-hero {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 20px;
  border-radius: 16px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.akai-calls-hero-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.akai-calls-hero-copy {
  min-width: 0;
  flex: 1 1 280px;
}

.akai-calls-subtitle {
  margin: 0;
  font-size: 14px;
  line-height: 1.45;
  color: rgba(244, 244, 242, 0.72);
}

.akai-calls-subtitle strong {
  color: #c2eae0;
  font-weight: 600;
}

.akai-calls-main-btn {
  height: 42px;
  padding: 0 20px;
  border-radius: 10px;
  border: none;
  background: #c2eae0;
  color: #090802;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: filter 0.15s ease, transform 0.12s ease;
}

.akai-calls-main-btn:hover {
  filter: brightness(1.06);
}

.akai-calls-main-btn.is-stop {
  background: #2ce890;
  color: #090802;
  box-shadow: 0 0 24px rgba(44, 232, 144, 0.3);
}

.akai-calls-controls-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding-top: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
}

.akai-calls-switch-wrap {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.akai-calls-switch {
  position: relative;
  width: 42px;
  height: 24px;
  padding: 0;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(255, 255, 255, 0.08);
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color 0.16s ease, border-color 0.16s ease;
}

.akai-calls-switch.is-on {
  background: #c2eae0;
  border-color: #c2eae0;
}

.akai-calls-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 18px;
  height: 18px;
  border-radius: 999px;
  background: #ffffff;
  transition: transform 0.16s ease, background-color 0.16s ease;
}

.akai-calls-switch.is-on .akai-calls-switch-thumb {
  transform: translateX(18px);
  background: #090802;
}

.akai-calls-switch-label {
  font-size: 13.5px;
  font-weight: 500;
  color: #f4f4f2;
}

.akai-calls-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.045);
  border: 1px solid rgba(255, 255, 255, 0.09);
  font-size: 12.5px;
  color: rgba(244, 244, 242, 0.72);
}

.akai-calls-status-pill.is-live {
  background: rgba(44, 232, 144, 0.14);
  border-color: rgba(44, 232, 144, 0.42);
  color: #2ce890;
  font-weight: 600;
}

.akai-calls-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: rgba(244, 244, 242, 0.35);
}

.akai-calls-status-dot.is-armed {
  background: #c2eae0;
}

.akai-calls-status-dot.is-live {
  background: #2ce890;
  box-shadow: 0 0 10px #2ce890;
}

.akai-calls-meter {
  height: 6px;
  width: 100%;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.07);
  overflow: hidden;
}

.akai-calls-meter-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #2ce890 0%, #c2eae0 100%);
  transition: width 80ms linear;
}

.akai-calls-notice {
  margin: 0;
  font-size: 12.5px;
  color: #f5b961;
}

.akai-calls-empty {
  padding: 40px 24px;
  border-radius: 16px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.07);
  text-align: center;
}

.akai-calls-empty-title {
  margin: 0;
  font-size: 16px;
  font-weight: 500;
  color: #ffffff;
}

.akai-calls-empty-sub {
  margin: 8px auto 0;
  max-width: 460px;
  font-size: 13.5px;
  line-height: 1.5;
  color: rgba(244, 244, 242, 0.56);
}

.akai-calls-layout {
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

@media (max-width: 780px) {
  .akai-calls-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

.akai-calls-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.akai-calls-item {
  display: flex;
  align-items: center;
  border-radius: 12px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.07);
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.akai-calls-item.is-selected {
  border-color: rgba(194, 234, 224, 0.42);
  background: rgba(194, 234, 224, 0.07);
}

.akai-calls-item-btn {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 12px;
  border: none;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.akai-calls-item-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.akai-calls-item-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13.5px;
  font-weight: 500;
  color: #ffffff;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.akai-calls-live-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: #2ce890;
  flex-shrink: 0;
}

.akai-calls-item-dur {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
  color: #c2eae0;
  flex-shrink: 0;
}

.akai-calls-item-meta {
  font-size: 12px;
  color: rgba(244, 244, 242, 0.48);
}

.akai-calls-del-btn {
  width: 28px;
  height: 28px;
  margin-right: 6px;
  border-radius: 7px;
  border: none;
  background: transparent;
  color: rgba(244, 244, 242, 0.35);
  font-size: 16px;
  cursor: pointer;
}

.akai-calls-del-btn:hover {
  color: #ff6b6b;
  background: rgba(255, 107, 107, 0.12);
}

.akai-calls-detail {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 20px;
  border-radius: 16px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.akai-calls-detail-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.akai-calls-detail-title {
  margin: 0;
  font-size: 17px;
  font-weight: 550;
  color: #ffffff;
}

.akai-calls-detail-meta {
  font-size: 12.5px;
  color: rgba(244, 244, 242, 0.5);
}

.akai-calls-copy-btn {
  height: 34px;
  padding: 0 14px;
  border-radius: 8px;
  border: 1px solid rgba(194, 234, 224, 0.38);
  background: rgba(194, 234, 224, 0.12);
  color: #c2eae0;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.akai-calls-copy-btn:hover {
  background: #c2eae0;
  color: #090802;
}

.akai-calls-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  border-radius: 12px;
  background: #090802;
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.akai-calls-block-label {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #c2eae0;
}

.akai-calls-summary-text {
  margin: 0;
  font-family: inherit;
  font-size: 13.5px;
  line-height: 1.55;
  color: #f4f4f2;
  white-space: pre-wrap;
}

.akai-calls-waiting {
  margin: 4px 0;
  font-size: 13.5px;
  color: rgba(244, 244, 242, 0.5);
}

.akai-calls-seg-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.akai-calls-seg-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.akai-calls-seg-time {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
  color: rgba(244, 244, 242, 0.42);
  padding-top: 2px;
  flex-shrink: 0;
}

.akai-calls-seg-body {
  min-width: 0;
  flex: 1;
}

.akai-calls-seg-speaker {
  font-size: 12px;
  font-weight: 600;
  color: #c2eae0;
}

.akai-calls-seg-text {
  margin: 2px 0 0;
  font-size: 14px;
  line-height: 1.5;
  color: #f4f4f2;
}
`;export{S as CallsView,S as default};