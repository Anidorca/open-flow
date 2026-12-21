import{a as e,n as t,o as n,t as r}from"./index-CwAgZ2Ch.js";var i=n(e(),1),a=r(),o=45,s=`Control`,c=3,l=30,u=864e5,ee={averageWpm:0,wordsDictated:0,timeSavedSeconds:0,dictationCount:0,dailyStreakDays:0,todayWords:0,baselineTypingWpm:o};function d(){if(typeof window<`u`)return window}function f(){let e=d();if(e)return e.openflow??e.openFlow??e.electronAPI}function p(e){return typeof e==`object`&&!!e}function m(e){return typeof e==`number`&&Number.isFinite(e)&&e>=0?e:void 0}function h(e){return typeof e==`string`&&e.trim().length>0?e.trim():null}function g(e){return e.replace(/^Default\s*-\s*/i,``).replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i,``).trim()}function te(e){let t=h(e.formattedText)??h(e.text)??h(e.rawText)??``;return{formattedText:t,rawText:h(e.rawText)??h(e.text)??t}}function _(e){if(!p(e))return{};let t={},n=m(e.averageWpm);n!==void 0&&(t.averageWpm=n);let r=m(e.wordsDictated)??m(e.totalWords);r!==void 0&&(t.wordsDictated=r);let i=m(e.timeSavedSeconds),a=m(e.estimatedTimeSavedMs),o=m(e.timeSavedMinutes);i===void 0?a===void 0?o!==void 0&&(t.timeSavedSeconds=Math.round(o*60)):t.timeSavedSeconds=Math.round(a/1e3):t.timeSavedSeconds=i;let s=m(e.dictationCount)??m(e.totalTranscripts)??m(e.totalDictations);s!==void 0&&(t.dictationCount=s);let c=m(e.todayWords)??m(e.wordsToday);c!==void 0&&(t.todayWords=c);let l=m(e.dailyStreakDays);l!==void 0&&(t.dailyStreakDays=l);let u=m(e.baselineTypingWpm);return u!==void 0&&u>0&&(t.baselineTypingWpm=u),t}function ne(e){if(!p(e))return null;let{formattedText:t,rawText:n}=te(e),r=h(e.error);if(!t&&!r)return null;let i=m(e.createdAt)??Date.now(),a=h(e.id)??`recent-${i}-${Math.abs(t.length*31)}`,o=m(e.durationMs)??0,s=m(e.wordCount)??ae(t),c=m(e.wpm)??0;c===0&&s>0&&o>=1e3&&(c=Math.round(s/o*6e4));let l=n.trim(),u=t.trim();return{id:a,formattedText:u||r||``,rawText:l,hasCleanupChanges:!!l&&!!u&&l!==u,createdAt:i,durationMs:o,wordCount:s,wpm:c,appName:h(e.appName),style:h(e.style),injected:typeof e.injected!=`boolean`||e.injected,error:r}}function v(e){let t=Array.isArray(e)?e:p(e)&&Array.isArray(e.items)?e.items:[],n=new Set,r=[];for(let e of t){let t=ne(e);t&&!n.has(t.id)&&(n.add(t.id),r.push(t))}return r.sort((e,t)=>t.createdAt-e.createdAt)}function re(e){let t=e.trim();if(!t)return``;let n=t.toLowerCase().replace(/\s+/g,``);return n===`control+alt`||n===`ctrl+alt`||n===`control+option`||n===`ctrl+option`?`Ctrl + Option`:n===`rightalt`||n===`rightoption`?`Right Option`:n===`leftalt`||n===`leftoption`?`Left Option`:n===`control`||n===`ctrl`?`Control`:n===`leftcontrol`||n===`leftctrl`?`Left Control`:n===`rightcontrol`||n===`rightctrl`?`Right Control`:n===`capslock`?`Caps Lock`:n===`fn`||n===`globe`?`Fn`:n===`alt+space`||n===`option+space`?`Option + Space`:n===`mouse4`||n===`mouseback`?`Mouse 4 (Back)`:n===`mouse5`||n===`mouseforward`?`Mouse 5 (Forward)`:n===`mousemiddle`||n===`mouse3`?`Middle Click`:n===`mouse6`?`Mouse 6 (Thumb)`:t.replace(/\bCommandOrControl\b/g,`⌘/Ctrl`).replace(/\bControl\b/g,`Ctrl`).replace(/\bAlt\b/g,`Option`).replace(/\+/g,` + `)}function ie(e){if(!p(e))return null;let t=p(e.hotkeys)?e.hotkeys:void 0,n=p(e.general)?e.general:void 0,r=p(e.audio)?e.audio:void 0,i=h(t?.pushToTalk)??h(t?.toggleDictation)??h(e.pushToTalkHotkey),a=h(t?.mouseButton)??h(e.mouseButton),o=h(t?.mouseSendButton)??h(e.mouseSendButton),s=n?.overlayPosition??e.overlayPosition;return{shortcut:i,mouseButton:a,mouseSendButton:o,overlayPosition:s===`top`||s===`bottom`||s===`cursor`?s:`bottom`,inputDeviceId:typeof r?.inputDeviceId==`string`?r.inputDeviceId:typeof e.microphoneId==`string`?e.microphoneId:null,inputDeviceLabel:typeof r?.inputDeviceLabel==`string`&&r.inputDeviceLabel.trim()?r.inputDeviceLabel.trim():typeof e.inputDeviceLabel==`string`&&e.inputDeviceLabel.trim()?e.inputDeviceLabel.trim():null}}function ae(e){let t=e.trim();return t?t.split(/\s+/).length:0}function oe(e,t,n=o){if(e<=0||t<=0||n<=0)return 0;let r=e/n*60,i=e/t*60;return Math.max(0,Math.round(r-i))}function se(e){return new Intl.NumberFormat(void 0,{maximumFractionDigits:0}).format(Math.max(0,Math.round(e)))}function ce(e){let t=Math.max(0,Math.round(e));if(t===0)return`0m`;if(t<60)return`< 1m`;let n=Math.round(t/60),r=Math.floor(n/60),i=n%60;return r===0?`${i}m`:i===0?`${r}h`:`${r}h ${i}m`}function y(e){let t=new Date(e);return`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,`0`)}-${String(t.getDate()).padStart(2,`0`)}`}function le(e,t=Date.now()){if(!Number.isFinite(e)||e<=0)return``;let n=Math.max(0,t-e),r=Math.floor(n/6e4);if(r<1)return`Just now`;if(r<60)return`${r}m ago`;let i=Math.floor(r/60);if(i<24&&y(e)===y(t))return`${i}h ago`;let a=y(t-u);return y(e)===a?`Yesterday`:new Intl.DateTimeFormat(void 0,{month:`short`,day:`numeric`}).format(new Date(e))}function ue(e,t=Date.now()){let n=new Map,r=new Map;for(let t of e){if(!Number.isFinite(t.createdAt)||t.createdAt<=0)continue;let e=y(t.createdAt),i=n.get(e)??{words:0,count:0};n.set(e,{words:i.words+Math.max(0,t.wordCount),count:i.count+1}),t.appName&&r.set(t.appName,(r.get(t.appName)??0)+1)}let i=function(e){let t=new Date(e);return new Date(t.getFullYear(),t.getMonth(),t.getDate())}(t),a=y(i.getTime()),o=n.get(a)?.words??0,s=0,c=new Date(i.getTime());for(n.has(a)||c.setDate(c.getDate()-1);n.has(y(c.getTime()));)s+=1,c.setDate(c.getDate()-1);let l=new Intl.DateTimeFormat(void 0,{weekday:`short`}),u=[],ee=0;for(let e=6;e>=0;--e){let t=new Date(i.getTime());t.setDate(i.getDate()-e);let r=y(t.getTime()),a=n.get(r),o=a?.words??0;ee+=o,u.push({dayKey:r,label:l.format(t).slice(0,3),words:o,count:a?.count??0,isToday:e===0})}let d=null,f=0;for(let[e,t]of r.entries())t>f&&(d=e,f=t);return{todayWords:o,dailyStreakDays:s,weeklyPoints:u,weeklyWords:ee,topAppName:d}}async function de(e){if(!e)return!1;if(typeof navigator<`u`&&navigator.clipboard?.writeText)try{return await navigator.clipboard.writeText(e),!0}catch{}if(typeof document<`u`){let t=document.createElement(`textarea`);t.value=e,t.setAttribute(`readonly`,``),t.style.position=`fixed`,t.style.opacity=`0`,t.style.pointerEvents=`none`,document.body.appendChild(t),t.select();try{return document.execCommand(`copy`)}catch{return!1}finally{document.body.removeChild(t)}}return!1}async function et(e){return e.transcripts?.stats?_(await e.transcripts.stats()):e.stats?.get?_(await e.stats.get()):e.getStats?_(await e.getStats()):e.invoke?_(await e.invoke(`transcripts:stats`)):null}async function tt(e){return e.transcripts?.list?v(await e.transcripts.list({limit:l})):e.history?.list?v(await e.history.list({limit:l})):e.invoke?v(await e.invoke(`transcripts:list`,{limit:l})):null}async function nt(){let e=[],t=new Set,n=`Mac Default Microphone`,r=(r,i)=>{let a=r.trim();if(!a)return;if(a==="default"){let e=g(i);e&&(n=`Mac Default (${e})`);return}if(a===`communications`||t.has(a))return;t.add(a);let o=g(i);e.push({deviceId:a,label:o||`Microphone ${e.length+1}`})};if(typeof navigator<`u`&&navigator.mediaDevices?.enumerateDevices)try{let e=await navigator.mediaDevices.enumerateDevices();for(let t of e)t.kind===`audioinput`&&r(t.deviceId,t.label)}catch{}let i=f();if(e.length===0&&i?.audio?.listDevices)try{let e=await i.audio.listDevices();if(Array.isArray(e))for(let t of e)r(t.deviceId,t.label)}catch{}return{defaultLabel:n,devices:e}}var rt=({size:e=15})=>a.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[a.jsx(`rect`,{x:`9`,y:`2`,width:`6`,height:`12`,rx:`3`}),a.jsx(`path`,{d:`M5 10a7 7 0 0 0 14 0`}),a.jsx(`line`,{x1:`12`,y1:`17`,x2:`12`,y2:`22`}),a.jsx(`line`,{x1:`8`,y1:`22`,x2:`16`,y2:`22`})]}),it=({size:e=14})=>a.jsx(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`currentColor`,"aria-hidden":`true`,children:a.jsx(`rect`,{x:`6`,y:`6`,width:`12`,height:`12`,rx:`2.5`})}),at=({size:e=13})=>a.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[a.jsx(`rect`,{x:`9`,y:`9`,width:`13`,height:`13`,rx:`2`}),a.jsx(`path`,{d:`M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1`})]}),ot=({size:e=13})=>a.jsx(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2.4`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:a.jsx(`polyline`,{points:`20 6 9 17 4 12`})}),st=`
.of-home-root {
  --of-surface: var(--hub-bg-surface, #141413);
  --of-surface-subtle: var(--hub-bg-surface-subtle, #1b1a16);
  --of-surface-hover: var(--hub-bg-surface-hover, rgba(255, 255, 255, 0.055));
  --of-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.08));
  --of-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
  --of-text: var(--hub-text-primary, #f4f4f2);
  --of-muted: var(--hub-text-secondary, rgba(244, 244, 242, 0.62));
  --of-subtle: var(--hub-text-tertiary, rgba(244, 244, 242, 0.38));
  --of-mint: var(--hub-accent, #c2eae0);
  --of-mint-hover: var(--hub-accent-hover, #d4f3eb);
  --of-mint-soft: var(--hub-accent-soft, rgba(194, 234, 224, 0.12));
  --of-mint-fg: var(--hub-accent-fg, #090802);
  --of-go: var(--hub-status-ready, #2ce890);
  --of-go-soft: rgba(44, 232, 144, 0.14);
  --of-danger: var(--hub-danger, #f87171);
  --of-danger-soft: var(--hub-danger-soft, rgba(248, 113, 113, 0.14));

  color: var(--of-text);
  font-family: var(--hub-font-sans, 'Geist', 'Inter', -apple-system, sans-serif);
  width: 100%;
  box-sizing: border-box;
}

.of-home-root *,
.of-home-root *::before,
.of-home-root *::after {
  box-sizing: border-box;
}

.of-home-stack {
  width: 100%;
  max-width: 860px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.of-home-card {
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  border-radius: 18px;
  padding: 24px 26px;
  display: flex;
  flex-direction: column;
  gap: 20px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.035);
}

/* Card 1: Quick Controls Bar */
.of-home-controls-bar {
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  border-radius: 16px;
  padding: 14px 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.035);
}

.of-home-mic-picker {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex: 1 1 250px;
  min-width: 0;
  padding: 6px 12px;
  border-radius: 11px;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
  transition: border-color 150ms ease;
}

.of-home-mic-picker:focus-within {
  border-color: var(--of-mint);
}

.of-home-live-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: var(--of-go);
  box-shadow: 0 0 8px rgba(44, 232, 144, 0.65);
  flex-shrink: 0;
}

.of-home-mic-icon {
  color: var(--of-mint);
  display: inline-flex;
  flex-shrink: 0;
}

.of-home-mic-select {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  color: var(--of-text);
  font-family: inherit;
  font-size: 13.5px;
  font-weight: 500;
  outline: none;
  cursor: pointer;
  text-overflow: ellipsis;
}

.of-home-mic-select option {
  background: var(--hub-bg-surface, #141413);
  color: var(--hub-text-primary, #f4f4f2);
}

.of-home-mic-saved {
  font-size: 11.5px;
  font-weight: 550;
  color: var(--of-go);
  white-space: nowrap;
}

.of-home-pills-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.of-home-shortcut-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  border-radius: 11px;
  border: 1px solid var(--of-border);
  background: var(--of-surface-subtle);
  color: var(--of-muted);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 150ms ease, background-color 150ms ease, color 150ms ease;
}

.of-home-shortcut-pill:hover {
  border-color: var(--of-border-strong);
  background: var(--of-surface-hover);
  color: var(--of-text);
}

.of-home-kbd {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 6px;
  font-family: var(--hub-font-mono, 'Geist Mono', monospace);
  font-size: 11.5px;
  font-weight: 550;
  background: rgba(255, 255, 255, 0.07);
  border: 1px solid var(--of-border-strong);
  color: var(--of-text);
}

.of-home-kbd--mint {
  background: var(--of-mint-soft);
  border-color: rgba(194, 234, 224, 0.32);
  color: var(--of-mint);
}

.of-home-notch-badge {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 12px;
  border-radius: 999px;
  border: 1px solid var(--of-border);
  background: rgba(255, 255, 255, 0.035);
  color: var(--of-muted);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 150ms ease, color 150ms ease;
}

.of-home-notch-badge:hover {
  border-color: var(--of-border-strong);
  color: var(--of-text);
}

.of-home-notch-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--of-mint);
}

/* Card 2: Fun Milestone & Stats Card */
.of-home-milestone-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.of-home-milestone-left {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  flex: 1 1 320px;
}

.of-home-kicker {
  font-family: var(--hub-font-mono, 'Geist Mono', monospace);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--of-mint);
}

.of-home-milestone-headline {
  margin: 0;
  font-size: 23px;
  font-weight: 500;
  letter-spacing: -0.025em;
  line-height: 1.24;
  color: var(--of-text);
}

.of-home-milestone-speed {
  margin: 0;
  font-size: 14px;
  font-weight: 450;
  color: var(--of-muted);
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.of-home-fun-fact {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 8px 13px;
  border-radius: 12px;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
  font-size: 12.5px;
  font-weight: 480;
  color: var(--of-text);
  line-height: 1.35;
}

.of-home-progress-wrap {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.of-home-progress-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 12.5px;
  color: var(--of-muted);
  font-variant-numeric: tabular-nums;
}

.of-home-progress-pct {
  font-family: var(--hub-font-mono, 'Geist Mono', monospace);
  font-size: 12px;
  font-weight: 550;
  color: var(--of-mint);
}

.of-home-progress-track {
  height: 8px;
  width: 100%;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid var(--of-border);
  overflow: hidden;
}

.of-home-progress-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--of-mint) 0%, var(--of-go) 100%);
  transition: width 300ms cubic-bezier(0.22, 1, 0.36, 1);
}

.of-home-stats-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  padding-top: 18px;
  border-top: 1px solid var(--of-border);
}

