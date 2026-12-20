import{c as e,l as t,n,t as r}from"./index-Cxp6AfJ_.js";var i=t(e(),1),a=n(),o=45,s=`Fn`,c=5,l=60,u=24,d=864e5,ee=[{id:`slack`,label:`Slack update`,sample:`Hey team, um, let us push the release review to Thursday at 10 AM.`},{id:`email`,label:`Email reply`,sample:`Thanks for sending the proposal over. I will review the timeline this afternoon.`},{id:`cleanup`,label:`Filler cleanup`,sample:`So basically I wanted to, like, quickly test how cleanly Open Flow formats speech.`},{id:`notes`,label:`Product note`,sample:`Action items: finalize onboarding copy, verify microphone levels, and ship build.`}],f={"whisper-local":`Local Whisper`,"local-whisper":`Local Whisper`,openai:`OpenAI Whisper`,groq:`Groq Whisper`,deepgram:`Deepgram`,custom:`Custom STT`},te={averageWpm:0,wordsDictated:0,timeSavedSeconds:0,dictationCount:0,dailyStreakDays:0,todayWords:0,baselineTypingWpm:o},ne={microphone:`unknown`,accessibility:`unknown`};function re(){if(typeof window<`u`)return window}function p(){let e=re();if(e)return e.openflow??e.openFlow??e.electronAPI}function m(e){return typeof e==`object`&&!!e}function h(e){return typeof e==`number`&&Number.isFinite(e)&&e>=0?e:void 0}function g(e){return typeof e==`string`&&e.trim().length>0?e.trim():null}function ie(e){let t=g(e.formattedText)??g(e.text)??g(e.rawText)??``;return{formattedText:t,rawText:g(e.rawText)??g(e.text)??t}}function _(e){if(typeof e==`boolean`)return e?`granted`:`denied`;if(typeof e==`string`){let t=e.trim().toLowerCase();if(t===`granted`||t===`authorized`||t===`allowed`||t===`trusted`)return`granted`;if(t===`denied`||t===`refused`)return`denied`;if(t===`not-determined`||t===`not_determined`||t===`prompt`||t===`undetermined`)return`not-determined`;if(t===`restricted`)return`restricted`}return`unknown`}function v(e){if(!m(e))return{};let t={};return`microphone`in e&&(t.microphone=_(e.microphone)),`accessibility`in e&&(t.accessibility=_(e.accessibility)),`inputMonitoring`in e&&e.inputMonitoring!==void 0&&(t.inputMonitoring=_(e.inputMonitoring)),t}function y(e){if(!m(e))return{};let t={},n=h(e.averageWpm);n!==void 0&&(t.averageWpm=n);let r=h(e.wordsDictated)??h(e.totalWords);r!==void 0&&(t.wordsDictated=r);let i=h(e.timeSavedSeconds),a=h(e.estimatedTimeSavedMs),o=h(e.timeSavedMinutes);i===void 0?a===void 0?o!==void 0&&(t.timeSavedSeconds=Math.round(o*60)):t.timeSavedSeconds=Math.round(a/1e3):t.timeSavedSeconds=i;let s=h(e.dictationCount)??h(e.totalTranscripts)??h(e.totalDictations);s!==void 0&&(t.dictationCount=s);let c=h(e.todayWords)??h(e.wordsToday);c!==void 0&&(t.todayWords=c);let l=h(e.dailyStreakDays);l!==void 0&&(t.dailyStreakDays=l);let u=h(e.baselineTypingWpm);return u!==void 0&&u>0&&(t.baselineTypingWpm=u),t}function ae(e){if(!m(e))return null;let{formattedText:t,rawText:n}=ie(e),r=g(e.error);if(!t&&!r)return null;let i=h(e.createdAt)??Date.now(),a=g(e.id)??`recent-${i}-${Math.abs(t.length*31)}`,o=h(e.durationMs)??0,s=h(e.wordCount)??ue(t),c=h(e.wpm)??0;c===0&&s>0&&o>=1e3&&(c=Math.round(s/o*6e4));let l=n.trim(),u=t.trim();return{id:a,formattedText:u||r||``,rawText:l,hasCleanupChanges:!!l&&!!u&&l!==u,createdAt:i,durationMs:o,wordCount:s,wpm:c,appName:g(e.appName),style:g(e.style),injected:typeof e.injected!=`boolean`||e.injected,error:r}}function b(e){let t=Array.isArray(e)?e:m(e)&&Array.isArray(e.items)?e.items:[],n=new Set,r=[];for(let e of t){let t=ae(e);t&&!n.has(t.id)&&(n.add(t.id),r.push(t))}return r.sort((e,t)=>t.createdAt-e.createdAt)}function oe(e){let t=e.trim();if(!t)return``;let n=t.toLowerCase().replace(/\s+/g,``);return n===`control+alt`||n===`ctrl+alt`||n===`control+option`||n===`ctrl+option`?`Ctrl + Option`:n===`rightalt`||n===`rightoption`?`Right Option`:n===`fn`||n===`globe`?`Fn`:n===`alt+space`||n===`option+space`?`Option + Space`:n===`mouse4`||n===`mouseback`?`Mouse 4 (Back)`:n===`mouse5`||n===`mouseforward`?`Mouse 5 (Forward)`:n===`mousemiddle`||n===`mouse3`?`Middle Click`:n===`mouse6`?`Mouse 6 (Thumb)`:t.replace(/\bCommandOrControl\b/g,`⌘/Ctrl`).replace(/\bControl\b/g,`Ctrl`).replace(/\bAlt\b/g,`Option`).replace(/\+/g,` + `)}function se(e){if(!m(e))return null;if(m(e.hotkeys)){let t=e.hotkeys.pushToTalk??e.hotkeys.toggleDictation;if(typeof t==`string`&&t.trim().length>0)return t.trim()}return typeof e.pushToTalkHotkey==`string`&&e.pushToTalkHotkey.trim().length>0?e.pushToTalkHotkey.trim():null}function ce(e){if(!m(e))return null;let t=m(e.hotkeys)?e.hotkeys:void 0,n=m(e.general)?e.general:void 0,r=se(e),i=g(t?.mouseButton)??g(e.mouseButton),a=g(t?.mouseSendButton)??g(e.mouseSendButton),o=n?.overlayPosition??e.overlayPosition;return{shortcut:r,mouseButton:i,mouseSendButton:a,overlayPosition:o===`top`||o===`bottom`||o===`cursor`?o:`bottom`,notchStyle:(n?.notchStyle??e.notchStyle)===`notch`?`notch`:`pill`}}function le(e){if(!m(e))return null;let t=null,n=null;return t=m(e.transcription)?g(e.transcription.sttProvider):g(e.transcriptionProvider),n=m(e.formatting)?g(e.formatting.defaultStyle):g(e.tone),!t&&!n?null:{providerLabel:t?f[t]??t:`Voice Engine`,styleLabel:n?`${n.charAt(0).toUpperCase()}${n.slice(1)}`:null}}function ue(e){let t=e.trim();return t?t.split(/\s+/).length:0}function de(e,t,n=o){if(e<=0||t<=0||n<=0)return 0;let r=e/n*60,i=e/t*60;return Math.max(0,Math.round(r-i))}function x(e){return new Intl.NumberFormat(void 0,{maximumFractionDigits:0}).format(Math.max(0,Math.round(e)))}function et(e){let t=Math.max(0,Math.round(e));if(t===0)return`0m`;if(t<60)return`< 1m`;let n=Math.round(t/60),r=Math.floor(n/60),i=n%60;return r===0?`${i}m`:i===0?`${r}h`:`${r}h ${i}m`}function tt(e){return`${Math.floor(e/60)}:${Math.floor(e%60).toString().padStart(2,`0`)}`}function nt(e,t=Date.now()){if(!Number.isFinite(e)||e<=0)return``;let n=Math.max(0,t-e),r=Math.floor(n/6e4);if(r<1)return`Just now`;if(r<60)return`${r}m ago`;let i=Math.floor(r/60);if(i<24&&S(e)===S(t))return`${i}h ago`;let a=S(t-d);return S(e)===a?`Yesterday`:new Intl.DateTimeFormat(void 0,{month:`short`,day:`numeric`}).format(new Date(e))}function rt(e){if(!Number.isFinite(e)||e<=0)return null;let t=Math.max(1,Math.round(e/1e3));return t<60?`${t}s`:tt(t)}function S(e){let t=new Date(e);return`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,`0`)}-${String(t.getDate()).padStart(2,`0`)}`}function it(e,t=Date.now()){let n=new Map,r=new Map;for(let t of e){if(!Number.isFinite(t.createdAt)||t.createdAt<=0)continue;let e=S(t.createdAt),i=n.get(e)??{words:0,count:0};n.set(e,{words:i.words+Math.max(0,t.wordCount),count:i.count+1}),t.appName&&r.set(t.appName,(r.get(t.appName)??0)+1)}let i=function(e){let t=new Date(e);return new Date(t.getFullYear(),t.getMonth(),t.getDate())}(t),a=S(i.getTime()),o=n.get(a)?.words??0,s=0,c=new Date(i.getTime());for(n.has(a)||c.setDate(c.getDate()-1);n.has(S(c.getTime()));)s+=1,c.setDate(c.getDate()-1);let l=new Intl.DateTimeFormat(void 0,{weekday:`short`}),u=[],d=0;for(let e=6;e>=0;--e){let t=new Date(i.getTime());t.setDate(i.getDate()-e);let r=S(t.getTime()),a=n.get(r),o=a?.words??0;d+=o,u.push({dayKey:r,label:l.format(t).slice(0,3),words:o,count:a?.count??0,isToday:e===0})}let ee=null,f=0;for(let[e,t]of r.entries())t>f&&(ee=e,f=t);return{todayWords:o,dailyStreakDays:s,weeklyPoints:u,weeklyWords:d,topAppName:ee}}async function at(e){if(!e)return!1;if(typeof navigator<`u`&&navigator.clipboard?.writeText)try{return await navigator.clipboard.writeText(e),!0}catch{}if(typeof document<`u`){let t=document.createElement(`textarea`);t.value=e,t.setAttribute(`readonly`,``),t.style.position=`fixed`,t.style.opacity=`0`,t.style.pointerEvents=`none`,document.body.appendChild(t),t.select();try{return document.execCommand(`copy`)}catch{return!1}finally{document.body.removeChild(t)}}return!1}function ot(e,t,n,r){let i=[];for(let a=0;a<u;a+=1){if(!r){let e=11.5,t=Math.abs(a-e)/e;i.push(.14+(1-t)*.08);continue}let o=t&&t.length>0?t[Math.floor(a/u*t.length)]??e:e,s=Math.max(.08,Math.min(1,Number.isFinite(o)?o:.15)),c=.55+.45*Math.sin(n*.45+a*.58)*Math.cos(n*.23-a*.27),l=11.5,d=1-Math.abs(a-l)/(l*1.45),ee=Math.max(.16,Math.min(1,s*(.45+.55*c)*d+.16));i.push(ee)}return i}async function st(e){return e.transcripts?.stats?y(await e.transcripts.stats()):e.stats?.get?y(await e.stats.get()):e.getStats?y(await e.getStats()):e.invoke?y(await e.invoke(`transcripts:stats`)):null}async function ct(e){return e.app?.checkPermissions?v(await e.app.checkPermissions()):e.permissions?.check?v(await e.permissions.check()):e.permissions?.get?v(await e.permissions.get()):e.getPermissions?v(await e.getPermissions()):e.invoke?v(await e.invoke(`app:check-permissions`)):null}async function lt(e){return e.transcripts?.list?b(await e.transcripts.list({limit:l})):e.history?.list?b(await e.history.list({limit:l})):e.invoke?b(await e.invoke(`transcripts:list`,{limit:l})):null}var ut=[{kind:`microphone`,title:`Microphone`,description:`Captures your voice locally for live speech-to-text transcription.`,required:!0},{kind:`accessibility`,title:`Accessibility`,description:`Inserts dictated text directly into whichever app you are focused on.`,required:!0},{kind:`inputMonitoring`,title:`Input Monitoring`,description:`Listens for your push-to-talk hotkey globally across all apps.`,required:!1}];function dt(e){switch(e){case`granted`:return{label:`Granted`,tone:`success`};case`denied`:return{label:`Denied`,tone:`danger`};case`restricted`:return{label:`Restricted`,tone:`danger`};case`not-determined`:return{label:`Not granted`,tone:`warning`};default:return{label:`Check needed`,tone:`neutral`}}}var en=({size:e=16})=>a.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[a.jsx(`rect`,{x:`9`,y:`2`,width:`6`,height:`12`,rx:`3`}),a.jsx(`path`,{d:`M5 10a7 7 0 0 0 14 0`}),a.jsx(`line`,{x1:`12`,y1:`17`,x2:`12`,y2:`22`}),a.jsx(`line`,{x1:`8`,y1:`22`,x2:`16`,y2:`22`})]}),tn=({size:e=16})=>a.jsx(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`currentColor`,"aria-hidden":`true`,children:a.jsx(`rect`,{x:`6`,y:`6`,width:`12`,height:`12`,rx:`2.5`})}),nn=({size:e=16})=>a.jsx(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:a.jsx(`polygon`,{points:`13 2 3 14 12 14 11 22 21 10 12 10 13 2`})}),rn=({size:e=16})=>a.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[a.jsx(`circle`,{cx:`12`,cy:`12`,r:`9`}),a.jsx(`polyline`,{points:`12 7 12 12 15.5 14`})]}),an=({size:e=16})=>a.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[a.jsx(`path`,{d:`M4 6h16`}),a.jsx(`path`,{d:`M4 12h12`}),a.jsx(`path`,{d:`M4 18h8`})]}),on=({size:e=16})=>a.jsx(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:a.jsx(`path`,{d:`M12 2c1 3 4 5.2 4 9a4 4 0 1 1-8 0c0-1.9.8-3.6 2-5-.2 1.6.7 2.8 2 3-1-2.5-.5-4.8 0-7z`})}),sn=({size:e=16})=>a.jsx(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:a.jsx(`polyline`,{points:`22 12 18 12 15 21 9 3 6 12 2 12`})}),cn=({size:e=16})=>a.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[a.jsx(`path`,{d:`M12 2l7 3.5v6c0 4.8-3 8.8-7 10.5-4-1.7-7-5.7-7-10.5v-6L12 2z`}),a.jsx(`polyline`,{points:`9 12 11.2 14.2 15.5 9.8`})]}),ln=({size:e=14})=>a.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[a.jsx(`polyline`,{points:`23 4 23 10 17 10`}),a.jsx(`path`,{d:`M20.49 15a9 9 0 1 1-2.12-9.36L23 10`})]}),un=({size:e=14})=>a.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[a.jsx(`rect`,{x:`9`,y:`9`,width:`13`,height:`13`,rx:`2`}),a.jsx(`path`,{d:`M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1`})]}),dn=({size:e=14})=>a.jsx(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2.2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:a.jsx(`polyline`,{points:`20 6 9 17 4 12`})}),er=({size:e=13})=>a.jsx(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:a.jsx(`path`,{d:`M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z`})}),tr=({size:e=14})=>a.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[a.jsx(`line`,{x1:`5`,y1:`12`,x2:`19`,y2:`12`}),a.jsx(`polyline`,{points:`12 5 19 12 12 19`})]}),nr=({label:e,value:t,detail:n,badge:r,badgeTone:i=`brand`,icon:o,footerExtra:s})=>a.jsxs(`article`,{className:`of-home-stat-card`,children:[a.jsxs(`div`,{className:`of-home-stat-top`,children:[a.jsx(`span`,{className:`of-home-stat-label`,children:e}),a.jsx(`span`,{className:`of-home-stat-icon`,children:o})]}),a.jsxs(`div`,{className:`of-home-stat-value-row`,children:[a.jsx(`span`,{className:`of-home-stat-value`,children:t}),r?a.jsx(`span`,{className:`of-home-stat-badge of-home-stat-badge--${i}`,children:r}):null]}),a.jsx(`p`,{className:`of-home-stat-detail`,children:n}),s]}),rr=`
.of-home-root {
  --of-bg: var(--hub-bg-canvas, #f7f7fa);
  --of-surface: var(--hub-bg-surface, #ffffff);
  --of-surface-muted: var(--hub-bg-surface-subtle, #f2f2f6);
  --of-surface-hover: var(--hub-bg-surface-hover, rgba(20, 20, 24, 0.04));
  --of-border: var(--hub-border-subtle, rgba(20, 20, 24, 0.085));
  --of-border-strong: var(--hub-border-strong, rgba(20, 20, 24, 0.16));
  --of-text: var(--hub-text-primary, #141418);
  --of-text-muted: var(--hub-text-secondary, #5c5c66);
  --of-text-tertiary: var(--hub-text-tertiary, #8a8a94);
  --of-accent: var(--hub-text-primary, #141418);
  --of-accent-fg: var(--hub-bg-surface, #ffffff);
  --of-brand: var(--hub-accent, #007aff);
  --of-brand-soft: var(--hub-accent-soft, rgba(0, 122, 255, 0.12));
  --of-success: var(--hub-status-ready, #15803d);
  --of-success-bg: rgba(40, 205, 65, 0.13);
  --of-warning: #b45309;
  --of-warning-bg: rgba(255, 159, 10, 0.14);
  --of-danger: var(--hub-danger, #dc2626);
  --of-danger-bg: var(--hub-danger-soft, rgba(255, 59, 48, 0.12));
  --of-neutral-bg: rgba(128, 128, 140, 0.12);
  --of-shadow: var(--hub-shadow-sm, 0 1px 3px rgba(0, 0, 0, 0.05), 0 1px 2px rgba(0, 0, 0, 0.03));
  color: var(--of-text);
  background: var(--of-bg);
  font-family: var(--hub-font-sans, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif);
  width: 100%;
  padding: 24px 28px 36px;
  box-sizing: border-box;
}

.hub-shell .of-home-root {
  background: transparent;
  padding: 0;
}

@media (prefers-color-scheme: dark) {
  .of-home-root {
    --of-bg: var(--hub-bg-canvas, #131316);
    --of-surface: var(--hub-bg-surface, #1b1b1f);
    --of-surface-muted: var(--hub-bg-surface-subtle, #222227);
    --of-surface-hover: var(--hub-bg-surface-hover, rgba(255, 255, 255, 0.06));
    --of-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.085));
    --of-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
    --of-text: var(--hub-text-primary, #f5f5f7);
    --of-text-muted: var(--hub-text-secondary, #a1a1aa);
    --of-text-tertiary: var(--hub-text-tertiary, #71717a);
    --of-accent: var(--hub-text-primary, #f5f5f7);
    --of-accent-fg: var(--hub-bg-canvas, #131316);
    --of-brand: var(--hub-accent, #0a84ff);
    --of-brand-soft: var(--hub-accent-soft, rgba(10, 132, 255, 0.18));
    --of-success: var(--hub-status-ready, #30d158);
    --of-success-bg: rgba(48, 209, 88, 0.15);
    --of-warning: #fbbf24;
    --of-warning-bg: rgba(251, 191, 36, 0.16);
    --of-danger: var(--hub-danger, #ff453a);
    --of-danger-bg: var(--hub-danger-soft, rgba(255, 69, 58, 0.16));
    --of-neutral-bg: rgba(255, 255, 255, 0.1);
    --of-shadow: var(--hub-shadow-sm, 0 1px 3px rgba(0, 0, 0, 0.32));
  }
}

[data-theme="light"] .of-home-root {
  --of-bg: var(--hub-bg-canvas, #f7f7fa);
  --of-surface: var(--hub-bg-surface, #ffffff);
  --of-surface-muted: var(--hub-bg-surface-subtle, #f2f2f6);
  --of-surface-hover: var(--hub-bg-surface-hover, rgba(20, 20, 24, 0.04));
  --of-border: var(--hub-border-subtle, rgba(20, 20, 24, 0.085));
  --of-border-strong: var(--hub-border-strong, rgba(20, 20, 24, 0.16));
  --of-text: var(--hub-text-primary, #141418);
  --of-text-muted: var(--hub-text-secondary, #5c5c66);
  --of-text-tertiary: var(--hub-text-tertiary, #8a8a94);
  --of-accent: var(--hub-text-primary, #141418);
  --of-accent-fg: var(--hub-bg-surface, #ffffff);
  --of-brand: var(--hub-accent, #007aff);
  --of-brand-soft: var(--hub-accent-soft, rgba(0, 122, 255, 0.12));
  --of-success: var(--hub-status-ready, #15803d);
  --of-success-bg: rgba(40, 205, 65, 0.13);
  --of-warning: #b45309;
  --of-warning-bg: rgba(255, 159, 10, 0.14);
  --of-danger: var(--hub-danger, #dc2626);
  --of-danger-bg: var(--hub-danger-soft, rgba(255, 59, 48, 0.12));
  --of-neutral-bg: rgba(128, 128, 140, 0.12);
  --of-shadow: var(--hub-shadow-sm, 0 1px 3px rgba(0, 0, 0, 0.05), 0 1px 2px rgba(0, 0, 0, 0.03));
}

[data-theme="dark"] .of-home-root {
  --of-bg: var(--hub-bg-canvas, #131316);
  --of-surface: var(--hub-bg-surface, #1b1b1f);
  --of-surface-muted: var(--hub-bg-surface-subtle, #222227);
  --of-surface-hover: var(--hub-bg-surface-hover, rgba(255, 255, 255, 0.06));
  --of-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.085));
  --of-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
  --of-text: var(--hub-text-primary, #f5f5f7);
  --of-text-muted: var(--hub-text-secondary, #a1a1aa);
  --of-text-tertiary: var(--hub-text-tertiary, #71717a);
  --of-accent: var(--hub-text-primary, #f5f5f7);
  --of-accent-fg: var(--hub-bg-canvas, #131316);
  --of-brand: var(--hub-accent, #0a84ff);
  --of-brand-soft: var(--hub-accent-soft, rgba(10, 132, 255, 0.18));
  --of-success: var(--hub-status-ready, #30d158);
  --of-success-bg: rgba(48, 209, 88, 0.15);
  --of-warning: #fbbf24;
  --of-warning-bg: rgba(251, 191, 36, 0.16);
  --of-danger: var(--hub-danger, #ff453a);
  --of-danger-bg: var(--hub-danger-soft, rgba(255, 69, 58, 0.16));
  --of-neutral-bg: rgba(255, 255, 255, 0.1);
  --of-shadow: var(--hub-shadow-sm, 0 1px 3px rgba(0, 0, 0, 0.32));
}

.of-home-container {
  max-width: 960px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.of-home-hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  padding: 20px 22px;
  border-radius: 18px;
  background: linear-gradient(135deg, var(--of-surface) 0%, var(--of-surface-muted) 100%);
  border: 1px solid var(--of-border);
  box-shadow: var(--of-shadow);
}

.of-home-title {
  margin: 0;
  font-size: 22px;
  font-weight: 680;
  letter-spacing: -0.028em;
  line-height: 1.2;
}

.of-home-subtitle {
  margin: 6px 0 0;
  font-size: 13.5px;
  color: var(--of-text-muted);
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.of-home-kbd {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 600;
  font-family: var(--hub-font-mono, ui-monospace, SFMono-Regular, monospace);
  background: var(--of-surface);
  border: 1px solid var(--of-border-strong);
  color: var(--of-text);
  box-shadow: 0 1px 0 var(--of-border);
}

.of-home-kbd--mouse {
  background: var(--of-brand-soft);
  border-color: transparent;
  color: var(--of-brand);
}

.of-home-kbd--send {
  background: var(--of-surface-muted);
  border-color: var(--of-border);
  color: var(--of-text-muted);
}

.of-home-notch-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 11px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 560;
  border: 1px solid var(--of-border);
  background: var(--of-surface);
  color: var(--of-text-muted);
}

.of-home-notch-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--of-brand);
  flex-shrink: 0;
}

.of-home-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-home-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 12px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 560;
  border: 1px solid var(--of-border);
  background: var(--of-surface);
}

.of-home-status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.of-home-status-dot--ok {
  background: var(--of-success);
  box-shadow: 0 0 0 3px var(--of-success-bg);
}

.of-home-status-dot--warn {
  background: var(--of-warning);
  box-shadow: 0 0 0 3px var(--of-warning-bg);
}

.of-home-status-dot--live {
  background: var(--of-brand);
  box-shadow: 0 0 0 3px var(--of-brand-soft);
  animation: of-home-pulse 1.2s ease-in-out infinite;
}

.of-home-stats-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.of-home-milestone-card {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px 20px;
  border-radius: 18px;
  background: linear-gradient(135deg, var(--of-surface) 0%, var(--of-surface-muted) 100%);
  border: 1px solid var(--of-border);
  box-shadow: var(--of-shadow);
}

.of-home-milestone-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.of-home-milestone-lead {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
  flex: 1 1 320px;
}

.of-home-milestone-emoji {
  width: 48px;
  height: 48px;
  border-radius: 14px;
  background: var(--of-brand-soft);
  border: 1px solid var(--of-border);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  line-height: 1;
  flex-shrink: 0;
}

.of-home-milestone-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.of-home-milestone-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.of-home-milestone-rank {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 650;
  letter-spacing: 0.01em;
  background: var(--of-brand-soft);
  color: var(--of-brand);
}

.of-home-milestone-tagline {
  font-size: 11.5px;
  color: var(--of-text-tertiary);
}

.of-home-milestone-headline {
  margin: 0;
  font-size: 17px;
  font-weight: 680;
  letter-spacing: -0.02em;
  line-height: 1.25;
  color: var(--of-text);
}

.of-home-milestone-speed {
  margin: 0;
  font-size: 13px;
  font-weight: 560;
  color: var(--of-text-muted);
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.of-home-milestone-fact {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 12px;
  border-radius: 12px;
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  font-size: 12.5px;
  font-weight: 550;
  color: var(--of-text);
  line-height: 1.35;
  align-self: center;
}

.of-home-milestone-progress {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.of-home-milestone-progress-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 12px;
  color: var(--of-text-muted);
  font-variant-numeric: tabular-nums;
}

.of-home-milestone-progress-next {
  font-weight: 560;
  color: var(--of-text-muted);
}

.of-home-milestone-progress-pct {
  font-weight: 650;
  color: var(--of-text);
}

.of-home-milestone-track {
  height: 7px;
  width: 100%;
  border-radius: 999px;
  background: var(--of-surface-muted);
  border: 1px solid var(--of-border);
  overflow: hidden;
}

.of-home-milestone-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--of-brand), var(--of-success));
  transition: width 280ms ease;
}

.of-home-stats-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 900px) {
  .of-home-stats-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .of-home-root {
    padding: 16px;
  }
  .of-home-stats-grid {
    grid-template-columns: 1fr;
  }
}

.of-home-stat-card {
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  border-radius: 15px;
  padding: 16px 18px;
  box-shadow: var(--of-shadow);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.of-home-stat-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.of-home-stat-label {
  font-size: 12px;
  font-weight: 580;
  color: var(--of-text-muted);
}

.of-home-stat-icon {
  width: 26px;
  height: 26px;
  border-radius: 8px;
  background: var(--of-surface-muted);
  color: var(--of-text-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.of-home-stat-value-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}

.of-home-stat-value {
  font-size: 25px;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
  user-select: text;
}

.of-home-stat-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--of-brand-soft);
  color: var(--of-brand);
  white-space: nowrap;
}

.of-home-stat-badge--success {
  background: var(--of-success-bg);
  color: var(--of-success);
}

.of-home-stat-badge--warm {
  background: var(--of-warning-bg);
  color: var(--of-warning);
}

.of-home-stat-detail {
  margin: 0;
  font-size: 12px;
  color: var(--of-text-muted);
  line-height: 1.38;
}

.of-home-speed-meter {
  margin-top: 2px;
  height: 4px;
  width: 100%;
  border-radius: 999px;
  background: var(--of-surface-muted);
  overflow: hidden;
}

.of-home-speed-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--of-brand), var(--of-success));
  transition: width 260ms ease;
}

.of-home-cadence-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  padding: 12px 18px;
  border-radius: 14px;
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  box-shadow: var(--of-shadow);
}

.of-home-cadence-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.of-home-cadence-title {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--of-text);
}

.of-home-cadence-sub {
  font-size: 12px;
  color: var(--of-text-muted);
  font-variant-numeric: tabular-nums;
}

.of-home-sparkline {
  display: flex;
  align-items: flex-end;
  gap: 10px;
}

.of-home-spark-day {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  min-width: 28px;
}

.of-home-spark-track {
  width: 10px;
  height: 30px;
  border-radius: 999px;
  background: var(--of-surface-muted);
  display: flex;
  align-items: flex-end;
  overflow: hidden;
}

.of-home-spark-fill {
  width: 100%;
  border-radius: 999px;
  background: var(--of-brand);
  opacity: 0.6;
  transition: height 220ms ease;
}

.of-home-spark-day.is-today .of-home-spark-fill {
  opacity: 1;
  background: linear-gradient(180deg, var(--of-brand), var(--of-success));
}

.of-home-spark-day.is-empty .of-home-spark-fill {
  background: var(--of-border-strong);
  opacity: 0.45;
}

.of-home-spark-label {
  font-size: 10.5px;
  font-weight: 550;
  color: var(--of-text-tertiary);
}

.of-home-spark-day.is-today .of-home-spark-label {
  color: var(--of-text);
  font-weight: 650;
}

.of-home-card {
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  border-radius: 16px;
  padding: 20px 22px;
  box-shadow: var(--of-shadow);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.of-home-card-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.of-home-card-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-home-card-title {
  margin: 0;
  font-size: 15.5px;
  font-weight: 650;
  letter-spacing: -0.015em;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.of-home-engine-chip {
  font-size: 11px;
  font-weight: 580;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--of-surface-muted);
  border: 1px solid var(--of-border);
  color: var(--of-text-muted);
}

.of-home-card-desc {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--of-text-muted);
  line-height: 1.45;
}

.of-home-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 7px 13px;
  border-radius: 9px;
  font-size: 13px;
  font-weight: 560;
  font-family: inherit;
  border: 1px solid var(--of-border-strong);
  background: var(--of-surface);
  color: var(--of-text);
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, opacity 140ms ease;
}

.of-home-btn:hover:not(:disabled) {
  background: var(--of-surface-muted);
}

.of-home-btn:focus-visible,
.of-home-textarea:focus-visible,
.of-home-chip-btn:focus-visible {
  outline: 2px solid var(--of-brand);
  outline-offset: 2px;
}

.of-home-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.of-home-btn--primary {
  background: var(--of-accent);
  color: var(--of-accent-fg);
  border-color: transparent;
}

.of-home-btn--primary:hover:not(:disabled) {
  opacity: 0.9;
  background: var(--of-accent);
}

.of-home-btn--recording {
  background: var(--of-danger);
  color: #ffffff;
  border-color: transparent;
}

.of-home-btn--recording:hover:not(:disabled) {
  opacity: 0.92;
  background: var(--of-danger);
}

.of-home-btn--sm {
  padding: 5px 10px;
  font-size: 12px;
  border-radius: 8px;
}

.of-home-voice-stage {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 13px;
  background: var(--of-surface-muted);
  border: 1px solid var(--of-border);
  transition: border-color 160ms ease, box-shadow 160ms ease;
}

.of-home-voice-stage.is-listening {
  border-color: var(--of-brand);
  box-shadow: 0 0 0 3px var(--of-brand-soft);
}

.of-home-wave-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.of-home-waveform {
  display: flex;
  align-items: center;
  gap: 3px;
  height: 26px;
  flex: 1;
  min-width: 140px;
}

.of-home-wave-bar {
  flex: 1;
  max-width: 6px;
  min-width: 3px;
  border-radius: 999px;
  background: var(--of-border-strong);
  transition: height 90ms ease, background-color 150ms ease;
}

.of-home-voice-stage.is-listening .of-home-wave-bar {
  background: var(--of-brand);
}

.of-home-prompts-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.of-home-prompts-label {
  font-size: 11.5px;
  font-weight: 550;
  color: var(--of-text-tertiary);
  margin-right: 2px;
}

.of-home-chip-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--of-border);
  background: var(--of-surface);
  color: var(--of-text-muted);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 550;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
}

.of-home-chip-btn:hover {
  background: var(--of-surface-hover);
  color: var(--of-text);
}

.of-home-chip-btn.is-selected {
  background: var(--of-brand-soft);
  border-color: transparent;
  color: var(--of-brand);
}

.of-home-prompt-preview {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 9px 12px;
  border-radius: 10px;
  background: var(--of-surface);
  border: 1px dashed var(--of-border-strong);
  font-size: 12.5px;
  color: var(--of-text-muted);
}

.of-home-prompt-quote {
  color: var(--of-text);
  font-style: italic;
}

.of-home-textarea {
  width: 100%;
  min-height: 112px;
  resize: vertical;
  box-sizing: border-box;
  border-radius: 11px;
  border: 1px solid var(--of-border-strong);
  background: var(--of-surface);
  color: var(--of-text);
  font-family: inherit;
  font-size: 14.5px;
  line-height: 1.55;
  padding: 12px 14px;
  user-select: text;
  transition: border-color 140ms ease, background-color 140ms ease;
}

.of-home-textarea--active {
  border-color: var(--of-brand);
}

.of-home-textarea::placeholder {
  color: var(--of-text-muted);
}

.of-home-test-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.of-home-test-metrics {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12.5px;
  color: var(--of-text-muted);
  font-variant-numeric: tabular-nums;
  flex-wrap: wrap;
}

.of-home-listening-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--of-danger-bg);
  color: var(--of-danger);
  font-weight: 600;
  font-size: 12px;
}

.of-home-idle-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  color: var(--of-text-muted);
  font-weight: 550;
  font-size: 12px;
}

.of-home-pulse-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
  animation: of-home-pulse 1.2s ease-in-out infinite;
}

@keyframes of-home-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.4; transform: scale(0.8); }
}

.of-home-test-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-home-feedback {
  font-size: 12.5px;
  color: var(--of-text-muted);
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  border-radius: 9px;
  padding: 8px 12px;
  line-height: 1.4;
}

.of-home-activity-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.of-home-activity-item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--of-surface-muted);
  border: 1px solid var(--of-border);
  transition: border-color 140ms ease, background-color 140ms ease;
}

.of-home-activity-item:hover {
  border-color: var(--of-border-strong);
}

.of-home-activity-main {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
  flex: 1;
}

.of-home-activity-text {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.48;
  color: var(--of-text);
  user-select: text;
  word-break: break-word;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.of-home-activity-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 11.5px;
  color: var(--of-text-muted);
  font-variant-numeric: tabular-nums;
}

.of-home-activity-app {
  display: inline-flex;
  align-items: center;
  padding: 1.5px 7px;
  border-radius: 6px;
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  color: var(--of-text);
  font-weight: 560;
}

.of-home-activity-cleaned {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1.5px 7px;
  border-radius: 999px;
  background: var(--of-brand-soft);
  color: var(--of-brand);
  font-weight: 600;
}

.of-home-activity-error {
  display: inline-flex;
  align-items: center;
  padding: 1.5px 7px;
  border-radius: 999px;
  background: var(--of-danger-bg);
  color: var(--of-danger);
  font-weight: 600;
}

.of-home-empty {
  padding: 22px 16px;
  border-radius: 12px;
  background: var(--of-surface-muted);
  border: 1px dashed var(--of-border-strong);
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.of-home-empty-title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--of-text);
}

.of-home-empty-desc {
  margin: 0;
  font-size: 12.5px;
  color: var(--of-text-muted);
}

.of-home-perm-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.of-home-perm-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--of-surface-muted);
  border: 1px solid var(--of-border);
  flex-wrap: wrap;
}

.of-home-perm-info {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 200px;
  flex: 1;
}

.of-home-perm-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-home-perm-title {
  font-size: 13.5px;
  font-weight: 600;
}

.of-home-perm-optional {
  font-size: 11px;
  color: var(--of-text-muted);
  font-weight: 500;
}

.of-home-perm-desc {
  margin: 0;
  font-size: 12.5px;
  color: var(--of-text-muted);
  line-height: 1.4;
}

.of-home-perm-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.of-home-badge {
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
}

.of-home-badge--success {
  color: var(--of-success);
  background: var(--of-success-bg);
}

.of-home-badge--warning {
  color: var(--of-warning);
  background: var(--of-warning-bg);
}

.of-home-badge--danger {
  color: var(--of-danger);
  background: var(--of-danger-bg);
}

.of-home-badge--neutral {
  color: var(--of-text-muted);
  background: var(--of-neutral-bg);
}
`,C=({userName:e,shortcutLabel:t,stats:n,permissions:u,recentTranscripts:d,maxRecentItems:f=c,isDictating:h,liveTranscript:g,onRefreshStats:se,onRefreshPermissions:S,onRefreshActivity:C,onRequestPermission:ir,onOpenPermissionSettings:ar,onStartTestDictation:or,onStopTestDictation:sr,onCopyTranscript:cr,onOpenHistory:lr,onOpenSettings:ur,className:dr})=>{let[ei,w]=i.useState({}),[ti,T]=i.useState({}),[ni,ri]=i.useState([]),[ii,ai]=i.useState(null),[oi,si]=i.useState(null),[ci,li]=i.useState(null),[ui,di]=i.useState(`bottom`),[E,ea]=i.useState(null),[ta,na]=i.useState(!1),[ra,ia]=i.useState(!1),[aa,oa]=i.useState(null),[sa,ca]=i.useState(!1),[D,O]=i.useState(``),[k,A]=i.useState(``),[j,M]=i.useState(!1),[la,ua]=i.useState(!1),[da,eo]=i.useState(!1),[N,to]=i.useState(0),[no,P]=i.useState(null),[ro,io]=i.useState(!1),[ao,oo]=i.useState(null),[so,co]=i.useState(null),[lo,F]=i.useState(0),[uo,es]=i.useState(void 0),[ts,ns]=i.useState(0),I=i.useRef(null),L=i.useRef(null),R=i.useRef(null),z=i.useRef(null),B=i.useRef(null),rs=i.useRef(null),V=i.useRef(!1),is=i.useRef(!1),H=i.useRef(!1),U=i.useRef(!0),as=i.useRef(null),os=i.useRef(!1);i.useEffect(()=>{is.current=j},[j]);let W=t??ii??s,ss=i.useMemo(()=>t||oe(W),[W,t]),cs=i.useMemo(()=>oi?oe(oi):null,[oi]),ls=i.useMemo(()=>ci?oe(ci):null,[ci]),us=i.useMemo(()=>{var e=ui;return e===`bottom`?`Bottom Bar`:e===`cursor`?`Follow Cursor`:`Top Notch`},[ui]),G=i.useMemo(()=>d?b(d):ni,[ni,d]),K=i.useMemo(()=>it(G),[G]),q=i.useMemo(()=>{let e={...te,...ei,...n,todayWords:n?.todayWords??ei.todayWords??K.todayWords,dailyStreakDays:n?.dailyStreakDays??ei.dailyStreakDays??K.dailyStreakDays},t=e.baselineTypingWpm&&e.baselineTypingWpm>0?e.baselineTypingWpm:o,r=e.timeSavedSeconds>0?e.timeSavedSeconds:de(e.wordsDictated,e.averageWpm,t);return{...e,baselineTypingWpm:t,timeSavedSeconds:r}},[K.dailyStreakDays,K.todayWords,ei,n]),ds=i.useMemo(()=>({...ne,...ti,...u}),[ti,u]),ec=i.useCallback(async()=>{let e=p();if(e)try{let[t,n,r,i,a]=await Promise.all([st(e).catch(()=>null),ct(e).catch(()=>null),e.app?.getState?e.app.getState().catch(()=>null):Promise.resolve(null),e.settings?.get?e.settings.get().catch(()=>null):Promise.resolve(null),lt(e).catch(()=>null)]);if(!U.current)return;t&&w(e=>({...e,...t})),n&&T(e=>({...e,...n})),a&&ri(a),m(r)&&(m(r.permissions)&&T(e=>({...e,...v(r.permissions)})),typeof r.isRecording==`boolean`&&ua(r.isRecording),typeof r.isProcessing==`boolean`&&eo(r.isProcessing),typeof r.audioLevel==`number`&&F(r.audioLevel));let o=ce(i);o&&(o.shortcut&&ai(o.shortcut),si(o.mouseButton),li(o.mouseSendButton),di(o.overlayPosition));let s=le(i);s&&ea(s)}catch{}},[]);i.useEffect(()=>{ec();let e=p();if(!e)return;let t=[],n=e=>{typeof e==`function`&&t.push(e)};return e.events?.onStateChanged&&n(e.events.onStateChanged(e=>{m(e)&&(m(e.permissions)&&T(t=>({...t,...v(e.permissions)})),typeof e.isRecording==`boolean`&&ua(e.isRecording),typeof e.isProcessing==`boolean`&&eo(e.isProcessing),typeof e.audioLevel==`number`&&F(e.audioLevel))})),e.events?.onAudioLevel&&n(e.events.onAudioLevel(e=>{m(e)&&(os.current=!0,typeof e.level==`number`&&Number.isFinite(e.level)&&F(Math.max(0,Math.min(1,e.level))),Array.isArray(e.bands)&&es(e.bands.filter(e=>typeof e==`number`&&Number.isFinite(e))))})),e.events?.onPartialTranscript&&n(e.events.onPartialTranscript(e=>{if((V.current||is.current||H.current)&&m(e)&&typeof e.text==`string`){if(e.isFinal){let t=e.text.trim();t&&O(e=>e?`${e.trimEnd()} ${t}`:t),A(``)}else A(e.text)}})),e.events?.onTranscriptCreated&&n(e.events.onTranscriptCreated(t=>{if(m(t)){let e=ae(t);if(e&&ri(t=>{let n=t.filter(t=>t.id!==e.id);return[e,...n].slice(0,l)}),V.current||is.current||H.current){let e=typeof t.id==`string`?t.id:null;if(!(e&&as.current===e)){let{formattedText:n}=ie(t);n&&(e&&(as.current=e),O(e=>e?`${e.trimEnd()} ${n}`:n),A(``))}H.current=!1,B.current!==null&&(window.clearTimeout(B.current),B.current=null)}}st(e).then(e=>{U.current&&e&&w(t=>({...t,...e}))}).catch(()=>void 0)})),e.events?.onSettingsChanged&&n(e.events.onSettingsChanged(e=>{let t=ce(e);t&&(t.shortcut&&ai(t.shortcut),si(t.mouseButton),li(t.mouseSendButton),di(t.overlayPosition));let n=le(e);n&&ea(n)})),e.events?.onError&&n(e.events.onError(e=>{m(e)&&typeof e.message==`string`&&(is.current||H.current)&&(P(e.message),M(!1),H.current=!1)})),e.stats?.onUpdate&&n(e.stats.onUpdate(e=>{w(t=>({...t,...y(e)}))})),e.permissions?.onChange&&n(e.permissions.onChange(e=>{T(t=>({...t,...v(e)}))})),e.dictation?.onStatusChange&&n(e.dictation.onStatusChange(e=>{ua(!!e)})),e.dictation?.onTranscript&&n(e.dictation.onTranscript(e=>{let t=typeof e==`string`?e:m(e)&&typeof e.text==`string`?e.text:``;t&&(typeof e==`string`||m(e)&&e.isFinal!==!1?(O(e=>e?`${e.trimEnd()} ${t.trim()}`:t.trim()),A(``)):A(t))})),()=>{for(let e of t)e()}},[ec]),i.useEffect(()=>{typeof g==`string`&&g.length>0?A(g):g===``&&A(``)},[g]);let J=!!(h||j||la);i.useEffect(()=>{if(!J){L.current=null,os.current=!1,F(0),es(void 0);return}(V.current||j)&&(H.current=!0,B.current!==null&&(window.clearTimeout(B.current),B.current=null)),L.current=Date.now(),to(0);let e=window.setInterval(()=>{L.current!==null&&to(Math.max(0,Math.floor((Date.now()-L.current)/1e3)))},500),t=window.setInterval(()=>{ns(e=>e+1),os.current||F(e=>e>.1?e:.36)},110);return()=>{window.clearInterval(e),window.clearInterval(t),L.current=null}},[J,j]),i.useEffect(()=>(U.current=!0,()=>{if(U.current=!1,I.current){try{I.current.stop()}catch{}I.current=null}R.current!==null&&window.clearTimeout(R.current),z.current!==null&&window.clearTimeout(z.current),B.current!==null&&window.clearTimeout(B.current)}),[]);let tc=i.useCallback(async()=>{na(!0);try{if(S){let e=await S();U.current&&e&&T(t=>({...t,...v(e)}))}else{let e=p();if(e){let t=await ct(e);U.current&&t&&T(e=>({...e,...t}))}}if(se){let e=await se();U.current&&e&&w(t=>({...t,...y(e)}))}else{let e=p();if(e){let t=await st(e).catch(()=>null);U.current&&t&&w(e=>({...e,...t}))}}}finally{U.current&&na(!1)}},[S,se]),nc=i.useCallback(async()=>{ia(!0);try{if(C){let e=await C();U.current&&e&&ri(b(e));return}let e=p();if(e){let[t,n]=await Promise.all([lt(e).catch(()=>null),st(e).catch(()=>null)]);U.current&&(t&&ri(t),n&&w(e=>({...e,...n})))}}finally{U.current&&ia(!1)}},[C]),rc=i.useCallback(async(e,t)=>{oa(e);try{let n=t===`denied`||t===`restricted`||e!==`microphone`;if(n&&ar){await ar(e);return}if(ir){let t=await ir(e);t!==void 0&&T(n=>({...n,[e]:_(t)}));return}let r=p(),i=e===`microphone`||e===`accessibility`?e:null;if(n)i&&r?.app?.openPermissionSettings?await r.app.openPermissionSettings(i):r?.permissions?.openSettings?await r.permissions.openSettings(e):r?.openPermissionSettings&&await r.openPermissionSettings(e);else if(i&&r?.app?.requestPermission){let t=await r.app.requestPermission(i);T(n=>({...n,[e]:t?`granted`:`denied`}))}else if(r?.permissions?.request){let t=await r.permissions.request(e);t!==void 0&&T(n=>({...n,[e]:_(t)}))}else if(r?.requestPermission){let t=await r.requestPermission(e);t!==void 0&&T(n=>({...n,[e]:_(t)}))}else if(e===`microphone`&&navigator.mediaDevices?.getUserMedia){let e=await navigator.mediaDevices.getUserMedia({audio:!0});for(let t of e.getTracks())t.stop();T(e=>({...e,microphone:`granted`}))}if(U.current&&r){let e=await ct(r).catch(()=>null);U.current&&e&&T(t=>({...t,...e}))}}catch{U.current&&T(t=>({...t,[e]:`denied`}))}finally{U.current&&oa(null)}},[ar,ir]),ic=i.useCallback(async()=>{if(I.current){try{I.current.stop()}catch{}I.current=null}if(H.current=!0,B.current!==null&&window.clearTimeout(B.current),B.current=window.setTimeout(()=>{H.current=!1,B.current=null},3e4),M(!1),A(``),sr){await sr();return}let e=p();if(e?.dictation?.stopTest)await e.dictation.stopTest();else if(e?.stopTestDictation)await e.stopTestDictation();else if(e?.dictation?.stop){let t=await e.dictation.stop().catch(()=>null);if(m(t)){let e=typeof t.id==`string`?t.id:null;if(e&&as.current===e)return;let{formattedText:n}=ie(t);n&&(e&&(as.current=e),O(e=>e?`${e.trimEnd()} ${n}`:n))}}},[sr]),ac=i.useCallback(async()=>{P(null),L.current=Date.now(),to(0),V.current=!0,rs.current?.focus();let e=p(),t=or?()=>or():e?.dictation?.startTest?()=>e.dictation.startTest():e?.startTestDictation?()=>e.startTestDictation():e?.dictation?.start?()=>e.dictation.start({mode:`toggle`}):void 0;if(t){H.current=!0,M(!0);try{await t()}catch(e){if(H.current=!1,U.current){M(!1);let t=e instanceof Error?e.message:`Unable to start dictation test`;P(`${t}. You can still type in the box to measure words and WPM.`)}}return}let n=re(),r=n?.SpeechRecognition??n?.webkitSpeechRecognition;if(r)try{let e=new r;e.continuous=!0,e.interimResults=!0,e.lang=navigator.language||`en-US`,e.onresult=e=>{let t=``,n=``;for(let r=e.resultIndex;r<e.results.length;r+=1){let i=e.results[r],a=i[0]?.transcript??``;i.isFinal?t+=a:n+=a}t.trim()&&O(e=>e?`${e.trimEnd()} ${t.trim()}`:t.trim()),A(n)},e.onerror=e=>{let t=e.error||e.message||`unknown error`;P(`Voice test stopped (${t}). You can still test by holding ${W} or typing.`),M(!1),A(``)},e.onend=()=>{M(!1),A(``),I.current=null},I.current=e,M(!0),e.start();return}catch{I.current=null}P(`Ready in sandbox mode — hold ${W} to dictate with Open Flow, or type here to measure words and WPM.`)},[or,W]),oc=i.useCallback(()=>{J?ic():ac()},[J,ac,ic]),sc=i.useCallback(e=>{let t=e.target.value;t.length>0&&L.current===null&&(L.current=Date.now()),O(t),A(``)},[]),cc=i.useCallback(e=>{e.key===`Escape`&&J&&(e.preventDefault(),ic())},[J,ic]),lc=i.useCallback(()=>{H.current=!1,B.current!==null&&(window.clearTimeout(B.current),B.current=null),O(``),A(``),to(0),P(null),L.current=J?Date.now():null},[J]),uc=i.useCallback(async()=>{let e=[D,k].filter(Boolean).join(` `).trim();e&&await at(e)&&U.current&&(io(!0),R.current!==null&&window.clearTimeout(R.current),R.current=window.setTimeout(()=>{U.current&&io(!1)},1600))},[k,D]),dc=i.useCallback(async e=>{let t=!1;if(cr)t=await cr(e.formattedText,e)!==!1;else{let n=p();n?.transcripts?.copy&&(t=await n.transcripts.copy(e.id).catch(()=>!1)),t||=await at(e.formattedText)}t&&U.current&&(oo(e.id),z.current!==null&&window.clearTimeout(z.current),z.current=window.setTimeout(()=>{U.current&&oo(null)},1600))},[cr]),el=k?D?`${D.trimEnd()} ${k}`:k:D,Y=i.useMemo(()=>ue(el),[el]),tl=i.useMemo(()=>Y===0||N<2?null:Math.round(Y/N*60),[Y,N]),nl=i.useMemo(()=>ot(lo,uo,ts,J),[uo,lo,J,ts]),rl=i.useMemo(()=>ee.find(e=>e.id===so)??null,[so]),il=i.useMemo(()=>ut.filter(e=>e.required||ds[e.kind]!==void 0),[ds]),X=i.useMemo(()=>ut.filter(e=>e.required).every(e=>ds[e.kind]===`granted`),[ds]),Z=q.baselineTypingWpm??o,al=i.useMemo(()=>{if(q.averageWpm<=0||Z<=0)return;let e=q.averageWpm/Z;if(e>=1.2)return`${e.toFixed(1)}× faster`},[Z,q.averageWpm]),ol=i.useMemo(()=>q.averageWpm<=0?0:Math.max(12,Math.min(100,Math.round(q.averageWpm/(Z*4)*100))),[Z,q.averageWpm]),sl=i.useMemo(()=>{let e=[];return typeof q.dictationCount==`number`&&q.dictationCount>0&&e.push(`${x(q.dictationCount)} ${q.dictationCount===1?`dictation`:`dictations`}`),K.topAppName&&e.push(`Top app: ${K.topAppName}`),e.length>0?e.join(` • `):q.wordsDictated>0?`Lifetime transcribed words`:`Dictate anywhere to start tracking`},[K.topAppName,q.dictationCount,q.wordsDictated]),Q=q.dailyStreakDays??0,cl=q.todayWords??0,$=i.useMemo(()=>r({totalWords:q.wordsDictated,averageWpm:q.averageWpm,totalSessions:q.dictationCount,streakDays:Q}),[q.averageWpm,q.dictationCount,q.wordsDictated,Q]),ll=i.useMemo(()=>Math.max(1,...K.weeklyPoints.map(e=>e.words)),[K.weeklyPoints]),ul=i.useMemo(()=>G.slice(0,Math.max(1,f)),[f,G]),dl=e?.trim()?`Welcome back, ${e.trim()}`:`Welcome back`,eu=!X||sa;return a.jsxs(`section`,{className:dr?`of-home-root ${dr}`:`of-home-root`,"aria-label":`Open Flow Home`,children:[a.jsx(`style`,{children:rr}),a.jsxs(`div`,{className:`of-home-container`,children:[a.jsxs(`header`,{className:`of-home-hero`,children:[a.jsxs(`div`,{children:[a.jsx(`h1`,{className:`of-home-title`,children:dl}),a.jsxs(`p`,{className:`of-home-subtitle`,children:[a.jsx(`span`,{children:`Hold`}),a.jsx(`kbd`,{className:`of-home-kbd`,"data-testid":`home-keyboard-shortcut`,children:ss}),cs?a.jsxs(a.Fragment,{children:[a.jsx(`span`,{children:`or`}),a.jsx(`kbd`,{className:`of-home-kbd of-home-kbd--mouse`,"data-testid":`home-mouse-shortcut`,children:cs})]}):null,ls?a.jsxs(`kbd`,{className:`of-home-kbd of-home-kbd--send`,"data-testid":`home-mouse-send-shortcut`,children:[ls,` · Send`]}):null,a.jsx(`span`,{children:`anywhere to dictate cleanly at speaking speed.`})]})]}),a.jsxs(`div`,{className:`of-home-header-actions`,children:[a.jsxs(`span`,{className:`of-home-notch-pill`,"data-testid":`home-notch-badge`,title:`Transcription Notch: ${us}`,children:[a.jsx(`span`,{className:`of-home-notch-dot`,"aria-hidden":`true`}),us]}),a.jsxs(`span`,{className:`of-home-status-pill`,role:`status`,children:[a.jsx(`span`,{className:`of-home-status-dot ${J?`of-home-status-dot--live`:X?`of-home-status-dot--ok`:`of-home-status-dot--warn`}`}),J?`Listening now`:X?`Ready to dictate`:`Setup incomplete`]}),lr?a.jsx(`button`,{type:`button`,className:`of-home-btn of-home-btn--sm`,onClick:lr,children:`History`}):null,ur?a.jsx(`button`,{type:`button`,className:`of-home-btn of-home-btn--sm`,onClick:ur,children:`Settings`}):null]})]}),a.jsxs(`section`,{className:`of-home-stats-section`,"aria-label":`Dictation statistics`,children:[a.jsxs(`article`,{className:`of-home-milestone-card`,"data-testid":`home-milestone-card`,"aria-label":`Voice milestone progress`,children:[a.jsxs(`div`,{className:`of-home-milestone-top`,children:[a.jsxs(`div`,{className:`of-home-milestone-lead`,children:[a.jsx(`span`,{className:`of-home-milestone-emoji`,"aria-hidden":`true`,children:$.current.emoji}),a.jsxs(`div`,{className:`of-home-milestone-copy`,children:[a.jsxs(`div`,{className:`of-home-milestone-eyebrow`,children:[a.jsx(`span`,{className:`of-home-milestone-rank`,children:$.current.title}),a.jsx(`span`,{className:`of-home-milestone-tagline`,children:$.current.tagline})]}),a.jsxs(`h2`,{className:`of-home-milestone-headline`,children:[$.current.emoji,` `,$.headline]}),a.jsxs(`p`,{className:`of-home-milestone-speed`,children:[a.jsx(`span`,{"aria-hidden":`true`,children:`⚡`}),a.jsx(`span`,{children:$.speedLine})]})]})]}),a.jsxs(`div`,{className:`of-home-milestone-fact`,"data-testid":`home-milestone-fun-fact`,children:[a.jsx(`span`,{"aria-hidden":`true`,children:$.timeSavedMinutes>=4?`☕`:`✨`}),a.jsx(`span`,{children:$.funFact})]})]}),a.jsxs(`div`,{className:`of-home-milestone-progress`,children:[a.jsxs(`div`,{className:`of-home-milestone-progress-meta`,children:[a.jsx(`span`,{className:`of-home-milestone-progress-next`,children:$.next?`Next: ${$.next.title} · ${x($.wordsToNext)} words to go`:`All voice milestones unlocked 🏆`}),a.jsxs(`span`,{className:`of-home-milestone-progress-pct`,children:[$.progressPct,`%`]})]}),a.jsx(`div`,{className:`of-home-milestone-track`,role:`progressbar`,"aria-label":`Progress toward next voice milestone`,"aria-valuemin":0,"aria-valuemax":100,"aria-valuenow":$.progressPct,children:a.jsx(`div`,{className:`of-home-milestone-fill`,style:{width:`${Math.max($.totalWords>0?4:0,$.progressPct)}%`}})})]})]}),a.jsxs(`div`,{className:`of-home-stats-grid`,children:[a.jsx(nr,{label:`Total words`,value:x(q.wordsDictated),badge:cl>0?`+${x(cl)} today`:void 0,badgeTone:`success`,detail:sl,icon:a.jsx(an,{})}),a.jsx(nr,{label:`Average speed`,value:q.averageWpm>0?`${Math.round(q.averageWpm)} WPM`:`—`,badge:al,badgeTone:`brand`,detail:`vs ${Z} WPM average typing`,icon:a.jsx(nn,{}),footerExtra:q.averageWpm>0?a.jsx(`div`,{className:`of-home-speed-meter`,"aria-hidden":`true`,children:a.jsx(`div`,{className:`of-home-speed-fill`,style:{width:`${ol}%`}})}):null}),a.jsx(nr,{label:`Time saved`,value:et(q.timeSavedSeconds),badge:$.timeSavedMinutes>=4?`☕ ${$.espressosSaved} ${$.espressosSaved===1?`espresso`:`espressos`}`:q.timeSavedSeconds>=3600?`Hours saved`:void 0,badgeTone:`brand`,detail:`Estimated time saved over typing`,icon:a.jsx(rn,{})}),a.jsx(nr,{label:`Day streak`,value:Q>0?`${Q}d`:`0d`,badge:typeof q.dictationCount==`number`&&q.dictationCount>0?`${x(q.dictationCount)} ${q.dictationCount===1?`session`:`sessions`}`:cl>0?`Active today`:void 0,badgeTone:`warm`,detail:Q>0?`${Q} consecutive ${Q===1?`day`:`days`} in flow`:`Dictate today to start your streak`,icon:a.jsx(on,{})})]}),a.jsxs(`div`,{className:`of-home-cadence-bar`,"aria-label":`7-day dictation activity`,children:[a.jsxs(`div`,{className:`of-home-cadence-copy`,children:[a.jsx(`span`,{className:`of-home-cadence-title`,children:`Last 7 days`}),a.jsx(`span`,{className:`of-home-cadence-sub`,children:K.weeklyWords>0?`${x(K.weeklyWords)} words across the past week`:`Your daily dictation rhythm appears here as you speak`})]}),a.jsx(`div`,{className:`of-home-sparkline`,children:K.weeklyPoints.map(e=>{let t=e.words>0?Math.max(20,Math.round(e.words/ll*100)):12;return a.jsxs(`div`,{className:`of-home-spark-day${e.isToday?` is-today`:``}${e.words===0?` is-empty`:``}`,title:`${e.label}: ${x(e.words)} words (${e.count} ${e.count===1?`dictation`:`dictations`})`,children:[a.jsx(`div`,{className:`of-home-spark-track`,children:a.jsx(`div`,{className:`of-home-spark-fill`,style:{height:`${t}%`}})}),a.jsx(`span`,{className:`of-home-spark-label`,children:e.label})]},e.dayKey)})})]})]}),a.jsxs(`section`,{className:`of-home-card`,"aria-label":`Quick test dictation`,children:[a.jsxs(`div`,{className:`of-home-card-header`,children:[a.jsxs(`div`,{children:[a.jsxs(`div`,{className:`of-home-card-title-row`,children:[a.jsxs(`h2`,{className:`of-home-card-title`,children:[a.jsx(en,{size:17}),`Quick voice test`]}),E?a.jsx(`span`,{className:`of-home-engine-chip`,children:E.styleLabel?`${E.providerLabel} • ${E.styleLabel}`:E.providerLabel}):null]}),a.jsxs(`p`,{className:`of-home-card-desc`,children:[`Focus the box and hold `,a.jsx(`strong`,{children:W}),`, or click`,` `,a.jsx(`strong`,{children:`Start test`}),` to verify your microphone and transcription.`]})]}),a.jsxs(`button`,{type:`button`,className:`of-home-btn ${J?`of-home-btn--recording`:`of-home-btn--primary`}`,onClick:oc,children:[J?a.jsx(tn,{size:14}):a.jsx(en,{size:15}),J?`Stop test`:`Start test`]})]}),a.jsxs(`div`,{className:`of-home-voice-stage${J?` is-listening`:``}`,children:[a.jsxs(`div`,{className:`of-home-wave-row`,children:[a.jsx(`div`,{className:`of-home-waveform`,"aria-hidden":`true`,children:nl.map((e,t)=>a.jsx(`span`,{className:`of-home-wave-bar`,style:{height:`${Math.round(e*100)}%`}},t))}),J?a.jsxs(`span`,{className:`of-home-listening-pill`,children:[a.jsx(`span`,{className:`of-home-pulse-dot`}),`Listening • `,tt(N)]}):da?a.jsx(`span`,{className:`of-home-idle-pill`,children:`Transcribing…`}):a.jsx(`span`,{className:`of-home-idle-pill`,children:`Mic ready`})]}),a.jsxs(`div`,{className:`of-home-prompts-row`,children:[a.jsx(`span`,{className:`of-home-prompts-label`,children:`Try saying:`}),ee.map(e=>{let t=so===e.id;return a.jsx(`button`,{type:`button`,className:`of-home-chip-btn${t?` is-selected`:``}`,onClick:()=>co(t=>t===e.id?null:e.id),children:e.label},e.id)})]}),rl?a.jsxs(`div`,{className:`of-home-prompt-preview`,children:[a.jsxs(`span`,{children:[`Read aloud:`,` `,a.jsxs(`span`,{className:`of-home-prompt-quote`,children:[`“`,rl.sample,`”`]})]}),a.jsx(`button`,{type:`button`,className:`of-home-btn of-home-btn--sm`,onClick:()=>co(null),children:`Hide`})]}):null,a.jsx(`textarea`,{ref:rs,className:`of-home-textarea ${J?`of-home-textarea--active`:``}`,value:el,onChange:sc,onKeyDown:cc,onFocus:()=>{V.current=!0},onBlur:()=>{V.current=!1},placeholder:`Click here and hold ${W} to test dictating a quick sentence...`,"aria-label":`Test dictation input`,"aria-live":`polite`}),no?a.jsx(`div`,{className:`of-home-feedback`,role:`status`,children:no}):null]}),a.jsxs(`div`,{className:`of-home-test-footer`,children:[a.jsxs(`div`,{className:`of-home-test-metrics`,children:[a.jsxs(`span`,{children:[x(Y),` `,Y===1?`word`:`words`]}),tl===null?null:a.jsxs(`span`,{children:[tl,` WPM`]})]}),a.jsxs(`div`,{className:`of-home-test-actions`,children:[a.jsxs(`button`,{type:`button`,className:`of-home-btn of-home-btn--sm`,onClick:uc,disabled:Y===0,children:[ro?a.jsx(dn,{}):a.jsx(un,{}),ro?`Copied`:`Copy`]}),a.jsx(`button`,{type:`button`,className:`of-home-btn of-home-btn--sm`,onClick:lc,disabled:!el&&N===0&&!no,children:`Clear`})]})]})]}),a.jsxs(`section`,{className:`of-home-card`,"aria-label":`Recent activity`,children:[a.jsxs(`div`,{className:`of-home-card-header`,children:[a.jsxs(`div`,{children:[a.jsxs(`div`,{className:`of-home-card-title-row`,children:[a.jsxs(`h2`,{className:`of-home-card-title`,children:[a.jsx(sn,{size:17}),`Recent activity`]}),G.length>0?a.jsxs(`span`,{className:`of-home-engine-chip`,children:[x(G.length),` recent`]}):null]}),a.jsx(`p`,{className:`of-home-card-desc`,children:`Your latest voice transcriptions with app context, speed, and quick copy.`})]}),a.jsxs(`div`,{className:`of-home-test-actions`,children:[a.jsxs(`button`,{type:`button`,className:`of-home-btn of-home-btn--sm`,onClick:nc,disabled:ra,children:[a.jsx(ln,{}),ra?`Refreshing...`:`Refresh`]}),lr?a.jsxs(`button`,{type:`button`,className:`of-home-btn of-home-btn--sm`,onClick:lr,children:[`View all`,a.jsx(tr,{})]}):null]})]}),ul.length===0?a.jsxs(`div`,{className:`of-home-empty`,children:[a.jsx(`p`,{className:`of-home-empty-title`,children:`No recent dictations yet`}),a.jsxs(`p`,{className:`of-home-empty-desc`,children:[`Hold `,a.jsx(`kbd`,{className:`of-home-kbd`,children:W}),` in any app or try the quick voice test above to see your activity here.`]})]}):a.jsx(`div`,{className:`of-home-activity-list`,children:ul.map(e=>{let t=ao===e.id,n=rt(e.durationMs);return a.jsxs(`article`,{className:`of-home-activity-item`,children:[a.jsxs(`div`,{className:`of-home-activity-main`,children:[a.jsx(`p`,{className:`of-home-activity-text`,children:e.formattedText}),a.jsxs(`div`,{className:`of-home-activity-meta`,children:[e.appName?a.jsx(`span`,{className:`of-home-activity-app`,children:e.appName}):null,e.hasCleanupChanges?a.jsxs(`span`,{className:`of-home-activity-cleaned`,children:[a.jsx(er,{size:11}),`Cleaned`]}):null,e.error?a.jsx(`span`,{className:`of-home-activity-error`,children:`Issue`}):null,a.jsxs(`span`,{children:[x(e.wordCount),` `,e.wordCount===1?`word`:`words`]}),e.wpm>0?a.jsxs(`span`,{children:[`• `,Math.round(e.wpm),` WPM`]}):null,n?a.jsxs(`span`,{children:[`• `,n]}):null,e.createdAt>0?a.jsxs(`span`,{children:[`• `,nt(e.createdAt)]}):null]})]}),a.jsxs(`button`,{type:`button`,className:`of-home-btn of-home-btn--sm`,onClick:()=>void dc(e),"aria-label":`Copy transcript ${e.id}`,children:[t?a.jsx(dn,{}):a.jsx(un,{}),t?`Copied`:`Copy`]})]},e.id)})})]}),a.jsxs(`section`,{className:`of-home-card`,"aria-label":`Permission status`,children:[a.jsxs(`div`,{className:`of-home-card-header`,children:[a.jsxs(`div`,{children:[a.jsxs(`div`,{className:`of-home-card-title-row`,children:[a.jsxs(`h2`,{className:`of-home-card-title`,children:[a.jsx(cn,{size:17}),`Permissions`]}),X?a.jsx(`span`,{className:`of-home-badge of-home-badge--success`,children:`All ready`}):null]}),a.jsx(`p`,{className:`of-home-card-desc`,children:X?`All required system permissions are enabled.`:`Grant the required permissions below so Open Flow can hear you and insert text.`})]}),a.jsxs(`div`,{className:`of-home-test-actions`,children:[X?a.jsx(`button`,{type:`button`,className:`of-home-btn of-home-btn--sm`,onClick:()=>ca(e=>!e),children:sa?`Hide details`:`Details`}):null,a.jsxs(`button`,{type:`button`,className:`of-home-btn of-home-btn--sm`,onClick:tc,disabled:ta,children:[a.jsx(ln,{}),ta?`Checking...`:`Re-check`]})]})]}),eu?a.jsx(`div`,{className:`of-home-perm-list`,children:il.map(e=>{let t=ds[e.kind]??`unknown`,n=dt(t),r=t===`granted`,i=aa===e.kind,o=t===`denied`||t===`restricted`||e.kind!==`microphone`?`Open Settings`:`Grant Access`;return a.jsxs(`div`,{className:`of-home-perm-row`,children:[a.jsxs(`div`,{className:`of-home-perm-info`,children:[a.jsxs(`div`,{className:`of-home-perm-title-row`,children:[a.jsx(`span`,{className:`of-home-perm-title`,children:e.title}),e.required?null:a.jsx(`span`,{className:`of-home-perm-optional`,children:`Optional`}),a.jsx(`span`,{className:`of-home-badge of-home-badge--${n.tone}`,children:n.label})]}),a.jsx(`p`,{className:`of-home-perm-desc`,children:e.description})]}),r?null:a.jsx(`div`,{className:`of-home-perm-actions`,children:a.jsx(`button`,{type:`button`,className:`of-home-btn of-home-btn--sm of-home-btn--primary`,onClick:()=>void rc(e.kind,t),disabled:i,children:i?`Opening...`:o})})]},e.kind)})}):null]})]})]})};export{C as HomeView,C as default};