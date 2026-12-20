import{c as e,i as t,r as n,s as r,t as i}from"./index-C3ZvPHQ5.js";var a=e(r(),1),o=i(),s=`open-flow:calls:v1`,c=`open-flow:settings:v1`,l=0x6400000,u=26214400,d=36,f=[1,1.25,1.5,2],p=[`#007aff`,`#8b5cf6`,`#059669`,`#d97706`,`#e11d48`,`#0891b2`,`#4f46e5`,`#65a30d`],m={note:{label:`Note`,shortLabel:`Note`},action:{label:`Action item`,shortLabel:`Action`},decision:{label:`Decision`,shortLabel:`Decision`},question:{label:`Question`,shortLabel:`Question`}},h=[{value:`auto`,label:`Auto-detect`},{value:`en`,label:`English`},{value:`es`,label:`Spanish`},{value:`fr`,label:`French`},{value:`de`,label:`German`},{value:`it`,label:`Italian`},{value:`pt`,label:`Portuguese`},{value:`nl`,label:`Dutch`},{value:`ja`,label:`Japanese`},{value:`zh`,label:`Chinese`}],g=new Set([`wav`,`mp3`,`m4a`,`aac`,`ogg`,`opus`,`flac`,`webm`,`mp4`,`mpeg`]),_={sttProvider:`openai`,sttModel:`whisper-1`,language:`auto`,openaiApiKey:``,groqApiKey:``,deepgramApiKey:``,customEndpointUrl:``,llmProvider:`none`,llmModel:``,anthropicApiKey:``,ollamaBaseUrl:`http://127.0.0.1:11434`,customLlmEndpointUrl:``};function v(e){return typeof e==`object`&&!!e}function ee(){if(typeof window<`u`)return window}function te(){let e=ee();return e?.openflow??e?.openFlow??e?.electronAPI}function y(e=`call`){return typeof crypto<`u`&&typeof crypto.randomUUID==`function`?`${e}-${crypto.randomUUID()}`:`${e}-${Date.now()}-${Math.random().toString(36).slice(2,9)}`}function b(e){return typeof e==`string`?e.trim():``}function ne(e){return!Number.isFinite(e)||e<=0?0:e>=1?1:e}function re(e){return p[Math.abs(e)%p.length]}function ie(){return[{id:`spk-1`,name:`You`,role:`Host`,color:p[0]},{id:`spk-2`,name:`Speaker 2`,role:`Participant`,color:p[1]}]}function x(e,t=d){let n=0x811c9dc5;for(let t=0;t<e.length;t+=1)n^=e.charCodeAt(t),n=Math.imul(n,16777619);let r=[];for(let e=0;e<t;e+=1){n^=n<<13,n^=n>>>17,n^=n<<5;let i=(n>>>0)%1e3/1e3,a=.35+.65*Math.sin(Math.PI*(e+.5)/t);r.push(Number((.18+i*.72*a).toFixed(3)))}return r}function S(e){let t=Math.floor((Number.isFinite(e)&&e>0?e:0)/1e3),n=Math.floor(t/3600),r=Math.floor(t%3600/60),i=t%60;return n>0?`${n}:${String(r).padStart(2,`0`)}:${String(i).padStart(2,`0`)}`:`${String(r).padStart(2,`0`)}:${String(i).padStart(2,`0`)}`}function C(e){if(!Number.isFinite(e)||e<=0)return`Just now`;try{let t=new Date(e),n=new Date;return t.getFullYear()===n.getFullYear()&&t.getMonth()===n.getMonth()&&t.getDate()===n.getDate()?`Today, ${t.toLocaleTimeString([],{hour:`numeric`,minute:`2-digit`})}`:t.toLocaleString([],{month:`short`,day:`numeric`,hour:`numeric`,minute:`2-digit`})}catch{return`Unknown time`}}function ae(e){return!e||!Number.isFinite(e)||e<=0?``:e<1024?`${e} B`:e<1048576?`${(e/1024).toFixed(1)} KB`:`${(e/1048576).toFixed(1)} MB`}function w(e){let t=e.trim().replace(/,/g,`.`).split(`:`);if(t.length<2||t.length>3)return null;let n=t.map(e=>Number.parseFloat(e));if(n.some(e=>!Number.isFinite(e)||e<0))return null;if(t.length===2){let[e,t]=n;return Math.round((e*60+t)*1e3)}let[r,i,a]=n;return Math.round((r*3600+i*60+a)*1e3)}function oe(e,t=[]){let n=t.map(e=>({...e})),r=new Map;for(let e of n)r.set(e.name.toLowerCase(),e);let i=e=>{let t=e.trim()||`Speaker 1`,i=t.toLowerCase(),a=r.get(i);if(a)return a;let o={id:y(`spk`),name:t,color:re(n.length)};return n.push(o),r.set(i,o),o};if(n.length===0)for(let e of ie())n.push(e),r.set(e.name.toLowerCase(),e);let a=e.replace(/\r\n?/g,`
`).trim();if(!a)return{speakers:n,segments:[]};let o=a.split(`
`),s=[],c=0;for(let e=0;e<o.length;e+=1){let t=o[e].trim();if(!t||t===`WEBVTT`||/^\d+$/.test(t))continue;let r=t.match(/^(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)/);if(r){let t=w(r[1]),a=w(r[2]),l=[],u=e+1;for(;u<o.length&&o[u].trim()!==``;)l.push(o[u].trim()),u+=1;e=u;let d=l.join(` `).trim();if(!d)continue;let f=d.match(/^([A-Za-z0-9][A-Za-z0-9 ._-]{0,36}):\s+(.+)$/),p=f?i(f[1]):n[0],m=f?f[2].trim():d,h=t??c,g=a??h+Math.max(2e3,m.split(/\s+/).length*420);c=g,s.push({id:y(`seg`),speakerId:p.id,speakerName:p.name,startMs:h,endMs:g,text:m});continue}let a=t,l=null,u=a.match(/^(?:\[(\d{1,2}:\d{2}(?::\d{2})?)\]|\((\d{1,2}:\d{2}(?::\d{2})?)\)|(\d{1,2}:\d{2}(?::\d{2})?)\s*[-–—]?)\s+(.+)$/);if(u){let e=w(u[1]??u[2]??u[3]??``);e!==null&&(l=e,a=u[4].trim())}let d=a.match(/^([A-Za-z0-9][A-Za-z0-9 ._-]{0,36}):\s+(.+)$/),f=d?i(d[1]):n[0],p=d?d[2].trim():a;if(!p)continue;let m=l??c,h=m+Math.max(2500,p.split(/\s+/).length*400);c=h,s.push({id:y(`seg`),speakerId:f.id,speakerName:f.name,startMs:m,endMs:h,text:p})}return{speakers:n,segments:s}}function se(e){let t=[];t.push(`# ${e.title}`),t.push(`Date: ${C(e.createdAt)} • Duration: ${S(e.durationMs)} • Speakers: ${e.speakers.map(e=>e.name).join(`, `)||`None`}`);let n=e.speakerNotes.filter(e=>e.category===`action`),r=e.speakerNotes.filter(e=>e.category===`decision`),i=e.speakerNotes.filter(e=>e.category!==`action`&&e.category!==`decision`);if(r.length>0){t.push(``),t.push(`## Key Decisions`);for(let e of r){let n=e.timestampMs===void 0?``:`[${S(e.timestampMs)}] `;t.push(`- ${n}**${e.speakerName}**: ${e.content}`)}}if(n.length>0){t.push(``),t.push(`## Action Items`);for(let e of n){let n=e.completed?`[x]`:`[ ]`,r=e.timestampMs===void 0?``:` (${S(e.timestampMs)})`;t.push(`- ${n} **${e.speakerName}**${r}: ${e.content}`)}}if(i.length>0){t.push(``),t.push(`## Speaker Notes`);for(let e of i){let n=e.timestampMs===void 0?``:`[${S(e.timestampMs)}] `;t.push(`- ${n}**${e.speakerName}** (${m[e.category].shortLabel}): ${e.content}`)}}if(e.segments.length>0){t.push(``),t.push(`## Speaker Summary`);let n=new Map;for(let t of e.segments){let e=n.get(t.speakerName)??[];e.push(t.text.trim()),n.set(t.speakerName,e)}for(let[e,r]of n.entries()){let n=r.join(` `).split(/\s+/).filter(Boolean).length,i=r.slice(0,2).join(` `),a=i.length>220?`${i.slice(0,217)}...`:i;t.push(`- **${e}** (${r.length} turns, ${n} words): ${a}`)}}return t.join(`
`)}function ce(e){let t=[];if(t.push(`# ${e.title}`),t.push(``),t.push(`- **Source:** ${e.source===`live`?`Live recording`:`Uploaded audio`}`),t.push(`- **Recorded:** ${C(e.createdAt)}`),t.push(`- **Duration:** ${S(e.durationMs)}`),t.push(`- **Speakers:** ${e.speakers.map(e=>e.role?`${e.name} (${e.role})`:e.name).join(`, `)}`),e.summaryNotes.trim()&&t.push(``,`## Call Summary & Scratchpad`,``,e.summaryNotes.trim()),e.speakerNotes.length>0){t.push(``,`## Speaker Notes`);for(let n of e.speakerNotes){let e=n.timestampMs===void 0?``:` \`${S(n.timestampMs)}\``,r=n.category===`action`?n.completed?`- [x]`:`- [ ]`:`-`;t.push(`${r} **[${m[n.category].shortLabel}] ${n.speakerName}**${e}: ${n.content}`)}}if(e.segments.length>0){t.push(``,`## Transcript`);for(let n of e.segments)t.push(`- **[${S(n.startMs)}] ${n.speakerName}:** ${n.text}`),n.note&&n.note.trim()&&t.push(`  - _Note:_ ${n.note.trim()}`)}return t.join(`
`)}function le(e){let t=[];if(t.push(e.title),t.push(`${C(e.createdAt)} | Duration: ${S(e.durationMs)}`),t.push(``),e.summaryNotes.trim()&&(t.push(`SUMMARY NOTES:`),t.push(e.summaryNotes.trim()),t.push(``)),e.speakerNotes.length>0){t.push(`SPEAKER NOTES:`);for(let n of e.speakerNotes){let e=n.timestampMs===void 0?``:`[${S(n.timestampMs)}] `,r=n.category===`action`?n.completed?`[DONE] `:`[TODO] `:``;t.push(`- ${r}${e}${n.speakerName} (${m[n.category].shortLabel}): ${n.content}`)}t.push(``)}if(e.segments.length>0){t.push(`TRANSCRIPT:`);for(let n of e.segments)t.push(`[${S(n.startMs)}] ${n.speakerName}: ${n.text}`),n.note&&n.note.trim()&&t.push(`   Note: ${n.note.trim()}`)}return t.join(`
`)}function ue(e){if(!v(e))return null;let t=b(e.id);if(!t)return null;let n=typeof e.createdAt==`number`&&Number.isFinite(e.createdAt)?e.createdAt:Date.now(),r=typeof e.updatedAt==`number`&&Number.isFinite(e.updatedAt)?e.updatedAt:n,i=Array.isArray(e.speakers)?e.speakers:[],a=[],o=new Set;for(let e=0;e<i.length;e+=1){let t=i[e];if(!v(t))continue;let n=b(t.id)||`spk-${e+1}`;o.has(n)||(o.add(n),a.push({id:n,name:b(t.name)||`Speaker ${a.length+1}`,role:b(t.role)||void 0,color:b(t.color)||re(a.length)}))}let s=a.length>0?a:ie(),c=new Map(s.map(e=>[e.id,e])),l=Array.isArray(e.segments)?e.segments:[],u=[];for(let e of l){if(!v(e))continue;let t=typeof e.text==`string`?e.text.trim():``;if(!t)continue;let n=b(e.speakerId)||s[0].id,r=c.get(n),i=typeof e.startMs==`number`&&Number.isFinite(e.startMs)&&e.startMs>=0?e.startMs:0,a=typeof e.endMs==`number`&&Number.isFinite(e.endMs)&&e.endMs>=i?e.endMs:i+2e3;u.push({id:b(e.id)||y(`seg`),speakerId:r?r.id:n,speakerName:r?.name||b(e.speakerName)||`Speaker 1`,startMs:i,endMs:a,text:t,note:typeof e.note==`string`&&e.note.trim()?e.note.trim():void 0,confidence:typeof e.confidence==`number`&&Number.isFinite(e.confidence)?ne(e.confidence):void 0,edited:!!e.edited})}let d=Array.isArray(e.speakerNotes)?e.speakerNotes:[],f=[];for(let e of d){if(!v(e))continue;let t=typeof e.content==`string`?e.content.trim():``;if(!t)continue;let i=b(e.category),a=i===`action`||i===`decision`||i===`question`||i===`note`?i:`note`,o=b(e.speakerId)||null,s=o?c.get(o):void 0;f.push({id:b(e.id)||y(`note`),speakerId:s?s.id:o,speakerName:s?.name||b(e.speakerName)||`General`,category:a,content:t,timestampMs:typeof e.timestampMs==`number`&&Number.isFinite(e.timestampMs)&&e.timestampMs>=0?e.timestampMs:void 0,completed:!!e.completed,createdAt:typeof e.createdAt==`number`&&Number.isFinite(e.createdAt)?e.createdAt:n,updatedAt:typeof e.updatedAt==`number`&&Number.isFinite(e.updatedAt)?e.updatedAt:r})}let p=b(e.status),m=p===`recording`||p===`paused`||p===`transcribing`||p===`ready`||p===`error`||p===`idle`?p:u.length>0?`ready`:`idle`,h=typeof e.durationMs==`number`&&Number.isFinite(e.durationMs)&&e.durationMs>=0?e.durationMs:u.length>0?Math.max(...u.map(e=>e.endMs)):0,g=Array.isArray(e.waveform)?e.waveform.map(e=>ne(typeof e==`number`?e:.2)).slice(0,64):x(t),_=b(e.audioUrl),ee=_&&(_.startsWith(`blob:`)||_.startsWith(`data:audio/`)||_.startsWith(`https://`)||_.startsWith(`http://`)||_.startsWith(`file://`))?_:null;return{id:t,title:b(e.title)||`Untitled Call`,source:e.source===`upload`?`upload`:`live`,status:m,createdAt:n,updatedAt:r,durationMs:h,audioUrl:ee,audioMimeType:b(e.audioMimeType)||null,fileName:b(e.fileName)||null,fileSizeBytes:typeof e.fileSizeBytes==`number`&&Number.isFinite(e.fileSizeBytes)?e.fileSizeBytes:null,waveform:g.length>0?g:x(t),language:b(e.language)||`auto`,sttProvider:b(e.sttProvider)||null,sttModel:b(e.sttModel)||null,speakers:s,segments:u,speakerNotes:f,summaryNotes:typeof e.summaryNotes==`string`?e.summaryNotes:``,error:b(e.error)||null}}function de(e,t=d){let n=e.getChannelData(0);if(!n||n.length===0||t<=0)return x(`audio`,t);let r=Math.max(1,Math.floor(n.length/t)),i=[],a=0;for(let e=0;e<t;e+=1){let t=e*r,o=Math.min(n.length,t+r),s=0,c=Math.max(1,Math.floor((o-t)/64));for(let e=t;e<o;e+=c){let t=Math.abs(n[e]??0);t>s&&(s=t)}s>a&&(a=s),i.push(s)}let o=a>.01?a:1;return i.map(e=>Number(Math.max(.08,ne(e/o)).toFixed(3)))}function et(e){if(e.type&&(e.type.startsWith(`audio/`)||e.type===`video/webm`||e.type===`video/mp4`))return!0;let t=e.name.split(`.`).pop()?.toLowerCase()??``;return g.has(t)}async function tt(e,t){let n=x(String(e.size)),r=globalThis.AudioContext??globalThis.webkitAudioContext;if(r&&typeof e.arrayBuffer==`function`&&e.size<=36700160){let t=null;try{if(t=new r,typeof t.decodeAudioData==`function`){let n=await e.arrayBuffer(),r=await Promise.race([t.decodeAudioData(n.slice(0)),new Promise(e=>setTimeout(()=>e(null),4e3))]);if(r&&Number.isFinite(r.duration))return{durationMs:Math.round(r.duration*1e3),waveform:de(r)}}}catch{}finally{t&&typeof t.close==`function`&&await t.close().catch(()=>void 0)}}if(typeof Audio<`u`&&t)try{return{durationMs:await new Promise(e=>{let n=new Audio,r=!1,i=t=>{r||(r=!0,n.onloadedmetadata=null,n.onerror=null,n.src=``,e(t))},a=setTimeout(()=>i(0),1500);n.preload=`metadata`,n.onloadedmetadata=()=>{clearTimeout(a);let e=Number.isFinite(n.duration)&&n.duration>0?Math.round(n.duration*1e3):0;i(e)},n.onerror=()=>{clearTimeout(a),i(0)},n.src=t}),waveform:n}}catch{return{durationMs:0,waveform:n}}return{durationMs:0,waveform:n}}function nt(e){if(!v(e))return{};let t={};if(v(e.transcription)){let n=e.transcription;typeof n.sttProvider==`string`&&n.sttProvider.trim()&&(t.sttProvider=n.sttProvider.trim()),typeof n.sttModel==`string`&&n.sttModel.trim()&&(t.sttModel=n.sttModel.trim()),typeof n.language==`string`&&n.language.trim()&&(t.language=n.language.trim()),typeof n.openaiApiKey==`string`&&(t.openaiApiKey=n.openaiApiKey.trim()),typeof n.groqApiKey==`string`&&(t.groqApiKey=n.groqApiKey.trim()),typeof n.deepgramApiKey==`string`&&(t.deepgramApiKey=n.deepgramApiKey.trim()),typeof n.customEndpointUrl==`string`&&(t.customEndpointUrl=n.customEndpointUrl.trim())}if(v(e.formatting)){let n=e.formatting;typeof n.llmProvider==`string`&&n.llmProvider.trim()&&(t.llmProvider=n.llmProvider.trim()),typeof n.llmModel==`string`&&n.llmModel.trim()&&(t.llmModel=n.llmModel.trim()),typeof n.anthropicApiKey==`string`&&(t.anthropicApiKey=n.anthropicApiKey.trim()),typeof n.ollamaBaseUrl==`string`&&n.ollamaBaseUrl.trim()&&(t.ollamaBaseUrl=n.ollamaBaseUrl.trim()),typeof n.customLlmEndpointUrl==`string`&&(t.customLlmEndpointUrl=n.customLlmEndpointUrl.trim())}return typeof e.provider==`string`&&!t.sttProvider&&(t.sttProvider=e.provider.trim()),typeof e.openaiApiKey==`string`&&!t.openaiApiKey&&(t.openaiApiKey=e.openaiApiKey.trim()),typeof e.groqApiKey==`string`&&!t.groqApiKey&&(t.groqApiKey=e.groqApiKey.trim()),t}async function rt(){let e={..._};try{if(typeof window<`u`&&window.localStorage){let t=window.localStorage.getItem(c);t&&Object.assign(e,nt(JSON.parse(t)))}}catch{}try{let t=te(),n=t?.settings?.get?await t.settings.get():t?.invoke?await t.invoke(`settings:get`):null;n&&Object.assign(e,nt(n))}catch{}return e}function it(){if(typeof window>`u`)return[];try{let e=window.localStorage.getItem(s);if(!e)return[];let t=JSON.parse(e);return Array.isArray(t)?t.map(e=>ue(e)).filter(e=>e!==null).sort((e,t)=>t.createdAt-e.createdAt):[]}catch{return[]}}function at(e){if(typeof window<`u`)try{let t=e.slice(0,60).map(e=>({...e,audioUrl:e.audioUrl&&e.audioUrl.startsWith(`blob:`)?null:e.audioUrl,status:e.status===`recording`||e.status===`paused`||e.status===`transcribing`?e.segments.length>0?`ready`:`idle`:e.status}));window.localStorage.setItem(s,JSON.stringify(t))}catch{}}async function ot(e){if(!e)return!1;if(typeof navigator<`u`&&navigator.clipboard?.writeText)try{return await navigator.clipboard.writeText(e),!0}catch{}if(typeof document<`u`){let t=document.createElement(`textarea`);t.value=e,t.setAttribute(`readonly`,``),t.style.position=`fixed`,t.style.opacity=`0`,t.style.pointerEvents=`none`,document.body.appendChild(t),t.select();try{return document.execCommand(`copy`)}catch{return!1}finally{document.body.removeChild(t)}}return!1}function st(e,t,n){if(typeof document>`u`||typeof URL>`u`)return;let r=new Blob([t],{type:n}),i=URL.createObjectURL(r),a=document.createElement(`a`);a.href=i,a.download=e,document.body.appendChild(a),a.click(),document.body.removeChild(a),URL.revokeObjectURL(i)}function ct(e){return e.toLowerCase().replace(/[^a-z0-9]+/g,`-`).replace(/^-+|-+$/g,``).slice(0,48)||`call-notes`}function T(e,t,n){if(!v(e))return{text:``,provider:t,model:n};let r=Array.isArray(e.segments)?e.segments:[],i=[];for(let e of r){if(!v(e))continue;let t=typeof e.text==`string`?e.text.trim():``;if(!t)continue;let n=typeof e.start==`number`&&Number.isFinite(e.start)?e.start:0,r=typeof e.end==`number`&&Number.isFinite(e.end)?e.end:n+2;i.push({speakerName:typeof e.speaker==`string`?e.speaker:void 0,startMs:Math.max(0,Math.round(n*1e3)),endMs:Math.max(0,Math.round(r*1e3)),text:t})}return{text:typeof e.text==`string`?e.text.trim():void 0,segments:i.length>0?i:void 0,language:typeof e.language==`string`?e.language:void 0,provider:t,model:n}}function lt(e,t){if(!v(e))return{text:``,provider:`deepgram`,model:t};let n=v(e.results)?e.results:null;if(!n)return{text:``,provider:`deepgram`,model:t};let r=Array.isArray(n.utterances)?n.utterances:[];if(r.length>0){let e=[];for(let t of r){if(!v(t))continue;let n=typeof t.transcript==`string`?t.transcript.trim():``;if(!n)continue;let r=typeof t.start==`number`&&Number.isFinite(t.start)?t.start:0,i=typeof t.end==`number`&&Number.isFinite(t.end)?t.end:r+2,a=typeof t.speaker==`number`&&Number.isFinite(t.speaker)?t.speaker:0;e.push({speakerName:`Speaker ${a+1}`,startMs:Math.max(0,Math.round(r*1e3)),endMs:Math.max(0,Math.round(i*1e3)),text:n,confidence:typeof t.confidence==`number`?t.confidence:void 0})}if(e.length>0)return{segments:e,provider:`deepgram`,model:t}}let i=Array.isArray(n.channels)?n.channels:[],a=v(i[0])&&Array.isArray(i[0].alternatives)?i[0].alternatives[0]:null;return{text:v(a)&&typeof a.transcript==`string`?a.transcript.trim():``,provider:`deepgram`,model:t}}async function ut(e){let{blob:t,fileName:n,mimeType:r,language:i,config:a}=e;if(t.size===0)throw Error(`Audio recording is empty.`);let o=a.sttProvider;if(o===`deepgram`&&a.deepgramApiKey||!a.openaiApiKey&&!a.groqApiKey&&!a.customEndpointUrl&&a.deepgramApiKey){let e=a.sttModel||`nova-2`,n=new URLSearchParams({model:e,smart_format:`true`,diarize:`true`,utterances:`true`});i&&i!==`auto`?n.set(`language`,i):n.set(`detect_language`,`true`);let o=await fetch(`https://api.deepgram.com/v1/listen?${n.toString()}`,{method:`POST`,headers:{Authorization:`Token ${a.deepgramApiKey}`,"Content-Type":r||`audio/wav`},body:t});if(!o.ok){let e=await o.text().catch(()=>``);throw Error(`Deepgram transcription failed (${o.status}): ${e.slice(0,160)}`)}return lt(await o.json(),e)}if(o===`custom`&&a.customEndpointUrl){let e=new FormData;e.append(`file`,t,n||`call.wav`),a.sttModel&&e.append(`model`,a.sttModel),i&&i!==`auto`&&e.append(`language`,i);let r=await fetch(a.customEndpointUrl,{method:`POST`,body:e});if(!r.ok){let e=await r.text().catch(()=>``);throw Error(`Custom STT endpoint failed (${r.status}): ${e.slice(0,160)}`)}return T(await r.json(),`custom`,a.sttModel||`custom`)}if(o===`groq`&&a.groqApiKey||!a.openaiApiKey&&a.groqApiKey){if(t.size>u)throw Error(`Audio exceeds Groq 25 MB upload limit. Split or compress the file first.`);let e=a.sttModel&&a.sttModel.includes(`whisper`)?a.sttModel:`whisper-large-v3-turbo`,r=new FormData;r.append(`file`,t,n||`call.wav`),r.append(`model`,e),r.append(`response_format`,`verbose_json`),i&&i!==`auto`&&r.append(`language`,i);let o=await fetch(`https://api.groq.com/openai/v1/audio/transcriptions`,{method:`POST`,headers:{Authorization:`Bearer ${a.groqApiKey}`},body:r});if(!o.ok){let e=await o.text().catch(()=>``);throw Error(`Groq transcription failed (${o.status}): ${e.slice(0,160)}`)}return T(await o.json(),`groq`,e)}if(a.openaiApiKey){if(t.size>u)throw Error(`Audio exceeds OpenAI 25 MB upload limit. Split or compress the file first.`);let e=a.sttModel||`whisper-1`,r=e===`whisper-1`,o=new FormData;o.append(`file`,t,n||`call.wav`),o.append(`model`,e),o.append(`response_format`,r?`verbose_json`:`json`),i&&i!==`auto`&&o.append(`language`,i);let s=await fetch(`https://api.openai.com/v1/audio/transcriptions`,{method:`POST`,headers:{Authorization:`Bearer ${a.openaiApiKey}`},body:o});if(!s.ok){let e=await s.text().catch(()=>``);throw Error(`OpenAI transcription failed (${s.status}): ${e.slice(0,160)}`)}return T(await s.json(),`openai`,e)}throw Error(`No transcription API key or custom STT endpoint configured. Add an OpenAI, Groq, or Deepgram key in Settings, or use live mic dictation & speaker notes.`)}function dt(e,t){let n=[...e.speakers],r=new Map(n.map(e=>[e.name.toLowerCase(),e])),i=e=>{let t=b(e);if(!t)return n[0];let i=r.get(t.toLowerCase());if(i)return i;let a={id:y(`spk`),name:t,color:re(n.length)};return n.push(a),r.set(t.toLowerCase(),a),a};if(Array.isArray(t.speakers))for(let e of t.speakers){let t=i(e.name);e.role&&!t.role&&(t.role=e.role)}let a=[];if(Array.isArray(t.segments)&&t.segments.length>0)a=t.segments.map((e,t)=>{let n=e.text.trim();if(!n)return null;let r=i(e.speakerName),a=typeof e.startMs==`number`&&Number.isFinite(e.startMs)&&e.startMs>=0?e.startMs:t*3e3,o=typeof e.endMs==`number`&&Number.isFinite(e.endMs)&&e.endMs>=a?e.endMs:a+2500;return{id:y(`seg`),speakerId:r.id,speakerName:r.name,startMs:a,endMs:o,text:n,confidence:e.confidence}}).filter(e=>e!==null);else if(typeof t.text==`string`&&t.text.trim()){let e=oe(t.text,n);n.splice(0,n.length,...e.speakers),a=e.segments}let o=a.length>0?Math.max(...a.map(e=>e.endMs)):0;return{...e,status:`ready`,updatedAt:Date.now(),durationMs:Math.max(e.durationMs,o),language:t.language||e.language,sttProvider:t.provider||e.sttProvider,sttModel:t.model||e.sttModel,speakers:n,segments:a.length>0?a:e.segments,error:null}}function en({size:e=16}){return o.jsx(`svg`,{width:e,height:e,viewBox:`0 0 20 20`,fill:`none`,"aria-hidden":`true`,children:o.jsx(`path`,{d:`M4.2 3.5h2.6a1 1 0 01.98.8l.55 2.75a1 1 0 01-.28.9L6.7 9.3a11.2 11.2 0 004 4l1.35-1.35a1 1 0 01.9-.28l2.75.55a1 1 0 01.8.98v2.6a1.2 1.2 0 01-1.2 1.2C8.9 17 3 11.1 3 4.7a1.2 1.2 0 011.2-1.2z`,stroke:`currentColor`,strokeWidth:`1.55`,strokeLinecap:`round`,strokeLinejoin:`round`})})}function tn({size:e=15}){return o.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 20 20`,fill:`none`,"aria-hidden":`true`,children:[o.jsx(`rect`,{x:`7.25`,y:`2.75`,width:`5.5`,height:`9.25`,rx:`2.75`,stroke:`currentColor`,strokeWidth:`1.6`}),o.jsx(`path`,{d:`M4.5 9.75a5.5 5.5 0 0011 0M10 15.25v2.25M7.25 17.5h5.5`,stroke:`currentColor`,strokeWidth:`1.6`,strokeLinecap:`round`})]})}function nn({size:e=14}){return o.jsx(`svg`,{width:e,height:e,viewBox:`0 0 16 16`,fill:`currentColor`,"aria-hidden":`true`,children:o.jsx(`rect`,{x:`3.5`,y:`3.5`,width:`9`,height:`9`,rx:`1.8`})})}function rn({size:e=14}){return o.jsx(`svg`,{width:e,height:e,viewBox:`0 0 16 16`,fill:`currentColor`,"aria-hidden":`true`,children:o.jsx(`path`,{d:`M4.5 3.15a.65.65 0 01.98-.56l7.5 4.85a.65.65 0 010 1.12l-7.5 4.85a.65.65 0 01-.98-.56V3.15z`})})}function an({size:e=14}){return o.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 16 16`,fill:`currentColor`,"aria-hidden":`true`,children:[o.jsx(`rect`,{x:`4`,y:`3`,width:`2.75`,height:`10`,rx:`0.9`}),o.jsx(`rect`,{x:`9.25`,y:`3`,width:`2.75`,height:`10`,rx:`0.9`})]})}function on({size:e=15}){return o.jsx(`svg`,{width:e,height:e,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:o.jsx(`path`,{d:`M8 10.75V3m0 0L5.25 5.75M8 3l2.75 2.75M3 12.75h10`,stroke:`currentColor`,strokeWidth:`1.45`,strokeLinecap:`round`,strokeLinejoin:`round`})})}function sn({size:e=14}){return o.jsx(`svg`,{width:e,height:e,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:o.jsx(`path`,{d:`M8 2.5v7.25m0 0L5.25 7m2.75 2.75L10.75 7M3 12.75h10`,stroke:`currentColor`,strokeWidth:`1.45`,strokeLinecap:`round`,strokeLinejoin:`round`})})}function cn({size:e=14}){return o.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:[o.jsx(`rect`,{x:`5.5`,y:`5.5`,width:`8`,height:`8.5`,rx:`1.6`,stroke:`currentColor`,strokeWidth:`1.4`}),o.jsx(`path`,{d:`M10.5 5.5V3.6A1.6 1.6 0 008.9 2H3.6A1.6 1.6 0 002 3.6v6.3a1.6 1.6 0 001.6 1.6h1.9`,stroke:`currentColor`,strokeWidth:`1.4`})]})}function ln({size:e=14}){return o.jsx(`svg`,{width:e,height:e,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:o.jsx(`path`,{d:`M3.2 8.4l3.1 3.1 6.5-6.8`,stroke:`currentColor`,strokeWidth:`1.75`,strokeLinecap:`round`,strokeLinejoin:`round`})})}function un({size:e=14}){return o.jsx(`svg`,{width:e,height:e,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:o.jsx(`path`,{d:`M2.75 4.25h10.5M6 4.25V2.9c0-.5.4-.9.9-.9h2.2c.5 0 .9.4.9.9v1.35M4.25 4.25l.65 8.5c.05.7.63 1.25 1.34 1.25h3.52c.71 0 1.29-.55 1.34-1.25l.65-8.5`,stroke:`currentColor`,strokeWidth:`1.35`,strokeLinecap:`round`,strokeLinejoin:`round`})})}function dn({size:e=14}){return o.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 20 20`,fill:`none`,"aria-hidden":`true`,children:[o.jsx(`circle`,{cx:`9`,cy:`9`,r:`5.5`,stroke:`currentColor`,strokeWidth:`1.65`}),o.jsx(`path`,{d:`M13.2 13.2L17 17`,stroke:`currentColor`,strokeWidth:`1.65`,strokeLinecap:`round`})]})}function er({size:e=14}){return o.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:[o.jsx(`path`,{d:`M8 2l1.25 3.25L12.5 6.5 9.25 7.75 8 11 6.75 7.75 3.5 6.5l3.25-1.25L8 2z`,stroke:`currentColor`,strokeWidth:`1.35`,strokeLinejoin:`round`}),o.jsx(`path`,{d:`M12.5 11.25v2.5M11.25 12.5h2.5`,stroke:`currentColor`,strokeWidth:`1.35`,strokeLinecap:`round`})]})}function tr({size:e=14}){return o.jsx(`svg`,{width:e,height:e,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:o.jsx(`path`,{d:`M8 3v10M3 8h10`,stroke:`currentColor`,strokeWidth:`1.65`,strokeLinecap:`round`})})}function nr({size:e=13}){return o.jsx(`svg`,{width:e,height:e,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:o.jsx(`path`,{d:`M4 4l8 8M12 4l-8 8`,stroke:`currentColor`,strokeWidth:`1.65`,strokeLinecap:`round`})})}function rr({size:e=14}){return o.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:[o.jsx(`circle`,{cx:`6`,cy:`5.2`,r:`2.2`,stroke:`currentColor`,strokeWidth:`1.35`}),o.jsx(`path`,{d:`M2.2 13c.4-2.1 1.9-3.2 3.8-3.2s3.4 1.1 3.8 3.2`,stroke:`currentColor`,strokeWidth:`1.35`,strokeLinecap:`round`}),o.jsx(`circle`,{cx:`11.4`,cy:`5.8`,r:`1.7`,stroke:`currentColor`,strokeWidth:`1.25`}),o.jsx(`path`,{d:`M10.8 10.1c1.3.2 2.4 1.1 2.8 2.9`,stroke:`currentColor`,strokeWidth:`1.25`,strokeLinecap:`round`})]})}function ir({size:e=14}){return o.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 16 16`,fill:`none`,"aria-hidden":`true`,children:[o.jsx(`rect`,{x:`2.75`,y:`2.25`,width:`10.5`,height:`11.5`,rx:`1.8`,stroke:`currentColor`,strokeWidth:`1.35`}),o.jsx(`path`,{d:`M5.25 5.5h5.5M5.25 8h5.5M5.25 10.5h3.5`,stroke:`currentColor`,strokeWidth:`1.35`,strokeLinecap:`round`})]})}function ar({calls:e,initialCalls:r,initialSelectedId:i=null,autoTranscribeOnStop:s=!0,autoTranscribeOnUpload:c=!0,onStartCall:u,onStopCall:g,onUploadAudio:b,onTranscribe:w,onGenerateNotes:de,onSaveCall:T,onDeleteCall:lt,onExportCall:ar,className:sr}){let cr=e!==void 0,lr=a.useId(),ur=a.useId(),[dr,ei]=a.useState(()=>{if(e!==void 0)return[];let t=it();return t.length>0?t:r&&r.length>0?r.map(e=>ue(e)).filter(e=>e!==null).sort((e,t)=>t.createdAt-e.createdAt):[]}),ti=a.useMemo(()=>e?e.map(e=>ue(e)).filter(e=>e!==null):[],[e]),E=cr?ti:dr,[D,O]=a.useState(()=>i||(E[0]?.id??null)),[ni,ri]=a.useState(``),[k,ii]=a.useState(`all`),[A,ai]=a.useState(`split`),[oi,si]=a.useState(``),[ci,li]=a.useState(`all`),[j,ui]=a.useState(`all`),[di,ea]=a.useState(`all`),[ta,na]=a.useState([]),[ra,ia]=a.useState(``),[M,aa]=a.useState(`auto`),[oa,sa]=a.useState(_),[N,ca]=a.useState(null),[P,la]=a.useState(!1),[F,ua]=a.useState(0),[da,eo]=a.useState(()=>Array(24).fill(.12)),[to,I]=a.useState(`spk-1`),[no,ro]=a.useState(``),[io,ao]=a.useState(!1),[L,R]=a.useState(!1),[z,oo]=a.useState(0),[so,co]=a.useState(0),[lo,uo]=a.useState(1),[es,ts]=a.useState(null),[ns,rs]=a.useState(``),[is,as]=a.useState(``),[os,ss]=a.useState(`spk-1`),[cs,ls]=a.useState(``),[us,ds]=a.useState(``),[ec,tc]=a.useState(null),[nc,rc]=a.useState(``),[ic,ac]=a.useState(`general`),[oc,sc]=a.useState(`note`),[cc,lc]=a.useState(``),[uc,dc]=a.useState(!0),[el,tl]=a.useState(!1),[nl,rl]=a.useState(``),[il,al]=a.useState(null),[ol,sl]=a.useState(!1),[cl,ll]=a.useState(null),B=a.useRef(!0),V=a.useRef(E);V.current=E;let H=a.useRef(null),U=a.useRef(null),ul=a.useRef(null),dl=a.useRef(null),eu=a.useRef(new Map),W=a.useRef(new Set),G=a.useRef(null),tu=a.useRef(to);tu.current=to;let K=a.useRef(null),q=a.useRef(0),nu=a.useRef(!1);nu.current=P;let ru=a.useRef(null),iu=a.useRef(null),J=a.useCallback((e,t)=>{if(!B.current)return;let n=Date.now();ll({id:n,kind:e,text:t}),ru.current!==null&&typeof window<`u`&&window.clearTimeout(ru.current),typeof window<`u`&&(ru.current=window.setTimeout(()=>{B.current&&ll(e=>e?.id===n?null:e)},4500))},[]),Y=a.useCallback((e,t)=>{if(!cr){let t=e(V.current);V.current=t,ei(t),at(t)}t&&T&&Promise.resolve(T(t)).catch(()=>void 0)},[cr,T]),X=a.useCallback((e,t)=>{let n;if(cr){let r=V.current.find(t=>t.id===e);return r&&(n=t(r),T&&Promise.resolve(T(n)).catch(()=>void 0)),n}let r=V.current.map(r=>r.id===e?n=t(r):r);return V.current=r,ei(r),at(r),n&&T&&Promise.resolve(T(n)).catch(()=>void 0),n},[cr,T]);a.useEffect(()=>{B.current=!0,rt().then(e=>{B.current&&(sa(e),e.language&&aa(e.language))}),(async()=>{try{let e=te();if(e?.audio?.listDevices){let t=await e.audio.listDevices();if(B.current&&Array.isArray(t)&&t.length>0){na(t.map(e=>({deviceId:e.deviceId,label:e.label,groupId:``,isDefault:!!e.isDefault})));return}}let n=await t().catch(()=>[]);B.current&&n.length>0&&na(n)}catch{}})();let e=te()?.events?.onSettingsChanged?.(e=>{let t=nt(e);B.current&&sa(e=>({...e,...t}))});return()=>{if(B.current=!1,typeof e==`function`&&e(),ru.current!==null&&typeof window<`u`&&window.clearTimeout(ru.current),iu.current!==null&&typeof window<`u`&&window.clearTimeout(iu.current),U.current){try{U.current.stop()}catch{}U.current=null}H.current&&=(H.current.cancel().catch(()=>void 0),null);for(let e of W.current)try{URL.revokeObjectURL(e)}catch{}W.current.clear()}},[]),a.useEffect(()=>{E.length===0?O(null):D&&E.some(e=>e.id===D)||O(E[0].id)},[E,D]);let Z=a.useMemo(()=>E.find(e=>e.id===D)??null,[E,D]);a.useEffect(()=>{R(!1),oo(0),co(Z?.durationMs??0),ts(null),si(``),li(`all`),ui(`all`),ea(`all`),al(null),Z&&Z.speakers.length>0&&(ss(Z.speakers[0].id),G.current!==Z.id&&I(Z.speakers[0].id))},[Z?.id]),a.useEffect(()=>{if(!N||P)return;let e=window.setInterval(()=>{if(K.current!==null){let e=q.current+(Date.now()-K.current);ua(e)}},250);return()=>window.clearInterval(e)},[N,P]);let au=a.useCallback(async(e,t,n)=>{let r=V.current.find(t=>t.id===e)??n;if(!r)return;let i=t??eu.current.get(e)??null;X(e,e=>({...e,status:`transcribing`,error:null,updatedAt:Date.now()}));try{let t=null;if(w)t=await w({call:r,audioBlob:i,fileName:r.fileName||`${ct(r.title)}.wav`,mimeType:r.audioMimeType||i?.type||`audio/wav`,language:r.language||M});else if(i){let e=await rt();B.current&&sa(e),t=await ut({blob:i,fileName:r.fileName||`${ct(r.title)}.wav`,mimeType:r.audioMimeType||i.type||`audio/wav`,language:r.language||M,config:e})}else throw Error(`Audio buffer is no longer in memory (re-upload the file or record a new call to re-transcribe).`);if(!B.current)return;t&&(t.text||t.segments&&t.segments.length>0)?(X(e,e=>dt(e,t)),J(`success`,`Call transcribed cleanly.`)):(X(e,e=>({...e,status:`ready`,updatedAt:Date.now(),error:null})),J(`info`,`Transcription finished with no new speech segments.`))}catch(t){if(!B.current)return;let n=t instanceof Error?t.message:`Transcription failed.`,r=V.current.find(t=>t.id===e),i=!!(r&&r.segments.length>0);X(e,e=>({...e,status:i?`ready`:`error`,error:n,updatedAt:Date.now()})),J(i?`info`:`error`,n)}},[w,M,J,X]),ou=a.useCallback((e,t)=>{let n=ee(),r=n?.SpeechRecognition??n?.webkitSpeechRecognition;if(r)try{let n=new r;n.continuous=!0,n.interimResults=!0,n.lang=t&&t!==`auto`?t:navigator.language||`en-US`,n.onresult=t=>{if(!B.current||G.current!==e)return;let n=``,r=[];for(let e=t.resultIndex;e<t.results.length;e+=1){let i=t.results[e],a=i[0],o=a?.transcript??``;o.trim()&&(i.isFinal?r.push({text:o.trim(),confidence:a?.confidence}):n+=o)}if(ro(n.trim()),r.length>0){let t=K.current===null?q.current:q.current+(Date.now()-K.current);X(e,e=>{let n=e.speakers.find(e=>e.id===tu.current)??e.speakers[0],i=r.map((e,r)=>{let i=Math.max(1200,e.text.split(/\s+/).length*360),a=Math.max(0,t-i+r*200);return{id:y(`seg`),speakerId:n.id,speakerName:n.name,startMs:a,endMs:Math.max(a+600,t),text:e.text,confidence:e.confidence}});return{...e,segments:[...e.segments,...i],updatedAt:Date.now()}})}},n.onerror=()=>{},n.onend=()=>{B.current&&G.current===e&&!nu.current&&ro(``)},U.current=n,n.start()}catch{U.current=null}},[X]),su=a.useCallback(async()=>{if(N)return;let e=Date.now(),t=y(`call`),r=`Call — ${new Date(e).toLocaleTimeString([],{hour:`numeric`,minute:`2-digit`})}`,i=ie(),a={id:t,title:r,source:`live`,status:`recording`,createdAt:e,updatedAt:e,durationMs:0,audioUrl:null,audioMimeType:`audio/wav`,fileName:`${ct(r)}.wav`,fileSizeBytes:null,waveform:Array(d).fill(.14),language:M,sttProvider:null,sttModel:null,speakers:i,segments:[],speakerNotes:[],summaryNotes:``,error:null};if(G.current=t,K.current=e,q.current=0,ca(t),la(!1),ua(0),I(i[0].id),ro(``),O(t),Y(e=>[a,...e],a),u)try{await u({callId:t,title:r,deviceId:ra||void 0})}catch(e){let n=e instanceof Error?e.message:`Unable to start call.`;X(t,e=>({...e,status:`error`,error:n})),G.current=null,ca(null),J(`error`,n);return}if(typeof navigator<`u`&&navigator.mediaDevices?.getUserMedia)try{let e=n({format:`wav`,sampleRate:16e3,channelCount:1,deviceId:ra||void 0,waveformBars:24,onLevel:e=>{B.current&&G.current===t&&eo(e.bars)},onError:e=>{B.current&&J(`error`,e.message)},onTrackEnded:()=>{B.current&&J(`info`,`Microphone input disconnected.`)}});H.current=e,await e.start()}catch(e){H.current=null;let t=e instanceof Error?e.message:`Microphone unavailable — you can still take live speaker notes.`;u||J(`info`,`${t} Recording timer & speaker notes remain active.`)}else u||J(`info`,`Microphone capture unavailable in this environment — speaker notes & timer remain active.`);ou(t,M)},[N,Y,u,ra,M,J,ou,X]),cu=a.useCallback(async()=>{let e=G.current;if(e){if(P){if(K.current=Date.now(),la(!1),H.current&&H.current.getState()===`paused`)try{H.current.resume()}catch{}let t=V.current.find(t=>t.id===e);ou(e,t?.language||M),X(e,e=>({...e,status:`recording`,updatedAt:Date.now()}))}else{if(K.current!==null&&(q.current+=Date.now()-K.current,K.current=null),la(!0),ua(q.current),H.current&&H.current.getState()===`recording`)try{H.current.pause()}catch{}if(U.current){try{U.current.stop()}catch{}U.current=null}X(e,e=>({...e,status:`paused`,durationMs:q.current,updatedAt:Date.now()}))}}},[P,M,ou,X]),lu=a.useCallback(async()=>{let e=G.current;if(!e)return;K.current!==null&&(q.current+=Date.now()-K.current,K.current=null);let t=Math.max(q.current,F);if(G.current=null,ca(null),la(!1),ro(``),U.current){try{U.current.stop()}catch{}U.current=null}let n=null;if(H.current){let e=H.current;H.current=null,e.getState()===`recording`||e.getState()===`paused`?n=await e.stop().catch(()=>null):await e.cancel().catch(()=>void 0)}let r=n?.blob??null,i=Math.max(t,n?.durationMs??0),a=null,o=x(e);if(r&&r.size>0&&typeof URL<`u`){eu.current.set(e,r),a=URL.createObjectURL(r),W.current.add(a);let t=await tt(r,a).catch(()=>null);t&&t.waveform.length>0&&(o=t.waveform)}if(g&&await Promise.resolve(g({callId:e,blob:r,durationMs:i})).catch(()=>void 0),B.current&&(X(e,e=>({...e,status:`ready`,durationMs:i,audioUrl:a??e.audioUrl,audioMimeType:n?.mimeType??e.audioMimeType,fileSizeBytes:r?r.size:e.fileSizeBytes,waveform:o,updatedAt:Date.now()})),s&&(r||w))){let t=V.current.find(t=>t.id===e);if((r&&r.size>0||w)&&t){let t=await rt(),n=!!(t.openaiApiKey||t.groqApiKey||t.deepgramApiKey||t.customEndpointUrl);(w||n)&&await au(e,r)}}},[s,g,w,F,au,X]),uu=a.useCallback(async e=>{let t=Array.from(e);if(t.length!==0)for(let e of t){if(!et(e)){J(`error`,`Unsupported file "${e.name}". Please upload WAV, MP3, M4A, OGG, FLAC, or WebM audio.`);continue}if(e.size===0){J(`error`,`"${e.name}" is empty (0 bytes).`);continue}if(e.size>l){J(`error`,`"${e.name}" exceeds the 100 MB upload limit.`);continue}let t=y(`call`),n=Date.now(),r=e.name.replace(/\.[^.]+$/,``)||`Uploaded Call`,i=typeof URL<`u`&&typeof URL.createObjectURL==`function`?URL.createObjectURL(e):null;i&&W.current.add(i),eu.current.set(t,e);let a={id:t,title:r,source:`upload`,status:c?`transcribing`:`ready`,createdAt:n,updatedAt:n,durationMs:0,audioUrl:i,audioMimeType:e.type||`audio/mpeg`,fileName:e.name,fileSizeBytes:e.size,waveform:x(e.name),language:M,sttProvider:null,sttModel:null,speakers:ie(),segments:[],speakerNotes:[],summaryNotes:``,error:null},o=a;if(b)try{let n=await b(e,a);if(n&&v(n)){let e=ue({...a,...n,id:t});e&&(o=e)}}catch(e){let t=e instanceof Error?e.message:`Upload processing failed.`;o={...a,status:`error`,error:t}}Y(e=>[o,...e],o),O(t),tt(e,i??``).then(e=>{B.current&&(e.durationMs>0||e.waveform.length>0)&&X(t,t=>({...t,durationMs:Math.max(t.durationMs,e.durationMs),waveform:e.waveform.length>0?e.waveform:t.waveform}))}).catch(()=>void 0),c&&o.status!==`error`&&await au(t,e,o)}},[c,Y,b,au,M,J,X]),du=a.useCallback(e=>{e.target.files&&e.target.files.length>0&&uu(e.target.files),e.target.value=``},[uu]),ed=a.useCallback(e=>{e.preventDefault(),e.stopPropagation(),ao(!1),e.dataTransfer?.files&&e.dataTransfer.files.length>0&&uu(e.dataTransfer.files)},[uu]),Q=a.useCallback(e=>{let t=Math.max(0,e);oo(t);let n=ul.current;if(n)try{n.currentTime=t/1e3,!L&&Z?.audioUrl&&n.play().then(()=>R(!0)).catch(()=>void 0)}catch{}},[L,Z?.audioUrl]),td=a.useCallback(()=>{let e=ul.current;e&&Z?.audioUrl&&(L?(e.pause(),R(!1)):(e.playbackRate=lo,e.play().then(()=>{B.current&&R(!0)}).catch(()=>{J(`error`,`Unable to play this audio format in the current window.`)})))},[L,lo,Z?.audioUrl,J]),nd=a.useCallback(()=>{let e=f[(f.indexOf(lo)+1)%f.length];uo(e),ul.current&&(ul.current.playbackRate=e)},[lo]),rd=a.useCallback(e=>{if(e?.preventDefault(),!Z)return;let t=us.trim()||`Speaker ${Z.speakers.length+1}`;if(Z.speakers.some(e=>e.name.toLowerCase()===t.toLowerCase())){J(`info`,`Speaker "${t}" is already in this call.`);return}let n={id:y(`spk`),name:t,color:re(Z.speakers.length)};X(Z.id,e=>({...e,speakers:[...e.speakers,n],updatedAt:Date.now()})),ds(``),N===Z.id&&I(n.id)},[N,us,Z,J,X]),id=a.useCallback(e=>{if(!Z)return;let t=nc.trim();tc(null),t&&X(Z.id,n=>({...n,speakers:n.speakers.map(n=>n.id===e?{...n,name:t}:n),segments:n.segments.map(n=>n.speakerId===e?{...n,speakerName:t}:n),speakerNotes:n.speakerNotes.map(n=>n.speakerId===e?{...n,speakerName:t}:n),updatedAt:Date.now()}))},[nc,Z,X]),ad=a.useCallback((e,t)=>{if(!Z)return;let n=Z.speakers.find(e=>e.id===t);n&&X(Z.id,t=>({...t,segments:t.segments.map(t=>t.id===e?{...t,speakerId:n.id,speakerName:n.name,edited:!0}:t),updatedAt:Date.now()}))},[Z,X]),od=a.useCallback(e=>{if(!Z)return;let t=ns.trim(),n=is.trim();ts(null),t&&X(Z.id,r=>({...r,segments:r.segments.map(r=>r.id===e?{...r,text:t,note:n||void 0,edited:!0}:r),updatedAt:Date.now()}))},[is,ns,Z,X]),sd=a.useCallback(e=>{Z&&X(Z.id,t=>({...t,segments:t.segments.filter(t=>t.id!==e),updatedAt:Date.now()}))},[Z,X]),cd=a.useCallback(e=>{if(e.preventDefault(),!Z)return;let t=cs.trim();if(!t)return;let n=Z.speakers.find(e=>e.id===os)??Z.speakers[0],r=Z.segments.length>0?Z.segments[Z.segments.length-1].endMs:0,i=N===Z.id?F:z>0?z:r,a=i+Math.max(2e3,t.split(/\s+/).length*380),o={id:y(`seg`),speakerId:n.id,speakerName:n.name,startMs:i,endMs:a,text:t,edited:!0};X(Z.id,e=>({...e,status:e.status===`idle`?`ready`:e.status,segments:[...e.segments,o],durationMs:Math.max(e.durationMs,a),updatedAt:Date.now()})),ls(``)},[N,os,cs,z,F,Z,X]),ld=a.useCallback(e=>{if(e.preventDefault(),!Z)return;let t=cc.trim();if(!t)return;let n=ic===`general`?null:Z.speakers.find(e=>e.id===ic)??null,r;uc&&(N===Z.id?r=F:z>0&&(r=z));let i=Date.now(),a={id:y(`note`),speakerId:n?n.id:null,speakerName:n?n.name:`General`,category:oc,content:t,timestampMs:r,completed:oc!==`action`&&void 0,createdAt:i,updatedAt:i};X(Z.id,e=>({...e,speakerNotes:[a,...e.speakerNotes],updatedAt:i})),lc(``)},[N,oc,cc,ic,z,F,Z,uc,X]),ud=a.useCallback(e=>{Z&&X(Z.id,t=>({...t,speakerNotes:t.speakerNotes.map(t=>t.id===e?{...t,completed:!t.completed,updatedAt:Date.now()}:t),updatedAt:Date.now()}))},[Z,X]),dd=a.useCallback(e=>{Z&&X(Z.id,t=>({...t,speakerNotes:t.speakerNotes.filter(t=>t.id!==e),updatedAt:Date.now()}))},[Z,X]),ef=a.useCallback(async()=>{if(Z)try{if(de){let e=await de(Z);if(typeof e==`string`&&e.trim()){X(Z.id,t=>({...t,summaryNotes:e.trim(),updatedAt:Date.now()})),J(`success`,`Speaker notes summary generated.`);return}if(Array.isArray(e)&&e.length>0){X(Z.id,t=>({...t,speakerNotes:[...e,...t.speakerNotes],updatedAt:Date.now()})),J(`success`,`Added ${e.length} generated speaker notes.`);return}}let e=se(Z);X(Z.id,t=>({...t,summaryNotes:e,updatedAt:Date.now()})),J(`success`,`Compiled speaker notes summary from transcript & notes.`)}catch(e){J(`error`,e instanceof Error?e.message:`Unable to generate summary.`)}},[de,Z,J,X]),tf=a.useCallback(e=>{if(e.preventDefault(),!Z)return;let t=nl.trim();if(!t)return;let n=oe(t,Z.speakers);if(n.segments.length===0){J(`error`,`No transcript lines detected.`);return}let r=Math.max(...n.segments.map(e=>e.endMs));X(Z.id,e=>({...e,status:`ready`,speakers:n.speakers,segments:[...e.segments,...n.segments],durationMs:Math.max(e.durationMs,r),error:null,updatedAt:Date.now()})),rl(``),tl(!1),J(`success`,`Imported ${n.segments.length} transcript segments.`)},[nl,Z,J,X]),nf=a.useCallback(async e=>{let t=V.current.find(t=>t.id===e);t?.audioUrl&&W.current.has(t.audioUrl)&&(URL.revokeObjectURL(t.audioUrl),W.current.delete(t.audioUrl)),eu.current.delete(e),lt&&await Promise.resolve(lt(e)).catch(()=>void 0),Y(t=>t.filter(t=>t.id!==e)),al(null),J(`info`,`Call deleted.`)},[Y,lt,J]),rf=a.useCallback(async()=>{Z&&await ot(ce(Z))&&(sl(!0),iu.current!==null&&typeof window<`u`&&window.clearTimeout(iu.current),typeof window<`u`&&(iu.current=window.setTimeout(()=>{B.current&&sl(!1)},1600)),J(`success`,`Copied transcript and speaker notes to clipboard.`))},[Z,J]),af=a.useCallback(async e=>{if(!Z)return;if(ar){await Promise.resolve(ar(e,Z)).catch(()=>void 0);return}let t=ct(Z.title);e===`json`?st(`${t}.json`,JSON.stringify(Z,null,2),`application/json;charset=utf-8`):e===`txt`?st(`${t}.txt`,le(Z),`text/plain;charset=utf-8`):st(`${t}.md`,ce(Z),`text/markdown;charset=utf-8`),J(`success`,`Exported ${Z.title} (.${e}).`)},[ar,Z,J]),of=a.useMemo(()=>{let e=ni.trim().toLowerCase();return E.filter(t=>k===`live`&&t.source!==`live`||k===`upload`&&t.source!==`upload`||k===`noted`&&t.speakerNotes.length===0&&!t.summaryNotes.trim()?!1:!e||t.title.toLowerCase().includes(e)||t.summaryNotes.toLowerCase().includes(e)||t.speakers.some(t=>t.name.toLowerCase().includes(e))||t.speakerNotes.some(t=>t.content.toLowerCase().includes(e))?!0:t.segments.some(t=>t.text.toLowerCase().includes(e)))},[E,k,ni]),sf=a.useMemo(()=>{if(!Z)return[];let e=oi.trim().toLowerCase();return Z.segments.filter(t=>ci!==`all`&&t.speakerId!==ci?!1:!e||t.text.toLowerCase().includes(e)||t.speakerName.toLowerCase().includes(e)||t.note&&t.note.toLowerCase().includes(e))},[Z,ci,oi]),cf=a.useMemo(()=>Z?Z.speakerNotes.filter(e=>!(j===`general`&&e.speakerId!==null||j!==`all`&&j!==`general`&&e.speakerId!==j||di!==`all`&&e.category!==di)):[],[di,j,Z]),lf=a.useMemo(()=>{let e=new Map;if(!Z)return e;for(let t of Z.speakers)e.set(t.id,t.color);return e},[Z]),uf=a.useMemo(()=>N?E.find(e=>e.id===N)??null:null,[N,E]),df=!!(w||oa.openaiApiKey||oa.groqApiKey||oa.deepgramApiKey||oa.customEndpointUrl),ep=a.useMemo(()=>!Z||!L?null:Z.segments.find(e=>z>=e.startMs&&z<=e.endMs)?.id??null,[L,z,Z]),$=Math.max(so,Z?.durationMs??0);return o.jsxs(`section`,{className:sr?`of-calls-root ${sr}`:`of-calls-root`,"aria-label":`Calls and Speaker Notes`,onDragOver:e=>{e.preventDefault(),ao(!0)},onDragLeave:e=>{e.preventDefault(),ao(!1)},onDrop:ed,children:[o.jsx(`style`,{"data-openflow-calls-styles":`true`,children:or}),o.jsx(`input`,{ref:dl,id:lr,type:`file`,accept:`audio/*,video/mp4,video/webm,.wav,.mp3,.m4a,.ogg,.flac,.aac,.opus,.webm`,multiple:!0,className:`of-calls-sr-only`,onChange:du,"aria-label":`Upload call audio file`}),o.jsxs(`header`,{className:`of-calls-header`,children:[o.jsxs(`div`,{className:`of-calls-header-left`,children:[o.jsxs(`div`,{className:`of-calls-title-row`,children:[o.jsx(`h1`,{className:`of-calls-title`,children:`Calls`}),o.jsxs(`span`,{className:`of-calls-count-pill`,children:[E.length,` `,E.length===1?`call`:`calls`]})]}),o.jsx(`p`,{className:`of-calls-subtitle`,children:`Start or upload calls, auto-transcribe conversations, and capture structured speaker notes.`})]}),o.jsxs(`div`,{className:`of-calls-header-actions`,children:[ta.length>0&&o.jsxs(`select`,{className:`of-calls-select`,"aria-label":`Microphone input device`,value:ra,onChange:e=>ia(e.target.value),disabled:!!N,children:[o.jsx(`option`,{value:``,children:`System Default Mic`}),ta.map(e=>o.jsx(`option`,{value:e.deviceId,children:e.label},e.deviceId))]}),o.jsx(`select`,{className:`of-calls-select`,"aria-label":`Call transcription language`,value:M,onChange:e=>aa(e.target.value),disabled:!!N,children:h.map(e=>o.jsx(`option`,{value:e.value,children:e.label},e.value))}),o.jsxs(`button`,{type:`button`,className:`of-calls-btn`,onClick:()=>dl.current?.click(),children:[o.jsx(on,{}),o.jsx(`span`,{children:`Upload Audio`})]}),N?o.jsxs(`button`,{type:`button`,className:`of-calls-btn of-calls-btn-danger`,onClick:()=>void lu(),"data-testid":`calls-stop-button`,children:[o.jsx(nn,{}),o.jsx(`span`,{children:`Stop Call`})]}):o.jsxs(`button`,{type:`button`,className:`of-calls-btn of-calls-btn-primary`,onClick:()=>void su(),"data-testid":`calls-start-button`,children:[o.jsx(tn,{}),o.jsx(`span`,{children:`Start Call`})]})]})]}),cl&&o.jsxs(`div`,{role:`status`,"aria-live":`polite`,className:`of-calls-toast is-${cl.kind}`,children:[o.jsx(`span`,{children:cl.text}),o.jsx(`button`,{type:`button`,className:`of-calls-icon-btn`,"aria-label":`Dismiss notification`,onClick:()=>ll(null),children:o.jsx(nr,{})})]}),uf&&o.jsxs(`section`,{className:`of-calls-live-banner ${P?`is-paused`:``}`,"aria-label":`Active call recording`,children:[o.jsxs(`div`,{className:`of-calls-live-top`,children:[o.jsxs(`div`,{className:`of-calls-live-status`,children:[o.jsx(`span`,{className:`of-calls-live-dot ${P?`is-paused`:``}`,"aria-hidden":`true`}),o.jsx(`span`,{className:`of-calls-live-label`,children:P?`Call Paused`:`Recording Live Call`}),o.jsx(`span`,{className:`of-calls-live-timer`,"data-testid":`calls-live-timer`,children:S(F)})]}),o.jsx(`div`,{className:`of-calls-live-waveform`,"aria-hidden":`true`,children:da.map((e,t)=>o.jsx(`span`,{className:`of-calls-live-bar`,style:{height:`${Math.max(18,Math.round((P?.14:e)*100))}%`}},t))}),o.jsxs(`div`,{className:`of-calls-live-controls`,children:[o.jsxs(`button`,{type:`button`,className:`of-calls-btn of-calls-btn-sm`,onClick:()=>void cu(),children:[P?o.jsx(rn,{size:12}):o.jsx(an,{size:12}),o.jsx(`span`,{children:P?`Resume`:`Pause`})]}),o.jsxs(`button`,{type:`button`,className:`of-calls-btn of-calls-btn-sm of-calls-btn-danger`,onClick:()=>void lu(),children:[o.jsx(nn,{size:12}),o.jsx(`span`,{children:`Stop & Transcribe`})]})]})]}),o.jsxs(`div`,{className:`of-calls-live-speakers`,children:[o.jsx(`span`,{className:`of-calls-live-spk-label`,children:`Active speaker:`}),uf.speakers.map(e=>{let t=to===e.id;return o.jsxs(`button`,{type:`button`,className:`of-calls-speaker-chip ${t?`is-selected`:``}`,onClick:()=>I(e.id),children:[o.jsx(`span`,{className:`of-calls-speaker-dot`,style:{backgroundColor:e.color},"aria-hidden":`true`}),o.jsx(`span`,{children:e.name})]},e.id)}),no&&o.jsxs(`span`,{className:`of-calls-live-interim`,"aria-live":`polite`,children:[`“`,no,`”`]})]})]}),o.jsxs(`div`,{className:`of-calls-workspace`,children:[o.jsxs(`aside`,{className:`of-calls-list-pane`,"aria-label":`Recorded and uploaded calls`,children:[o.jsxs(`div`,{className:`of-calls-list-controls`,children:[o.jsxs(`div`,{className:`of-calls-search-wrap`,children:[o.jsx(`span`,{className:`of-calls-search-icon`,children:o.jsx(dn,{})}),o.jsx(`input`,{type:`search`,className:`of-calls-input has-icon`,placeholder:`Search calls, speakers, notes...`,"aria-label":`Search calls`,value:ni,onChange:e=>ri(e.target.value)})]}),o.jsx(`div`,{className:`of-calls-filter-tabs`,role:`tablist`,"aria-label":`Filter calls`,children:[{id:`all`,label:`All`},{id:`live`,label:`Live`},{id:`upload`,label:`Uploaded`},{id:`noted`,label:`Noted`}].map(e=>o.jsx(`button`,{type:`button`,role:`tab`,"aria-selected":k===e.id,className:`of-calls-filter-tab ${k===e.id?`is-active`:``}`,onClick:()=>ii(e.id),children:e.label},e.id))})]}),o.jsxs(`button`,{type:`button`,className:`of-calls-dropzone ${io?`is-drag-over`:``}`,onClick:()=>dl.current?.click(),children:[o.jsx(on,{size:14}),o.jsx(`span`,{children:`Drop audio file here or click to upload`})]}),o.jsx(`div`,{className:`of-calls-list-scroll`,children:of.length===0?o.jsxs(`div`,{className:`of-calls-empty-list`,children:[o.jsx(en,{size:24}),o.jsx(`p`,{className:`of-calls-empty-title`,children:E.length===0?`No calls yet`:`No matching calls`}),o.jsx(`p`,{className:`of-calls-empty-desc`,children:E.length===0?`Click Start Call to record live or upload a meeting recording to auto-transcribe.`:`Try clearing your search or switching filter tabs.`})]}):of.map(e=>{let t=e.id===Z?.id,n=e.speakerNotes.filter(e=>e.category===`action`&&!e.completed).length;return o.jsxs(`button`,{type:`button`,className:`of-calls-list-item ${t?`is-active`:``}`,onClick:()=>O(e.id),children:[o.jsxs(`div`,{className:`of-calls-item-top`,children:[o.jsx(`span`,{className:`of-calls-item-title`,children:e.title}),o.jsx(`span`,{className:`of-calls-status-badge is-${e.status}`,children:e.status===`recording`?`Live`:e.status===`paused`?`Paused`:e.status===`transcribing`?`Transcribing…`:e.status===`error`?`Attention`:e.source===`upload`?`Upload`:`Call`})]}),o.jsxs(`div`,{className:`of-calls-item-meta`,children:[o.jsx(`span`,{children:C(e.createdAt)}),o.jsx(`span`,{children:`•`}),o.jsx(`span`,{children:S(e.durationMs)}),o.jsx(`span`,{children:`•`}),o.jsxs(`span`,{children:[e.segments.length,` lines`]}),e.speakerNotes.length>0&&o.jsxs(o.Fragment,{children:[o.jsx(`span`,{children:`•`}),o.jsxs(`span`,{children:[e.speakerNotes.length,` notes`]})]}),n>0&&o.jsxs(`span`,{className:`of-calls-item-action-pill`,children:[n,` open`]})]})]},e.id)})})]}),o.jsx(`main`,{className:`of-calls-detail-pane`,"aria-label":`Selected call details`,children:Z?o.jsxs(`div`,{className:`of-calls-detail-inner`,children:[o.jsxs(`div`,{className:`of-calls-detail-header`,children:[o.jsxs(`div`,{className:`of-calls-detail-title-block`,children:[o.jsx(`label`,{htmlFor:ur,className:`of-calls-sr-only`,children:`Call title`}),o.jsx(`input`,{id:ur,type:`text`,className:`of-calls-title-input`,value:Z.title,onChange:e=>X(Z.id,t=>({...t,title:e.target.value,updatedAt:Date.now()})),placeholder:`Call title...`}),o.jsxs(`div`,{className:`of-calls-detail-meta`,children:[o.jsx(`span`,{children:C(Z.createdAt)}),o.jsx(`span`,{children:`•`}),o.jsx(`span`,{children:S(Z.durationMs)}),Z.fileName&&o.jsxs(o.Fragment,{children:[o.jsx(`span`,{children:`•`}),o.jsx(`span`,{children:Z.fileName})]}),Z.fileSizeBytes?o.jsxs(o.Fragment,{children:[o.jsx(`span`,{children:`•`}),o.jsx(`span`,{children:ae(Z.fileSizeBytes)})]}):null,Z.sttProvider&&o.jsxs(o.Fragment,{children:[o.jsx(`span`,{children:`•`}),o.jsxs(`span`,{children:[Z.sttProvider,Z.sttModel?` (${Z.sttModel})`:``]})]})]})]}),o.jsxs(`div`,{className:`of-calls-detail-actions`,children:[o.jsxs(`button`,{type:`button`,className:`of-calls-btn of-calls-btn-sm`,disabled:Z.status===`transcribing`||Z.status===`recording`,onClick:()=>void au(Z.id),title:df?`Run auto-transcription on call audio`:`Configure OpenAI, Groq, or Deepgram API key in Settings to transcribe audio files`,children:[o.jsx(er,{}),o.jsx(`span`,{children:Z.status===`transcribing`?`Transcribing…`:Z.segments.length>0?`Re-transcribe`:`Transcribe`})]}),o.jsxs(`button`,{type:`button`,className:`of-calls-btn of-calls-btn-sm`,onClick:()=>tl(!0),children:[o.jsx(ir,{}),o.jsx(`span`,{children:`Import Text`})]}),o.jsxs(`button`,{type:`button`,className:`of-calls-btn of-calls-btn-sm`,onClick:()=>void rf(),children:[ol?o.jsx(ln,{}):o.jsx(cn,{}),o.jsx(`span`,{children:ol?`Copied`:`Copy`})]}),o.jsxs(`button`,{type:`button`,className:`of-calls-btn of-calls-btn-sm`,onClick:()=>void af(`md`),title:`Export call notes & transcript as Markdown`,children:[o.jsx(sn,{}),o.jsx(`span`,{children:`Export .md`})]}),il===Z.id?o.jsxs(`div`,{className:`of-calls-confirm-row`,children:[o.jsx(`button`,{type:`button`,className:`of-calls-btn of-calls-btn-sm of-calls-btn-danger`,onClick:()=>void nf(Z.id),children:`Confirm`}),o.jsx(`button`,{type:`button`,className:`of-calls-btn of-calls-btn-sm`,onClick:()=>al(null),children:`Cancel`})]}):o.jsx(`button`,{type:`button`,className:`of-calls-btn of-calls-btn-sm`,"aria-label":`Delete call`,onClick:()=>al(Z.id),children:o.jsx(un,{})})]})]}),Z.error&&o.jsx(`div`,{className:`of-calls-error-banner`,role:`alert`,children:o.jsx(`span`,{children:Z.error})}),Z.audioUrl&&o.jsxs(`div`,{className:`of-calls-player-card`,children:[o.jsx(`audio`,{ref:ul,src:Z.audioUrl,preload:`metadata`,onLoadedMetadata:e=>{let t=e.currentTarget.duration;if(Number.isFinite(t)&&t>0){let e=Math.round(t*1e3);co(e),Z.durationMs===0&&X(Z.id,t=>({...t,durationMs:e}))}},onTimeUpdate:e=>{oo(Math.round(e.currentTarget.currentTime*1e3))},onEnded:()=>{R(!1)}}),o.jsx(`button`,{type:`button`,className:`of-calls-play-btn`,"aria-label":L?`Pause call audio`:`Play call audio`,onClick:td,children:L?o.jsx(an,{}):o.jsx(rn,{})}),o.jsx(`span`,{className:`of-calls-player-time`,children:S(z)}),o.jsx(`div`,{className:`of-calls-waveform-scrubber`,role:`slider`,tabIndex:0,"aria-label":`Call audio playback position`,"aria-valuemin":0,"aria-valuemax":Math.max(1,$),"aria-valuenow":z,onClick:e=>{let t=e.currentTarget.getBoundingClientRect(),n=t.width>0?ne((e.clientX-t.left)/t.width):0;Q(Math.round(n*$))},onKeyDown:e=>{e.key===`ArrowRight`?(e.preventDefault(),Q(Math.min($,z+5e3))):e.key===`ArrowLeft`&&(e.preventDefault(),Q(Math.max(0,z-5e3)))},children:Z.waveform.map((e,t)=>{let n=$>0?z/$:0,r=(t+.5)/Z.waveform.length<=n;return o.jsx(`span`,{className:`of-calls-wave-bar ${r?`is-played`:``}`,style:{height:`${Math.max(16,Math.round(e*100))}%`}},t)})}),o.jsx(`span`,{className:`of-calls-player-time`,children:S($)}),o.jsxs(`button`,{type:`button`,className:`of-calls-rate-btn`,onClick:nd,title:`Cycle playback speed`,children:[lo,`×`]})]}),o.jsxs(`div`,{className:`of-calls-speakers-bar`,children:[o.jsxs(`div`,{className:`of-calls-speakers-list`,children:[o.jsxs(`span`,{className:`of-calls-speakers-label`,children:[o.jsx(rr,{}),o.jsx(`span`,{children:`Speakers`})]}),Z.speakers.map(e=>ec===e.id?o.jsx(`form`,{className:`of-calls-speaker-edit-form`,onSubmit:t=>{t.preventDefault(),id(e.id)},children:o.jsx(`input`,{type:`text`,className:`of-calls-inline-input`,value:nc,onChange:e=>rc(e.target.value),onBlur:()=>id(e.id),autoFocus:!0,"aria-label":`Rename ${e.name}`})},e.id):o.jsxs(`button`,{type:`button`,className:`of-calls-speaker-chip ${N===Z.id&&to===e.id?`is-selected`:``}`,title:`Click to rename speaker (or set active speaker during live call)`,onClick:()=>{N===Z.id?I(e.id):(tc(e.id),rc(e.name))},onDoubleClick:()=>{tc(e.id),rc(e.name)},children:[o.jsx(`span`,{className:`of-calls-speaker-dot`,style:{backgroundColor:e.color},"aria-hidden":`true`}),o.jsx(`span`,{children:e.name})]},e.id)),o.jsxs(`form`,{className:`of-calls-add-speaker-form`,onSubmit:rd,children:[o.jsx(`input`,{type:`text`,className:`of-calls-inline-input`,placeholder:`Add speaker...`,"aria-label":`New speaker name`,value:us,onChange:e=>ds(e.target.value)}),o.jsx(`button`,{type:`submit`,className:`of-calls-btn of-calls-btn-xs`,"aria-label":`Add speaker`,children:o.jsx(tr,{size:12})})]})]}),o.jsx(`div`,{className:`of-calls-layout-tabs`,role:`tablist`,"aria-label":`Workspace view mode`,children:[{id:`split`,label:`Split`},{id:`transcript`,label:`Transcript`},{id:`notes`,label:`Speaker Notes`}].map(e=>o.jsx(`button`,{type:`button`,role:`tab`,"aria-selected":A===e.id,className:`of-calls-filter-tab ${A===e.id?`is-active`:``}`,onClick:()=>ai(e.id),children:e.label},e.id))})]}),o.jsxs(`div`,{className:`of-calls-columns ${A===`split`?``:`is-single`}`,children:[(A===`split`||A===`transcript`)&&o.jsxs(`section`,{className:`of-calls-panel`,"aria-label":`Call transcript`,children:[o.jsxs(`div`,{className:`of-calls-panel-header`,children:[o.jsxs(`div`,{children:[o.jsx(`h2`,{className:`of-calls-panel-title`,children:`Transcript`}),o.jsxs(`span`,{className:`of-calls-panel-sub`,children:[Z.segments.length,` `,Z.segments.length===1?`segment`:`segments`]})]}),o.jsxs(`div`,{className:`of-calls-panel-tools`,children:[o.jsx(`input`,{type:`search`,className:`of-calls-input of-calls-input-sm`,placeholder:`Filter lines...`,"aria-label":`Filter transcript lines`,value:oi,onChange:e=>si(e.target.value)}),o.jsxs(`select`,{className:`of-calls-select of-calls-select-sm`,"aria-label":`Filter transcript by speaker`,value:ci,onChange:e=>li(e.target.value),children:[o.jsx(`option`,{value:`all`,children:`All speakers`}),Z.speakers.map(e=>o.jsx(`option`,{value:e.id,children:e.name},e.id))]})]})]}),o.jsx(`div`,{className:`of-calls-panel-scroll`,children:Z.status===`transcribing`&&Z.segments.length===0?o.jsxs(`div`,{className:`of-calls-panel-empty`,children:[o.jsx(`p`,{children:`Transcribing audio…`}),o.jsx(`span`,{children:`Segments will appear automatically as soon as transcription completes.`})]}):sf.length===0?o.jsxs(`div`,{className:`of-calls-panel-empty`,children:[o.jsx(`p`,{children:Z.segments.length===0?`No transcript lines yet`:`No matching transcript lines`}),o.jsx(`span`,{children:Z.segments.length===0?`Auto-transcribe recorded/uploaded audio, import text, or write lines manually below.`:`Adjust your search or speaker filter.`})]}):o.jsx(`div`,{className:`of-calls-segments-list`,children:sf.map(e=>{let t=lf.get(e.speakerId)??p[0],n=es===e.id,r=ep===e.id;return o.jsxs(`article`,{className:`of-calls-segment ${r?`is-playing`:``}`,children:[o.jsxs(`div`,{className:`of-calls-segment-head`,children:[o.jsxs(`div`,{className:`of-calls-segment-speaker-wrap`,children:[o.jsx(`span`,{className:`of-calls-speaker-dot`,style:{backgroundColor:t},"aria-hidden":`true`}),o.jsx(`select`,{className:`of-calls-segment-speaker-select`,"aria-label":`Speaker for ${S(e.startMs)}`,value:e.speakerId,onChange:t=>ad(e.id,t.target.value),children:Z.speakers.map(e=>o.jsx(`option`,{value:e.id,children:e.name},e.id))}),o.jsx(`button`,{type:`button`,className:`of-calls-timestamp-btn`,onClick:()=>Q(e.startMs),title:`Jump audio to this moment`,children:S(e.startMs)})]}),o.jsxs(`div`,{className:`of-calls-segment-actions`,children:[o.jsx(`button`,{type:`button`,className:`of-calls-text-btn`,onClick:()=>{ts(e.id),rs(e.text),as(e.note??``)},children:`Edit`}),o.jsx(`button`,{type:`button`,className:`of-calls-text-btn is-danger`,"aria-label":`Delete transcript segment`,onClick:()=>sd(e.id),children:`Delete`})]})]}),n?o.jsxs(`form`,{className:`of-calls-segment-edit-form`,onSubmit:t=>{t.preventDefault(),od(e.id)},children:[o.jsx(`textarea`,{className:`of-calls-textarea`,rows:2,value:ns,onChange:e=>rs(e.target.value),"aria-label":`Edit transcript segment text`}),o.jsx(`input`,{type:`text`,className:`of-calls-input of-calls-input-sm`,placeholder:`Optional speaker note for this segment...`,value:is,onChange:e=>as(e.target.value),"aria-label":`Edit segment note`}),o.jsxs(`div`,{className:`of-calls-edit-btns`,children:[o.jsx(`button`,{type:`submit`,className:`of-calls-btn of-calls-btn-xs of-calls-btn-primary`,children:`Save`}),o.jsx(`button`,{type:`button`,className:`of-calls-btn of-calls-btn-xs`,onClick:()=>ts(null),children:`Cancel`})]})]}):o.jsxs(o.Fragment,{children:[o.jsx(`p`,{className:`of-calls-segment-text`,children:e.text}),e.note&&o.jsxs(`p`,{className:`of-calls-segment-note`,children:[o.jsx(`strong`,{children:`Note:`}),` `,e.note]})]})]},e.id)})})}),o.jsxs(`form`,{className:`of-calls-composer`,onSubmit:cd,"aria-label":`Add transcript line`,children:[o.jsx(`select`,{className:`of-calls-select of-calls-select-sm`,"aria-label":`Speaker for new transcript line`,value:os,onChange:e=>ss(e.target.value),children:Z.speakers.map(e=>o.jsx(`option`,{value:e.id,children:e.name},e.id))}),o.jsx(`input`,{type:`text`,className:`of-calls-input of-calls-input-sm`,placeholder:`Write down a transcript line...`,"aria-label":`Transcript line text`,value:cs,onChange:e=>ls(e.target.value)}),o.jsx(`button`,{type:`submit`,className:`of-calls-btn of-calls-btn-sm of-calls-btn-primary`,disabled:!cs.trim(),children:`Add Line`})]})]}),(A===`split`||A===`notes`)&&o.jsxs(`section`,{className:`of-calls-panel`,"aria-label":`Speaker notes`,children:[o.jsxs(`div`,{className:`of-calls-panel-header`,children:[o.jsxs(`div`,{children:[o.jsx(`h2`,{className:`of-calls-panel-title`,children:`Speaker Notes`}),o.jsxs(`span`,{className:`of-calls-panel-sub`,children:[Z.speakerNotes.length,` `,Z.speakerNotes.length===1?`note`:`notes`]})]}),o.jsx(`div`,{className:`of-calls-panel-tools`,children:o.jsxs(`button`,{type:`button`,className:`of-calls-btn of-calls-btn-xs`,onClick:()=>void ef(),children:[o.jsx(er,{size:12}),o.jsx(`span`,{children:`Summarize`})]})})]}),o.jsxs(`form`,{className:`of-calls-note-form`,onSubmit:ld,"aria-label":`Add speaker note`,children:[o.jsxs(`div`,{className:`of-calls-note-form-row`,children:[o.jsxs(`select`,{className:`of-calls-select of-calls-select-sm`,"aria-label":`Note speaker`,value:ic,onChange:e=>ac(e.target.value),children:[o.jsx(`option`,{value:`general`,children:`General (All)`}),Z.speakers.map(e=>o.jsx(`option`,{value:e.id,children:e.name},e.id))]}),o.jsx(`select`,{className:`of-calls-select of-calls-select-sm`,"aria-label":`Note category`,value:oc,onChange:e=>sc(e.target.value),children:Object.entries(m).map(([e,t])=>o.jsx(`option`,{value:e,children:t.label},e))}),o.jsxs(`label`,{className:`of-calls-checkbox-label`,children:[o.jsx(`input`,{type:`checkbox`,checked:uc,onChange:e=>dc(e.target.checked)}),o.jsx(`span`,{children:`Timestamp`})]})]}),o.jsxs(`div`,{className:`of-calls-note-input-row`,children:[o.jsx(`input`,{type:`text`,className:`of-calls-input of-calls-input-sm`,placeholder:`Write a speaker note, decision, or action item...`,"aria-label":`Speaker note content`,value:cc,onChange:e=>lc(e.target.value)}),o.jsx(`button`,{type:`submit`,className:`of-calls-btn of-calls-btn-sm of-calls-btn-primary`,disabled:!cc.trim(),children:`Add Note`})]})]}),o.jsxs(`div`,{className:`of-calls-note-filters`,children:[o.jsxs(`select`,{className:`of-calls-select of-calls-select-xs`,"aria-label":`Filter notes by speaker`,value:j,onChange:e=>ui(e.target.value),children:[o.jsx(`option`,{value:`all`,children:`All speakers`}),o.jsx(`option`,{value:`general`,children:`General`}),Z.speakers.map(e=>o.jsx(`option`,{value:e.id,children:e.name},e.id))]}),o.jsxs(`select`,{className:`of-calls-select of-calls-select-xs`,"aria-label":`Filter notes by category`,value:di,onChange:e=>ea(e.target.value),children:[o.jsx(`option`,{value:`all`,children:`All types`}),Object.entries(m).map(([e,t])=>o.jsx(`option`,{value:e,children:t.label},e))]})]}),o.jsxs(`div`,{className:`of-calls-panel-scroll`,children:[cf.length===0?o.jsxs(`div`,{className:`of-calls-panel-empty is-compact`,children:[o.jsx(`p`,{children:`No speaker notes yet`}),o.jsx(`span`,{children:`Attribute takeaways, decisions, and follow-ups to individual speakers above.`})]}):o.jsx(`div`,{className:`of-calls-notes-list`,children:cf.map(e=>{let t=e.speakerId?lf.get(e.speakerId)??p[0]:`#6b7280`;return o.jsxs(`article`,{className:`of-calls-note-card ${e.completed?`is-completed`:``}`,children:[o.jsxs(`div`,{className:`of-calls-note-card-head`,children:[o.jsxs(`div`,{className:`of-calls-note-badges`,children:[o.jsx(`span`,{className:`of-calls-note-type is-${e.category}`,children:m[e.category].shortLabel}),o.jsxs(`span`,{className:`of-calls-note-speaker`,children:[o.jsx(`span`,{className:`of-calls-speaker-dot`,style:{backgroundColor:t},"aria-hidden":`true`}),e.speakerName]}),e.timestampMs!==void 0&&o.jsx(`button`,{type:`button`,className:`of-calls-timestamp-btn`,onClick:()=>Q(e.timestampMs),children:S(e.timestampMs)})]}),o.jsx(`button`,{type:`button`,className:`of-calls-icon-btn`,"aria-label":`Delete speaker note`,onClick:()=>dd(e.id),children:o.jsx(nr,{size:12})})]}),o.jsxs(`div`,{className:`of-calls-note-body`,children:[e.category===`action`&&o.jsx(`input`,{type:`checkbox`,checked:!!e.completed,onChange:()=>ud(e.id),"aria-label":`Mark action item "${e.content}" complete`}),o.jsx(`span`,{className:`of-calls-note-text`,children:e.content})]})]},e.id)})}),o.jsxs(`div`,{className:`of-calls-scratchpad-wrap`,children:[o.jsxs(`div`,{className:`of-calls-scratchpad-head`,children:[o.jsx(`label`,{htmlFor:`scratchpad-${Z.id}`,className:`of-calls-scratchpad-label`,children:`Written Call Summary & Scratchpad`}),o.jsxs(`div`,{className:`of-calls-export-mini`,children:[o.jsx(`button`,{type:`button`,className:`of-calls-text-btn`,onClick:()=>void af(`txt`),children:`.txt`}),o.jsx(`button`,{type:`button`,className:`of-calls-text-btn`,onClick:()=>void af(`json`),children:`.json`})]})]}),o.jsx(`textarea`,{id:`scratchpad-${Z.id}`,className:`of-calls-textarea of-calls-scratchpad`,rows:5,placeholder:`Write free-form meeting notes, agenda items, or click Summarize to compile speaker notes...`,value:Z.summaryNotes,onChange:e=>X(Z.id,t=>({...t,summaryNotes:e.target.value,updatedAt:Date.now()}))})]})]})]})]})]}):o.jsxs(`div`,{className:`of-calls-detail-empty`,children:[o.jsx(`div`,{className:`of-calls-detail-empty-icon`,children:o.jsx(en,{size:28})}),o.jsx(`h2`,{className:`of-calls-detail-empty-title`,children:`Record, Upload, and Write Down Call Notes`}),o.jsx(`p`,{className:`of-calls-detail-empty-desc`,children:`Start a live call recording with real-time speaker switching, or upload a WAV, MP3, M4A, or WebM recording to auto-transcribe and organize speaker notes.`}),o.jsxs(`div`,{className:`of-calls-detail-empty-actions`,children:[o.jsxs(`button`,{type:`button`,className:`of-calls-btn of-calls-btn-primary`,onClick:()=>void su(),children:[o.jsx(tn,{}),o.jsx(`span`,{children:`Start Call`})]}),o.jsxs(`button`,{type:`button`,className:`of-calls-btn`,onClick:()=>dl.current?.click(),children:[o.jsx(on,{}),o.jsx(`span`,{children:`Upload Audio`})]})]})]})})]}),el&&Z&&o.jsx(`div`,{className:`of-calls-modal-backdrop`,role:`dialog`,"aria-modal":`true`,"aria-labelledby":`calls-import-title`,onClick:e=>{e.target===e.currentTarget&&tl(!1)},children:o.jsxs(`div`,{className:`of-calls-modal`,children:[o.jsxs(`div`,{className:`of-calls-modal-header`,children:[o.jsx(`h2`,{id:`calls-import-title`,className:`of-calls-modal-title`,children:`Import Transcript Text`}),o.jsx(`button`,{type:`button`,className:`of-calls-icon-btn`,"aria-label":`Close import modal`,onClick:()=>tl(!1),children:o.jsx(nr,{})})]}),o.jsxs(`form`,{onSubmit:tf,className:`of-calls-modal-body`,children:[o.jsxs(`p`,{className:`of-calls-modal-hint`,children:[`Paste plain text, SRT/VTT captions, or speaker-prefixed lines such as`,` `,o.jsx(`code`,{children:`[00:12] Alice: Let's ship Friday`}),`.`]}),o.jsx(`textarea`,{className:`of-calls-textarea`,rows:8,placeholder:`[00:05] You: Welcome everyone!
[00:14] Alex: Thanks for joining...`,value:nl,onChange:e=>rl(e.target.value),"aria-label":`Transcript text to import`,autoFocus:!0}),o.jsxs(`div`,{className:`of-calls-modal-footer`,children:[o.jsx(`button`,{type:`button`,className:`of-calls-btn`,onClick:()=>tl(!1),children:`Cancel`}),o.jsx(`button`,{type:`submit`,className:`of-calls-btn of-calls-btn-primary`,disabled:!nl.trim(),children:`Import Segments`})]})]})]})})]})}var or=`
.of-calls-root {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  min-height: 100%;
  color: var(--hub-text-primary, #141418);
  font-family: var(--hub-font-sans, -apple-system, BlinkMacSystemFont, 'SF Pro Text', sans-serif);
}

.of-calls-sr-only {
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

.of-calls-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.of-calls-header-left {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.of-calls-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.of-calls-title {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.025em;
}

.of-calls-count-pill {
  padding: 2px 9px;
  border-radius: 9999px;
  background: var(--hub-bg-pill, rgba(0, 0, 0, 0.055));
  color: var(--hub-text-secondary, #5c5c66);
  font-size: 11.5px;
  font-weight: 600;
}

.of-calls-subtitle {
  margin: 0;
  font-size: 13px;
  color: var(--hub-text-secondary, #5c5c66);
}

.of-calls-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-calls-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  padding: 0 13px;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px solid var(--hub-border-strong, rgba(0, 0, 0, 0.14));
  background: var(--hub-bg-surface, #ffffff);
  color: var(--hub-text-primary, #141418);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 560;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 140ms ease, border-color 140ms ease, opacity 140ms ease;
}

.of-calls-btn:hover:not(:disabled) {
  background: var(--hub-bg-surface-hover, rgba(0, 0, 0, 0.045));
}

.of-calls-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.of-calls-btn:focus-visible,
.of-calls-input:focus,
.of-calls-select:focus,
.of-calls-textarea:focus,
.of-calls-title-input:focus {
  outline: none;
  box-shadow: var(--hub-focus-ring, 0 0 0 3px rgba(0, 122, 255, 0.32));
}

.of-calls-btn-primary {
  background: var(--hub-accent, #007aff);
  border-color: var(--hub-accent, #007aff);
  color: #ffffff;
}

.of-calls-btn-primary:hover:not(:disabled) {
  background: var(--hub-accent-hover, #0066dc);
  border-color: var(--hub-accent-hover, #0066dc);
}

.of-calls-btn-danger {
  background: var(--hub-danger, #ff3b30);
  border-color: var(--hub-danger, #ff3b30);
  color: #ffffff;
}

.of-calls-btn-danger:hover:not(:disabled) {
  filter: brightness(0.94);
  background: var(--hub-danger, #ff3b30);
}

.of-calls-btn-sm {
  height: 30px;
  padding: 0 10px;
  font-size: 12px;
}

.of-calls-btn-xs {
  height: 26px;
  padding: 0 8px;
  font-size: 11.5px;
}

.of-calls-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--hub-text-tertiary, #8a8a94);
  cursor: pointer;
}

.of-calls-icon-btn:hover {
  background: var(--hub-bg-surface-hover, rgba(0, 0, 0, 0.05));
  color: var(--hub-text-primary, #141418);
}

.of-calls-select {
  height: 34px;
  padding: 0 10px;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px solid var(--hub-border-strong, rgba(0, 0, 0, 0.14));
  background: var(--hub-bg-surface, #ffffff);
  color: var(--hub-text-primary, #141418);
  font-family: inherit;
  font-size: 12.5px;
  max-width: 185px;
}

.of-calls-select-sm {
  height: 30px;
  font-size: 12px;
}

.of-calls-select-xs {
  height: 26px;
  padding: 0 8px;
  font-size: 11.5px;
}

.of-calls-input {
  width: 100%;
  height: 34px;
  padding: 0 11px;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px solid var(--hub-border-strong, rgba(0, 0, 0, 0.14));
  background: var(--hub-bg-surface, #ffffff);
  color: var(--hub-text-primary, #141418);
  font-family: inherit;
  font-size: 13px;
}

.of-calls-input.has-icon {
  padding-left: 32px;
}

.of-calls-input-sm {
  height: 30px;
  font-size: 12.5px;
}

.of-calls-textarea {
  width: 100%;
  padding: 9px 11px;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px solid var(--hub-border-strong, rgba(0, 0, 0, 0.14));
  background: var(--hub-bg-surface, #ffffff);
  color: var(--hub-text-primary, #141418);
  font-family: inherit;
  font-size: 13px;
  line-height: 1.5;
  resize: vertical;
  user-select: text;
}

.of-calls-toast {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 13px;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  background: var(--hub-bg-surface-subtle, #f7f7fa);
  font-size: 12.5px;
}

.of-calls-toast.is-error {
  background: var(--hub-danger-soft, rgba(255, 59, 48, 0.1));
  border-color: rgba(255, 59, 48, 0.25);
  color: var(--hub-danger, #ff3b30);
}

.of-calls-toast.is-success {
  background: rgba(34, 197, 94, 0.12);
  border-color: rgba(34, 197, 94, 0.28);
  color: #15803d;
}

/* Live Recording Banner */
.of-calls-live-banner {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 13px 16px;
  border-radius: var(--hub-radius-md, 12px);
  border: 1px solid rgba(255, 59, 48, 0.3);
  background: linear-gradient(135deg, rgba(255, 59, 48, 0.06), rgba(0, 122, 255, 0.05));
}

.of-calls-live-banner.is-paused {
  border-color: rgba(255, 159, 10, 0.35);
  background: rgba(255, 159, 10, 0.07);
}

.of-calls-live-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.of-calls-live-status {
  display: flex;
  align-items: center;
  gap: 8px;
}

.of-calls-live-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #ff3b30;
  animation: of-calls-pulse 1.3s ease-in-out infinite;
}

.of-calls-live-dot.is-paused {
  background: #ff9f0a;
  animation: none;
}

@keyframes of-calls-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.45; transform: scale(0.85); }
}

.of-calls-live-label {
  font-size: 13px;
  font-weight: 650;
}

.of-calls-live-timer {
  font-family: var(--hub-font-mono, monospace);
  font-size: 13px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--hub-bg-surface, #ffffff);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
}

.of-calls-live-waveform {
  display: flex;
  align-items: center;
  gap: 3px;
  height: 26px;
  flex: 1;
  min-width: 120px;
  max-width: 280px;
}

.of-calls-live-bar {
  flex: 1;
  min-width: 3px;
  border-radius: 9999px;
  background: var(--hub-accent, #007aff);
  transition: height 80ms linear;
}

.of-calls-live-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}

.of-calls-live-speakers {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-calls-live-spk-label {
  font-size: 12px;
  color: var(--hub-text-secondary, #5c5c66);
  font-weight: 550;
}

.of-calls-live-interim {
  font-size: 12.5px;
  color: var(--hub-text-secondary, #5c5c66);
  font-style: italic;
  margin-left: auto;
}

/* Main Split Workspace */
.of-calls-workspace {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  gap: 16px;
  min-height: 540px;
  flex: 1;
}

.of-calls-list-pane {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-radius: var(--hub-radius-md, 12px);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  background: var(--hub-bg-surface, #ffffff);
  min-height: 0;
}

.of-calls-list-controls {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.of-calls-search-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.of-calls-search-icon {
  position: absolute;
  left: 10px;
  display: inline-flex;
  color: var(--hub-text-tertiary, #8a8a94);
  pointer-events: none;
}

.of-calls-filter-tabs,
.of-calls-layout-tabs {
  display: inline-flex;
  align-items: center;
  padding: 3px;
  border-radius: 8px;
  background: var(--hub-bg-pill, rgba(0, 0, 0, 0.055));
  gap: 2px;
}

.of-calls-filter-tab {
  flex: 1;
  padding: 4px 8px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--hub-text-secondary, #5c5c66);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 560;
  cursor: pointer;
  white-space: nowrap;
}

.of-calls-filter-tab.is-active {
  background: var(--hub-bg-surface, #ffffff);
  color: var(--hub-text-primary, #141418);
  box-shadow: var(--hub-shadow-xs, 0 1px 2px rgba(0, 0, 0, 0.06));
}

.of-calls-dropzone {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 10px 12px;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px dashed var(--hub-border-strong, rgba(0, 0, 0, 0.18));
  background: var(--hub-bg-surface-subtle, #f7f7fa);
  color: var(--hub-text-secondary, #5c5c66);
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease;
}

.of-calls-dropzone:hover,
.of-calls-dropzone.is-drag-over {
  border-color: var(--hub-accent, #007aff);
  background: var(--hub-accent-soft, rgba(0, 122, 255, 0.08));
  color: var(--hub-accent, #007aff);
}

.of-calls-list-scroll {
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow-y: auto;
  max-height: 580px;
  padding-right: 2px;
}

.of-calls-list-item {
  display: flex;
  flex-direction: column;
  gap: 5px;
  width: 100%;
  padding: 10px 11px;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px solid transparent;
  background: transparent;
  color: inherit;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease;
}

.of-calls-list-item:hover {
  background: var(--hub-bg-surface-hover, rgba(0, 0, 0, 0.04));
}

.of-calls-list-item.is-active {
  background: var(--hub-accent-soft, rgba(0, 122, 255, 0.1));
  border-color: var(--hub-border-nav-active, rgba(0, 122, 255, 0.25));
}

.of-calls-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.of-calls-item-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--hub-text-primary, #141418);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.of-calls-status-badge {
  flex-shrink: 0;
  padding: 1px 7px;
  border-radius: 9999px;
  font-size: 10.5px;
  font-weight: 600;
  background: var(--hub-bg-pill, rgba(0, 0, 0, 0.06));
  color: var(--hub-text-secondary, #5c5c66);
}

.of-calls-status-badge.is-recording {
  background: rgba(255, 59, 48, 0.14);
  color: #dc2626;
}

.of-calls-status-badge.is-transcribing {
  background: rgba(255, 159, 10, 0.16);
  color: #b45309;
}

.of-calls-status-badge.is-error {
  background: var(--hub-danger-soft, rgba(255, 59, 48, 0.12));
  color: var(--hub-danger, #ff3b30);
}

.of-calls-item-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  font-size: 11.5px;
  color: var(--hub-text-tertiary, #8a8a94);
}

.of-calls-item-action-pill {
  padding: 0 6px;
  border-radius: 9999px;
  background: rgba(0, 122, 255, 0.12);
  color: var(--hub-accent, #007aff);
  font-weight: 600;
}

.of-calls-empty-list,
.of-calls-detail-empty,
.of-calls-panel-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 36px 18px;
  text-align: center;
  color: var(--hub-text-secondary, #5c5c66);
}

.of-calls-panel-empty.is-compact {
  padding: 20px 14px;
}

.of-calls-empty-title,
.of-calls-detail-empty-title {
  margin: 0;
  font-size: 15px;
  font-weight: 650;
  color: var(--hub-text-primary, #141418);
}

.of-calls-empty-desc,
.of-calls-detail-empty-desc,
.of-calls-panel-empty span {
  margin: 0;
  max-width: 380px;
  font-size: 12.5px;
  color: var(--hub-text-tertiary, #8a8a94);
}

.of-calls-panel-empty p {
  margin: 0;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--hub-text-primary, #141418);
}

/* Detail Pane */
.of-calls-detail-pane {
  display: flex;
  flex-direction: column;
  border-radius: var(--hub-radius-md, 12px);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  background: var(--hub-bg-surface, #ffffff);
  min-width: 0;
  overflow: hidden;
}

.of-calls-detail-empty {
  flex: 1;
  min-height: 460px;
}

.of-calls-detail-empty-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 54px;
  height: 54px;
  border-radius: 14px;
  background: var(--hub-accent-soft, rgba(0, 122, 255, 0.12));
  color: var(--hub-accent, #007aff);
}

.of-calls-detail-empty-actions {
  display: flex;
  gap: 10px;
  margin-top: 6px;
}

.of-calls-detail-inner {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  min-height: 100%;
}

.of-calls-detail-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.of-calls-detail-title-block {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1;
  min-width: 220px;
}

.of-calls-title-input {
  width: 100%;
  padding: 3px 6px;
  margin-left: -6px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--hub-text-primary, #141418);
  font-family: inherit;
  font-size: 17px;
  font-weight: 680;
  letter-spacing: -0.02em;
}

.of-calls-title-input:hover {
  border-color: var(--hub-border-subtle, rgba(0, 0, 0, 0.1));
}

.of-calls-title-input:focus {
  border-color: var(--hub-accent, #007aff);
  background: var(--hub-bg-surface-subtle, #f7f7fa);
}

.of-calls-detail-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
  color: var(--hub-text-tertiary, #8a8a94);
}

.of-calls-detail-actions,
.of-calls-confirm-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.of-calls-error-banner {
  padding: 9px 12px;
  border-radius: 8px;
  background: var(--hub-danger-soft, rgba(255, 59, 48, 0.1));
  color: var(--hub-danger, #ff3b30);
  font-size: 12.5px;
}

/* Audio Player Bar */
.of-calls-player-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  background: var(--hub-bg-surface-subtle, #f7f7fa);
}

.of-calls-play-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 50%;
  background: var(--hub-accent, #007aff);
  color: #ffffff;
  cursor: pointer;
  flex-shrink: 0;
}

.of-calls-player-time {
  font-family: var(--hub-font-mono, monospace);
  font-size: 11.5px;
  color: var(--hub-text-secondary, #5c5c66);
  min-width: 38px;
  text-align: center;
}

.of-calls-waveform-scrubber {
  display: flex;
  align-items: center;
  gap: 2px;
  flex: 1;
  height: 28px;
  cursor: pointer;
}

.of-calls-wave-bar {
  flex: 1;
  min-width: 2px;
  border-radius: 9999px;
  background: var(--hub-border-strong, rgba(0, 0, 0, 0.16));
  transition: background-color 120ms ease;
}

.of-calls-wave-bar.is-played {
  background: var(--hub-accent, #007aff);
}

.of-calls-rate-btn {
  padding: 3px 7px;
  border-radius: 6px;
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.1));
  background: var(--hub-bg-surface, #ffffff);
  color: var(--hub-text-secondary, #5c5c66);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}

/* Speakers Bar */
.of-calls-speakers-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 8px 10px;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  background: var(--hub-bg-surface-subtle, #f7f7fa);
}

.of-calls-speakers-list {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.of-calls-speakers-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 600;
  color: var(--hub-text-secondary, #5c5c66);
  margin-right: 2px;
}

.of-calls-speaker-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  padding: 0 9px;
  border-radius: 9999px;
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.1));
  background: var(--hub-bg-surface, #ffffff);
  color: var(--hub-text-primary, #141418);
  font-family: inherit;
  font-size: 12px;
  font-weight: 550;
  cursor: pointer;
}

.of-calls-speaker-chip.is-selected {
  border-color: var(--hub-accent, #007aff);
  background: var(--hub-accent-soft, rgba(0, 122, 255, 0.12));
}

.of-calls-speaker-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.of-calls-add-speaker-form,
.of-calls-speaker-edit-form {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.of-calls-inline-input {
  width: 112px;
  height: 26px;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid var(--hub-border-strong, rgba(0, 0, 0, 0.16));
  background: var(--hub-bg-surface, #ffffff);
  color: var(--hub-text-primary, #141418);
  font-family: inherit;
  font-size: 12px;
}

/* Split Transcript + Notes Columns */
.of-calls-columns {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.95fr);
  gap: 12px;
  flex: 1;
  min-height: 380px;
}

.of-calls-columns.is-single {
  grid-template-columns: minmax(0, 1fr);
}

.of-calls-panel {
  display: flex;
  flex-direction: column;
  border-radius: var(--hub-radius-sm, 8px);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  background: var(--hub-bg-surface-subtle, #f7f7fa);
  min-height: 0;
  overflow: hidden;
}

.of-calls-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  background: var(--hub-bg-surface, #ffffff);
  flex-wrap: wrap;
}

.of-calls-panel-title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 640;
}

.of-calls-panel-sub {
  font-size: 11.5px;
  color: var(--hub-text-tertiary, #8a8a94);
}

.of-calls-panel-tools {
  display: flex;
  align-items: center;
  gap: 6px;
}

.of-calls-panel-scroll {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  overflow-y: auto;
  flex: 1;
  max-height: 460px;
}

.of-calls-segments-list,
.of-calls-notes-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.of-calls-segment {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 9px 11px;
  border-radius: 8px;
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.075));
  background: var(--hub-bg-surface, #ffffff);
}

.of-calls-segment.is-playing {
  border-color: var(--hub-accent, #007aff);
  box-shadow: 0 0 0 2px rgba(0, 122, 255, 0.14);
}

.of-calls-segment-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.of-calls-segment-speaker-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
}

.of-calls-segment-speaker-select {
  border: none;
  background: transparent;
  color: var(--hub-text-primary, #141418);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 620;
  cursor: pointer;
  padding: 1px 2px;
}

.of-calls-timestamp-btn {
  padding: 1px 6px;
  border: none;
  border-radius: 5px;
  background: var(--hub-bg-pill, rgba(0, 0, 0, 0.055));
  color: var(--hub-text-secondary, #5c5c66);
  font-family: var(--hub-font-mono, monospace);
  font-size: 11px;
  cursor: pointer;
}

.of-calls-timestamp-btn:hover {
  background: var(--hub-accent-soft, rgba(0, 122, 255, 0.12));
  color: var(--hub-accent, #007aff);
}

.of-calls-segment-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.of-calls-text-btn {
  border: none;
  background: transparent;
  padding: 2px 4px;
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 560;
  color: var(--hub-text-tertiary, #8a8a94);
  cursor: pointer;
}

.of-calls-text-btn:hover {
  color: var(--hub-text-primary, #141418);
}

.of-calls-text-btn.is-danger:hover {
  color: var(--hub-danger, #ff3b30);
}

.of-calls-segment-text {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--hub-text-primary, #141418);
  user-select: text;
}

.of-calls-segment-note {
  margin: 2px 0 0;
  padding: 5px 8px;
  border-left: 2px solid var(--hub-accent, #007aff);
  background: var(--hub-bg-surface-subtle, #f7f7fa);
  font-size: 12px;
  color: var(--hub-text-secondary, #5c5c66);
  border-radius: 0 6px 6px 0;
}

.of-calls-segment-edit-form {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.of-calls-edit-btns {
  display: flex;
  gap: 6px;
}

.of-calls-composer {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 9px 10px;
  border-top: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  background: var(--hub-bg-surface, #ffffff);
}

/* Speaker Notes Panel */
.of-calls-note-form {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  background: var(--hub-bg-surface, #ffffff);
}

.of-calls-note-form-row,
.of-calls-note-input-row,
.of-calls-note-filters {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.of-calls-note-input-row .of-calls-input {
  flex: 1;
}

.of-calls-note-filters {
  padding: 7px 12px 0;
}

.of-calls-checkbox-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--hub-text-secondary, #5c5c66);
  margin-left: auto;
  cursor: pointer;
}

.of-calls-note-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 9px 11px;
  border-radius: 8px;
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.075));
  background: var(--hub-bg-surface, #ffffff);
}

.of-calls-note-card.is-completed .of-calls-note-text {
  text-decoration: line-through;
  color: var(--hub-text-tertiary, #8a8a94);
}

.of-calls-note-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.of-calls-note-badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.of-calls-note-type {
  padding: 1px 7px;
  border-radius: 9999px;
  font-size: 10.5px;
  font-weight: 640;
}

.of-calls-note-type.is-note {
  background: var(--hub-bg-pill, rgba(0, 0, 0, 0.06));
  color: var(--hub-text-secondary, #5c5c66);
}

.of-calls-note-type.is-action {
  background: rgba(0, 122, 255, 0.14);
  color: var(--hub-accent, #007aff);
}

.of-calls-note-type.is-decision {
  background: rgba(34, 197, 94, 0.16);
  color: #15803d;
}

.of-calls-note-type.is-question {
  background: rgba(245, 158, 11, 0.16);
  color: #b45309;
}

.of-calls-note-speaker {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 600;
}

.of-calls-note-body {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 13px;
  line-height: 1.45;
  user-select: text;
}

.of-calls-scratchpad-wrap {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: auto;
  padding-top: 8px;
  border-top: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
}

.of-calls-scratchpad-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.of-calls-scratchpad-label {
  font-size: 12px;
  font-weight: 620;
  color: var(--hub-text-secondary, #5c5c66);
}

.of-calls-export-mini {
  display: flex;
  gap: 6px;
}

.of-calls-scratchpad {
  min-height: 92px;
}

/* Modal */
.of-calls-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.42);
  backdrop-filter: blur(4px);
}

.of-calls-modal {
  width: 100%;
  max-width: 520px;
  border-radius: var(--hub-radius-md, 12px);
  border: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.1));
  background: var(--hub-bg-surface, #ffffff);
  box-shadow: var(--hub-shadow-md, 0 12px 32px rgba(0, 0, 0, 0.18));
  overflow: hidden;
}

.of-calls-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 13px 16px;
  border-bottom: 1px solid var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
}

.of-calls-modal-title {
  margin: 0;
  font-size: 15px;
  font-weight: 650;
}

.of-calls-modal-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px 16px;
}

.of-calls-modal-hint {
  margin: 0;
  font-size: 12.5px;
  color: var(--hub-text-secondary, #5c5c66);
}

.of-calls-modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

/* Dark theme standalone fallbacks */
[data-theme='dark'] .of-calls-root {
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

@media (max-width: 980px) {
  .of-calls-workspace {
    grid-template-columns: minmax(0, 1fr);
  }

  .of-calls-list-scroll {
    max-height: 240px;
  }

  .of-calls-columns {
    grid-template-columns: minmax(0, 1fr);
  }
}
`;export{ar as CallsView,ar as default};