.of-home-stat-tile {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 16px;
  border-radius: 13px;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
}

.of-home-stat-label {
  font-size: 12px;
  font-weight: 480;
  color: var(--of-muted);
}

.of-home-stat-value {
  font-size: 24px;
  font-weight: 550;
  letter-spacing: -0.025em;
  line-height: 1.15;
  color: var(--of-text);
  font-variant-numeric: tabular-nums;
}

/* Card 3: Voice Test + Last 3 Notes */
.of-home-test-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.of-home-test-title-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.of-home-card-title {
  margin: 0;
  font-size: 17px;
  font-weight: 520;
  letter-spacing: -0.02em;
  color: var(--of-text);
}

.of-home-listening-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 4px 11px;
  border-radius: 999px;
  background: var(--of-go-soft);
  border: 1px solid rgba(44, 232, 144, 0.35);
  color: var(--of-go);
  font-family: var(--hub-font-mono, 'Geist Mono', monospace);
  font-size: 12px;
  font-weight: 550;
}

.of-home-pulse-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
  animation: of-home-pulse 1.1s ease-in-out infinite;
}

@keyframes of-home-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
}

.of-home-btn-mint {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 40px;
  padding: 0 18px;
  border-radius: 10px;
  border: 1px solid var(--of-mint);
  background: var(--of-mint);
  color: var(--of-mint-fg);
  font-family: inherit;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: filter 150ms ease, transform 120ms ease;
}

.of-home-btn-mint:hover {
  filter: brightness(1.06);
}

.of-home-btn-mint:active {
  transform: scale(0.985);
}

.of-home-btn-mint.is-listening {
  background: var(--of-danger-soft);
  border-color: rgba(248, 113, 113, 0.45);
  color: var(--of-danger);
}

.of-home-btn-ghost {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--of-border-strong);
  background: rgba(255, 255, 255, 0.04);
  color: var(--of-text);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 140ms ease, border-color 140ms ease;
}

.of-home-btn-ghost:hover {
  background: var(--of-surface-hover);
  border-color: rgba(255, 255, 255, 0.25);
}

.of-home-textarea {
  width: 100%;
  min-height: 92px;
  resize: vertical;
  border-radius: 12px;
  border: 1px solid var(--of-border);
  background: var(--hub-bg-input, #0b0b09);
  color: var(--of-text);
  font-family: inherit;
  font-size: 14.5px;
  line-height: 1.55;
  padding: 13px 15px;
  user-select: text;
  outline: none;
  transition: border-color 150ms ease, box-shadow 150ms ease;
}

.of-home-textarea::placeholder {
  color: var(--of-subtle);
}

.of-home-textarea:focus,
.of-home-textarea.is-listening {
  border-color: var(--of-mint);
  box-shadow: 0 0 0 3px var(--of-mint-soft);
}

.of-home-test-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: -10px;
}

.of-home-notice {
  margin: 0;
  font-size: 12.5px;
  color: var(--of-muted);
}

.of-home-notes-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 18px;
  border-top: 1px solid var(--of-border);
}

.of-home-notes-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.of-home-notes-label {
  font-size: 13px;
  font-weight: 550;
  color: var(--of-muted);
}

.of-home-link-btn {
  padding: 0;
  border: none;
  background: transparent;
  color: var(--of-mint);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
}

.of-home-link-btn:hover {
  text-decoration: underline;
}

.of-home-notes-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.of-home-note-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
}

.of-home-note-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  flex: 1;
}

.of-home-note-text {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.45;
  color: var(--of-text);
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  user-select: text;
}

.of-home-note-time {
  font-size: 11.5px;
  color: var(--of-subtle);
}

.of-home-empty-notes {
  margin: 0;
  font-size: 13px;
  color: var(--of-subtle);
  padding: 8px 2px;
}

@media (max-width: 720px) {
  .of-home-stats-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .of-home-card {
    padding: 20px;
  }
}
`,b=({shortcutLabel:e,stats:n,recentTranscripts:r,maxRecentItems:u=c,isDictating:m,liveTranscript:h,onStartTestDictation:g,onStopTestDictation:y,onCopyTranscript:b,onOpenHistory:ct,onOpenSettings:lt,className:ut})=>{var dt;let[x,en]=i.useState({}),[tn,nn]=i.useState([]),[rn,an]=i.useState(null),[on,sn]=i.useState(null),[cn,ln]=i.useState(null),[un,dn]=i.useState(`bottom`),[S,er]=i.useState([]),[tr,nr]=i.useState(`Mac Default Microphone`),[C,rr]=i.useState(``),[ir,ar]=i.useState(``),[or,sr]=i.useState(!1),[w,T]=i.useState(``),[E,D]=i.useState(``),[O,k]=i.useState(!1),[cr,lr]=i.useState(!1),[ur,A]=i.useState(0),[j,M]=i.useState(null),[dr,ei]=i.useState(!1),[ti,ni]=i.useState(null),N=i.useRef(null),P=i.useRef(null),F=i.useRef(null),I=i.useRef(null),L=i.useRef(null),R=i.useRef(null),ri=i.useRef(null),z=i.useRef(!1),B=i.useRef(!1),V=i.useRef(!1),H=i.useRef(!0),U=i.useRef(null);i.useEffect(()=>{B.current=O},[O]);let ii=e??rn??s,W=i.useMemo(()=>e||re(ii),[ii,e]),ai=i.useMemo(()=>on?re(on):null,[on]),oi=i.useMemo(()=>cn?re(cn):null,[cn]),si=i.useMemo(()=>{var e=un;return e===`bottom`?`Bottom Bar`:e===`cursor`?`Follow Cursor`:`Top Notch`},[un]),G=i.useMemo(()=>r?v(r):tn,[tn,r]),K=i.useMemo(()=>ue(G),[G]),q=i.useMemo(()=>{let e={...ee,...x,...n,todayWords:n?.todayWords??x.todayWords??K.todayWords,dailyStreakDays:n?.dailyStreakDays??x.dailyStreakDays??K.dailyStreakDays},t=e.baselineTypingWpm&&e.baselineTypingWpm>0?e.baselineTypingWpm:o,r=e.timeSavedSeconds>0?e.timeSavedSeconds:oe(e.wordsDictated,e.averageWpm,t);return{...e,baselineTypingWpm:t,timeSavedSeconds:r}},[K.dailyStreakDays,K.todayWords,x,n]),J=i.useCallback(async()=>{let{defaultLabel:e,devices:t}=await nt();H.current&&(nr(e),er(t))},[]);i.useEffect(()=>{J();let e=typeof navigator<`u`?navigator.mediaDevices:void 0;if(!e?.addEventListener)return;let t=()=>{J()};return e.addEventListener(`devicechange`,t),()=>{e.removeEventListener(`devicechange`,t)}},[J]);let Y=i.useCallback(e=>{let t=e.trim();if(!t)return;let n=ri.current?.value?.trimEnd()??``;n&&n.endsWith(t)||T(e=>{let n=e.trimEnd();return n.endsWith(t)?e:n?`${n} ${t}`:t})},[]),ci=i.useCallback(async e=>{rr(e);let t=S.find(t=>t.deviceId===e),n=e?t?.label??``:``;ar(n);let r=f(),i={audio:{inputDeviceId:e,inputDeviceLabel:n}};try{r?.settings?.update?await r.settings.update(i):r?.invoke&&await r.invoke(`settings:update`,i),H.current&&(sr(!0),L.current!==null&&window.clearTimeout(L.current),L.current=window.setTimeout(()=>{H.current&&sr(!1)},1600))}catch{}},[S]),li=i.useCallback(async()=>{let e=f();if(e)try{let[t,n,r,i]=await Promise.all([et(e).catch(()=>null),e.app?.getState?e.app.getState().catch(()=>null):Promise.resolve(null),e.settings?.get?e.settings.get().catch(()=>null):Promise.resolve(null),tt(e).catch(()=>null)]);if(!H.current)return;t&&en(e=>({...e,...t})),i&&nn(i),p(n)&&typeof n.isRecording==`boolean`&&lr(n.isRecording);let a=ie(r);a&&(a.shortcut&&an(a.shortcut),sn(a.mouseButton),ln(a.mouseSendButton),dn(a.overlayPosition),a.inputDeviceId!==null&&rr(a.inputDeviceId==="default"?``:a.inputDeviceId),a.inputDeviceLabel!==null&&ar(a.inputDeviceLabel))}catch{}},[]);i.useEffect(()=>{li();let e=f();if(!e)return;let t=[],n=e=>{typeof e==`function`&&t.push(e)};return e.events?.onStateChanged&&n(e.events.onStateChanged(e=>{p(e)&&typeof e.isRecording==`boolean`&&lr(e.isRecording)})),e.events?.onPartialTranscript&&n(e.events.onPartialTranscript(t=>{if(!z.current&&!B.current&&!V.current||!p(t)||typeof t.text!=`string`)return;let n=!e.isWebShim;if(t.isFinal){let e=t.text.trim();e&&!(n&&z.current)&&Y(e),D(``)}else D(t.text)})),e.events?.onTranscriptCreated&&n(e.events.onTranscriptCreated(t=>{if(p(t)){let n=ne(t);if(n&&nn(e=>{let t=e.filter(e=>e.id!==n.id);return[n,...t].slice(0,l)}),!e.isWebShim&&z.current&&t.injected!==!1){let e=typeof t.id==`string`?t.id:null;e&&(U.current=e),D(``),V.current=!1,R.current!==null&&(window.clearTimeout(R.current),R.current=null)}else if(z.current||B.current||V.current){let e=typeof t.id==`string`?t.id:null;if(!(e&&U.current===e)){let{formattedText:n}=te(t);n&&(e&&(U.current=e),Y(n),D(``))}V.current=!1,R.current!==null&&(window.clearTimeout(R.current),R.current=null)}}et(e).then(e=>{H.current&&e&&en(t=>({...t,...e}))}).catch(()=>void 0)})),e.events?.onSettingsChanged&&n(e.events.onSettingsChanged(e=>{let t=ie(e);t&&(t.shortcut&&an(t.shortcut),sn(t.mouseButton),ln(t.mouseSendButton),dn(t.overlayPosition),t.inputDeviceId!==null&&rr(t.inputDeviceId==="default"?``:t.inputDeviceId),t.inputDeviceLabel!==null&&ar(t.inputDeviceLabel))})),e.events?.onError&&n(e.events.onError(e=>{p(e)&&typeof e.message==`string`&&(B.current||V.current)&&(M(e.message),k(!1),V.current=!1)})),e.stats?.onUpdate&&n(e.stats.onUpdate(e=>{en(t=>({...t,..._(e)}))})),e.dictation?.onStatusChange&&n(e.dictation.onStatusChange(e=>{lr(!!e)})),e.dictation?.onTranscript&&n(e.dictation.onTranscript(e=>{let t=typeof e==`string`?e:p(e)&&typeof e.text==`string`?e.text:``;t&&(typeof e==`string`||p(e)&&e.isFinal!==!1?(T(e=>e?`${e.trimEnd()} ${t.trim()}`:t.trim()),D(``)):D(t))})),()=>{for(let e of t)e()}},[Y,li]),i.useEffect(()=>{typeof h==`string`&&h.length>0?D(h):h===``&&D(``)},[h]);let X=!!(m||O||cr);i.useEffect(()=>{if(!X){P.current=null;return}(z.current||O)&&(V.current=!0,R.current!==null&&(window.clearTimeout(R.current),R.current=null)),P.current=Date.now(),A(0);let e=window.setInterval(()=>{P.current!==null&&A(Math.max(0,Math.floor((Date.now()-P.current)/1e3)))},500);return()=>{window.clearInterval(e),P.current=null}},[X,O]),i.useEffect(()=>(H.current=!0,()=>{if(H.current=!1,N.current){try{N.current.stop()}catch{}N.current=null}F.current!==null&&window.clearTimeout(F.current),I.current!==null&&window.clearTimeout(I.current),L.current!==null&&window.clearTimeout(L.current),R.current!==null&&window.clearTimeout(R.current)}),[]);let ui=i.useCallback(async()=>{if(N.current){try{N.current.stop()}catch{}N.current=null}if(V.current=!0,R.current!==null&&window.clearTimeout(R.current),R.current=window.setTimeout(()=>{V.current=!1,R.current=null},3e4),k(!1),D(``),y){await y();return}let e=f();if(e?.dictation?.stopTest)await e.dictation.stopTest();else if(e?.stopTestDictation)await e.stopTestDictation();else if(e?.dictation?.stop){let t=await e.dictation.stop().catch(()=>null);if(p(t)){let n=typeof t.id==`string`?t.id:null;if(n&&U.current===n)return;if(!e.isWebShim&&z.current&&t.injected!==!1){n&&(U.current=n);return}let{formattedText:r}=te(t);r&&(n&&(U.current=n),Y(r))}}},[Y,y]),di=i.useCallback(async()=>{M(null),P.current=Date.now(),A(0),z.current=!0,ri.current?.focus();let e=f(),t=g?()=>g():e?.dictation?.startTest?()=>e.dictation.startTest():e?.startTestDictation?()=>e.startTestDictation():e?.dictation?.start?()=>e.dictation.start({mode:`toggle`}):void 0;if(t){V.current=!0,k(!0);try{await t()}catch(e){if(V.current=!1,H.current){k(!1);let t=e instanceof Error?e.message:`Unable to start voice test`;M(t)}}return}let n=d(),r=n?.SpeechRecognition??n?.webkitSpeechRecognition;if(r)try{let e=new r;e.continuous=!0,e.interimResults=!0,e.lang=navigator.language||`en-US`,e.onresult=e=>{let t=``,n=``;for(let r=e.resultIndex;r<e.results.length;r+=1){let i=e.results[r],a=i[0]?.transcript??``;i.isFinal?t+=a:n+=a}t.trim()&&T(e=>e?`${e.trimEnd()} ${t.trim()}`:t.trim()),D(n)},e.onerror=e=>{let t=e.error||e.message||`error`;M(`Voice test stopped (${t}).`),k(!1),D(``)},e.onend=()=>{k(!1),D(``),N.current=null},N.current=e,k(!0),e.start();return}catch{N.current=null}M(`Hold ${W} to speak, or type here to try it out.`)},[W,g]),ea=i.useCallback(()=>{X?ui():di()},[X,di,ui]),ta=i.useCallback(()=>{V.current=!1,R.current!==null&&(window.clearTimeout(R.current),R.current=null),T(``),D(``),A(0),M(null)},[]),na=i.useCallback(async()=>{let e=[w,E].filter(Boolean).join(` `).trim();e&&await de(e)&&H.current&&(ei(!0),F.current!==null&&window.clearTimeout(F.current),F.current=window.setTimeout(()=>{H.current&&ei(!1)},1500))},[E,w]),ra=i.useCallback(async e=>{let t=!1;if(b)t=await b(e.formattedText,e)!==!1;else{let n=f();n?.transcripts?.copy&&(t=await n.transcripts.copy(e.id).catch(()=>!1)),t||=await de(e.formattedText)}t&&H.current&&(ni(e.id),I.current!==null&&window.clearTimeout(I.current),I.current=window.setTimeout(()=>{H.current&&ni(null)},1500))},[b]),Z=E?w?`${w.trimEnd()} ${E}`:E:w,Q=q.dailyStreakDays??0,$=i.useMemo(()=>t({totalWords:q.wordsDictated,averageWpm:q.averageWpm,totalSessions:q.dictationCount,streakDays:Q}),[q.averageWpm,q.dictationCount,q.wordsDictated,Q]),ia=i.useMemo(()=>G.slice(0,Math.max(1,u)),[u,G]),aa=C===``||S.some(e=>e.deviceId===C);return a.jsxs(`section`,{className:ut?`of-home-root ${ut}`:`of-home-root`,"aria-label":`Open Flow Home`,children:[a.jsx(`style`,{children:st}),a.jsxs(`div`,{className:`of-home-stack`,children:[a.jsxs(`section`,{className:`of-home-controls-bar`,"aria-label":`Quick dictation controls`,children:[a.jsxs(`label`,{className:`of-home-mic-picker`,children:[a.jsx(`span`,{className:`of-home-live-dot`,"aria-hidden":`true`}),a.jsx(`span`,{className:`of-home-mic-icon`,children:a.jsx(rt,{size:15})}),a.jsxs(`select`,{"aria-label":`Choose microphone`,className:`of-home-mic-select`,value:C,onFocus:()=>void J(),onChange:e=>void ci(e.target.value),children:[a.jsx(`option`,{value:``,children:tr}),aa?null:a.jsx(`option`,{value:C,children:ir||`Saved Microphone`}),S.map(e=>a.jsx(`option`,{value:e.deviceId,children:e.label},e.deviceId))]}),or?a.jsx(`span`,{className:`of-home-mic-saved`,children:`Saved ✓`}):null]}),a.jsxs(`div`,{className:`of-home-pills-row`,children:[a.jsxs(`button`,{type:`button`,className:`of-home-shortcut-pill`,onClick:lt,title:`Change shortcut in Settings`,children:[a.jsx(`span`,{children:`Talk:`}),a.jsx(`kbd`,{className:`of-home-kbd`,"data-testid":`home-keyboard-shortcut`,children:W}),ai?a.jsxs(a.Fragment,{children:[a.jsx(`span`,{children:`Mouse:`}),a.jsx(`kbd`,{className:`of-home-kbd of-home-kbd--mint`,"data-testid":`home-mouse-shortcut`,children:ai})]}):null,oi?a.jsxs(`kbd`,{className:`of-home-kbd`,"data-testid":`home-mouse-send-shortcut`,children:[oi,` · Send`]}):null]}),a.jsxs(`button`,{type:`button`,className:`of-home-notch-badge`,"data-testid":`home-notch-badge`,onClick:lt,title:`Change floating pill position in Settings`,children:[a.jsx(`span`,{className:`of-home-notch-dot`,"aria-hidden":`true`}),a.jsx(`span`,{children:si})]})]})]}),a.jsxs(`article`,{className:`of-home-card`,"data-testid":`home-milestone-card`,"aria-label":`Voice stats and milestone progress`,children:[a.jsxs(`div`,{className:`of-home-milestone-head`,children:[a.jsxs(`div`,{className:`of-home-milestone-left`,children:[a.jsx(`span`,{className:`of-home-kicker`,children:`Voice Stats`}),a.jsxs(`h2`,{className:`of-home-milestone-headline`,children:[$.current.emoji,` `,$.headline]}),a.jsxs(`p`,{className:`of-home-milestone-speed`,children:[a.jsx(`span`,{"aria-hidden":`true`,children:`⚡`}),a.jsx(`span`,{children:$.speedLine})]})]}),a.jsxs(`div`,{className:`of-home-fun-fact`,"data-testid":`home-milestone-fun-fact`,children:[a.jsx(`span`,{"aria-hidden":`true`,children:$.timeSavedMinutes>=4?`☕`:`✨`}),a.jsx(`span`,{children:$.funFact})]})]}),a.jsxs(`div`,{className:`of-home-progress-wrap`,children:[a.jsxs(`div`,{className:`of-home-progress-meta`,children:[a.jsx(`span`,{children:$.next?`Next: ${$.next.title} · ${se($.wordsToNext)} words to go`:`All milestones unlocked 🏆`}),a.jsxs(`span`,{className:`of-home-progress-pct`,children:[$.progressPct,`%`]})]}),a.jsx(`div`,{className:`of-home-progress-track`,role:`progressbar`,"aria-label":`Progress toward next milestone`,"aria-valuemin":0,"aria-valuemax":100,"aria-valuenow":$.progressPct,children:a.jsx(`div`,{className:`of-home-progress-fill`,style:{width:`${Math.max($.totalWords>0?4:0,$.progressPct)}%`}})})]}),a.jsxs(`div`,{className:`of-home-stats-row`,children:[a.jsxs(`div`,{className:`of-home-stat-tile`,children:[a.jsx(`span`,{className:`of-home-stat-label`,children:`Total Words`}),a.jsx(`span`,{className:`of-home-stat-value`,children:se(q.wordsDictated)})]}),a.jsxs(`div`,{className:`of-home-stat-tile`,children:[a.jsx(`span`,{className:`of-home-stat-label`,children:`Speed (WPM)`}),a.jsx(`span`,{className:`of-home-stat-value`,children:q.averageWpm>0?`${Math.round(q.averageWpm)}`:`—`})]}),a.jsxs(`div`,{className:`of-home-stat-tile`,children:[a.jsx(`span`,{className:`of-home-stat-label`,children:`Time Saved`}),a.jsx(`span`,{className:`of-home-stat-value`,children:ce(q.timeSavedSeconds)})]}),a.jsxs(`div`,{className:`of-home-stat-tile`,children:[a.jsx(`span`,{className:`of-home-stat-label`,children:`Day Streak`}),a.jsx(`span`,{className:`of-home-stat-value`,children:Q>0?`${Q}d`:`0d`})]})]})]}),a.jsxs(`section`,{className:`of-home-card`,"aria-label":`Voice test and recent notes`,children:[a.jsxs(`div`,{className:`of-home-test-head`,children:[a.jsxs(`div`,{className:`of-home-test-title-wrap`,children:[a.jsx(`h2`,{className:`of-home-card-title`,children:`Try your voice`}),X?a.jsxs(`span`,{className:`of-home-listening-pill`,children:[a.jsx(`span`,{className:`of-home-pulse-dot`}),`Listening • `,(dt=ur,`${Math.floor(dt/60)}:${Math.floor(dt%60).toString().padStart(2,`0`)}`)]}):null]}),a.jsxs(`button`,{type:`button`,className:`of-home-btn-mint${X?` is-listening`:``}`,"aria-label":X?`Stop test`:`Start test`,onClick:ea,children:[X?a.jsx(it,{size:13}):a.jsx(rt,{size:15}),a.jsx(`span`,{children:X?`Stop test`:`Click to test your voice`})]})]}),a.jsx(`textarea`,{ref:ri,className:`of-home-textarea${X?` is-listening`:``}`,value:Z,onChange:e=>{T(e.target.value),D(``)},onKeyDown:e=>{e.key===`Escape`&&X&&(e.preventDefault(),ui())},onFocus:()=>{z.current=!0},onBlur:()=>{z.current=!1},placeholder:`Click the button above or hold ${W} and say anything…`,"aria-label":`Test dictation input`,"aria-live":`polite`}),j||Z?a.jsxs(`div`,{className:`of-home-test-actions`,children:[a.jsx(`p`,{className:`of-home-notice`,role:j?`status`:void 0,children:j??`${se(ae(Z))} words`}),Z?a.jsxs(`div`,{className:`of-home-pills-row`,children:[a.jsxs(`button`,{type:`button`,className:`of-home-btn-ghost`,onClick:()=>void na(),children:[dr?a.jsx(ot,{}):a.jsx(at,{}),a.jsx(`span`,{children:dr?`Copied`:`Copy`})]}),a.jsx(`button`,{type:`button`,className:`of-home-btn-ghost`,onClick:ta,children:`Clear`})]}):null]}):null,a.jsxs(`div`,{className:`of-home-notes-section`,children:[a.jsxs(`div`,{className:`of-home-notes-head`,children:[a.jsx(`span`,{className:`of-home-notes-label`,children:`Last 3 notes`}),ct?a.jsx(`button`,{type:`button`,className:`of-home-link-btn`,onClick:ct,children:`View all →`}):null]}),ia.length===0?a.jsx(`p`,{className:`of-home-empty-notes`,children:`Your latest voice notes will show up here so you can copy them in one click.`}):a.jsx(`div`,{className:`of-home-notes-list`,children:ia.map(e=>{let t=ti===e.id;return a.jsxs(`article`,{className:`of-home-note-row`,children:[a.jsxs(`div`,{className:`of-home-note-body`,children:[a.jsx(`p`,{className:`of-home-note-text`,children:e.formattedText}),e.createdAt>0?a.jsx(`span`,{className:`of-home-note-time`,children:le(e.createdAt)}):null]}),a.jsxs(`button`,{type:`button`,className:`of-home-btn-ghost`,onClick:()=>void ra(e),"aria-label":`Copy transcript ${e.id}`,children:[t?a.jsx(ot,{}):a.jsx(at,{}),a.jsx(`span`,{children:t?`Copied`:`Copy`})]})]},e.id)})})]})]})]})]})};export{b as HomeView,b as default};