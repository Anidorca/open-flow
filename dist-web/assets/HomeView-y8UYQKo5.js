import{c as e,s as t,t as n}from"./index-C3ZvPHQ5.js";var r=e(t(),1),i=n(),a=40,o=`Fn`,s=5,c=60,l=24,u=864e5,d=[{id:`slack`,label:`Slack update`,sample:`Hey team, um, let us push the release review to Thursday at 10 AM.`},{id:`email`,label:`Email reply`,sample:`Thanks for sending the proposal over. I will review the timeline this afternoon.`},{id:`cleanup`,label:`Filler cleanup`,sample:`So basically I wanted to, like, quickly test how cleanly Open Flow formats speech.`},{id:`notes`,label:`Product note`,sample:`Action items: finalize onboarding copy, verify microphone levels, and ship build.`}],f={"whisper-local":`Local Whisper`,"local-whisper":`Local Whisper`,openai:`OpenAI Whisper`,groq:`Groq Whisper`,deepgram:`Deepgram`,custom:`Custom STT`},ee={averageWpm:0,wordsDictated:0,timeSavedSeconds:0,dictationCount:0,dailyStreakDays:0,todayWords:0,baselineTypingWpm:a},te={microphone:`unknown`,accessibility:`unknown`};function ne(){if(typeof window<`u`)return window}function p(){let e=ne();if(e)return e.openflow??e.openFlow??e.electronAPI}function m(e){return typeof e==`object`&&!!e}function h(e){return typeof e==`number`&&Number.isFinite(e)&&e>=0?e:void 0}function g(e){return typeof e==`string`&&e.trim().length>0?e.trim():null}function re(e){let t=g(e.formattedText)??g(e.text)??g(e.rawText)??``;return{formattedText:t,rawText:g(e.rawText)??g(e.text)??t}}function _(e){if(typeof e==`boolean`)return e?`granted`:`denied`;if(typeof e==`string`){let t=e.trim().toLowerCase();if(t===`granted`||t===`authorized`||t===`allowed`||t===`trusted`)return`granted`;if(t===`denied`||t===`refused`)return`denied`;if(t===`not-determined`||t===`not_determined`||t===`prompt`||t===`undetermined`)return`not-determined`;if(t===`restricted`)return`restricted`}return`unknown`}function v(e){if(!m(e))return{};let t={};return`microphone`in e&&(t.microphone=_(e.microphone)),`accessibility`in e&&(t.accessibility=_(e.accessibility)),`inputMonitoring`in e&&e.inputMonitoring!==void 0&&(t.inputMonitoring=_(e.inputMonitoring)),t}function y(e){if(!m(e))return{};let t={},n=h(e.averageWpm);n!==void 0&&(t.averageWpm=n);let r=h(e.wordsDictated)??h(e.totalWords);r!==void 0&&(t.wordsDictated=r);let i=h(e.timeSavedSeconds),a=h(e.estimatedTimeSavedMs),o=h(e.timeSavedMinutes);i===void 0?a===void 0?o!==void 0&&(t.timeSavedSeconds=Math.round(o*60)):t.timeSavedSeconds=Math.round(a/1e3):t.timeSavedSeconds=i;let s=h(e.dictationCount)??h(e.totalTranscripts)??h(e.totalDictations);s!==void 0&&(t.dictationCount=s);let c=h(e.todayWords)??h(e.wordsToday);c!==void 0&&(t.todayWords=c);let l=h(e.dailyStreakDays);l!==void 0&&(t.dailyStreakDays=l);let u=h(e.baselineTypingWpm);return u!==void 0&&u>0&&(t.baselineTypingWpm=u),t}function ie(e){if(!m(e))return null;let{formattedText:t,rawText:n}=re(e),r=g(e.error);if(!t&&!r)return null;let i=h(e.createdAt)??Date.now(),a=g(e.id)??`recent-${i}-${Math.abs(t.length*31)}`,o=h(e.durationMs)??0,s=h(e.wordCount)??le(t),c=h(e.wpm)??0;c===0&&s>0&&o>=1e3&&(c=Math.round(s/o*6e4));let l=n.trim(),u=t.trim();return{id:a,formattedText:u||r||``,rawText:l,hasCleanupChanges:!!l&&!!u&&l!==u,createdAt:i,durationMs:o,wordCount:s,wpm:c,appName:g(e.appName),style:g(e.style),injected:typeof e.injected!=`boolean`||e.injected,error:r}}function b(e){let t=Array.isArray(e)?e:m(e)&&Array.isArray(e.items)?e.items:[],n=new Set,r=[];for(let e of t){let t=ie(e);t&&!n.has(t.id)&&(n.add(t.id),r.push(t))}return r.sort((e,t)=>t.createdAt-e.createdAt)}function ae(e){let t=e.trim();if(!t)return``;let n=t.toLowerCase().replace(/\s+/g,``);return n===`control+alt`||n===`ctrl+alt`||n===`control+option`||n===`ctrl+option`?`Ctrl + Option`:n===`rightalt`||n===`rightoption`?`Right Option`:n===`fn`||n===`globe`?`Fn`:n===`alt+space`||n===`option+space`?`Option + Space`:n===`mouse4`||n===`mouseback`?`Mouse 4 (Back)`:n===`mouse5`||n===`mouseforward`?`Mouse 5 (Forward)`:n===`mousemiddle`||n===`mouse3`?`Middle Click`:n===`mouse6`?`Mouse 6 (Thumb)`:t.replace(/\bCommandOrControl\b/g,`⌘/Ctrl`).replace(/\bControl\b/g,`Ctrl`).replace(/\bAlt\b/g,`Option`).replace(/\+/g,` + `)}function oe(e){if(!m(e))return null;if(m(e.hotkeys)){let t=e.hotkeys.pushToTalk??e.hotkeys.toggleDictation;if(typeof t==`string`&&t.trim().length>0)return t.trim()}return typeof e.pushToTalkHotkey==`string`&&e.pushToTalkHotkey.trim().length>0?e.pushToTalkHotkey.trim():null}function se(e){if(!m(e))return null;let t=m(e.hotkeys)?e.hotkeys:void 0,n=m(e.general)?e.general:void 0,r=oe(e),i=g(t?.mouseButton)??g(e.mouseButton),a=g(t?.mouseSendButton)??g(e.mouseSendButton),o=n?.overlayPosition??e.overlayPosition;return{shortcut:r,mouseButton:i,mouseSendButton:a,overlayPosition:o===`top`||o===`bottom`||o===`cursor`?o:`top`,notchStyle:(n?.notchStyle??e.notchStyle)===`pill`?`pill`:`notch`}}function ce(e){if(!m(e))return null;let t=null,n=null;return t=m(e.transcription)?g(e.transcription.sttProvider):g(e.transcriptionProvider),n=m(e.formatting)?g(e.formatting.defaultStyle):g(e.tone),!t&&!n?null:{providerLabel:t?f[t]??t:`Voice Engine`,styleLabel:n?`${n.charAt(0).toUpperCase()}${n.slice(1)}`:null}}function le(e){let t=e.trim();return t?t.split(/\s+/).length:0}function ue(e,t,n=a){if(e<=0||t<=0||n<=0)return 0;let r=e/n*60,i=e/t*60;return Math.max(0,Math.round(r-i))}function x(e){return new Intl.NumberFormat(void 0,{maximumFractionDigits:0}).format(Math.max(0,Math.round(e)))}function de(e){let t=Math.max(0,Math.round(e));if(t===0)return`0m`;if(t<60)return`< 1m`;let n=Math.round(t/60),r=Math.floor(n/60),i=n%60;return r===0?`${i}m`:i===0?`${r}h`:`${r}h ${i}m`}function et(e){return`${Math.floor(e/60)}:${Math.floor(e%60).toString().padStart(2,`0`)}`}function tt(e,t=Date.now()){if(!Number.isFinite(e)||e<=0)return``;let n=Math.max(0,t-e),r=Math.floor(n/6e4);if(r<1)return`Just now`;if(r<60)return`${r}m ago`;let i=Math.floor(r/60);if(i<24&&S(e)===S(t))return`${i}h ago`;let a=S(t-u);return S(e)===a?`Yesterday`:new Intl.DateTimeFormat(void 0,{month:`short`,day:`numeric`}).format(new Date(e))}function nt(e){if(!Number.isFinite(e)||e<=0)return null;let t=Math.max(1,Math.round(e/1e3));return t<60?`${t}s`:et(t)}function S(e){let t=new Date(e);return`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,`0`)}-${String(t.getDate()).padStart(2,`0`)}`}function rt(e,t=Date.now()){let n=new Map,r=new Map;for(let t of e){if(!Number.isFinite(t.createdAt)||t.createdAt<=0)continue;let e=S(t.createdAt),i=n.get(e)??{words:0,count:0};n.set(e,{words:i.words+Math.max(0,t.wordCount),count:i.count+1}),t.appName&&r.set(t.appName,(r.get(t.appName)??0)+1)}let i=function(e){let t=new Date(e);return new Date(t.getFullYear(),t.getMonth(),t.getDate())}(t),a=S(i.getTime()),o=n.get(a)?.words??0,s=0,c=new Date(i.getTime());for(n.has(a)||c.setDate(c.getDate()-1);n.has(S(c.getTime()));)s+=1,c.setDate(c.getDate()-1);let l=new Intl.DateTimeFormat(void 0,{weekday:`short`}),u=[],d=0;for(let e=6;e>=0;--e){let t=new Date(i.getTime());t.setDate(i.getDate()-e);let r=S(t.getTime()),a=n.get(r),o=a?.words??0;d+=o,u.push({dayKey:r,label:l.format(t).slice(0,3),words:o,count:a?.count??0,isToday:e===0})}let f=null,ee=0;for(let[e,t]of r.entries())t>ee&&(f=e,ee=t);return{todayWords:o,dailyStreakDays:s,weeklyPoints:u,weeklyWords:d,topAppName:f}}async function it(e){if(!e)return!1;if(typeof navigator<`u`&&navigator.clipboard?.writeText)try{return await navigator.clipboard.writeText(e),!0}catch{}if(typeof document<`u`){let t=document.createElement(`textarea`);t.value=e,t.setAttribute(`readonly`,``),t.style.position=`fixed`,t.style.opacity=`0`,t.style.pointerEvents=`none`,document.body.appendChild(t),t.select();try{return document.execCommand(`copy`)}catch{return!1}finally{document.body.removeChild(t)}}return!1}function at(e,t,n,r){let i=[];for(let a=0;a<l;a+=1){if(!r){let e=11.5,t=Math.abs(a-e)/e;i.push(.14+(1-t)*.08);continue}let o=t&&t.length>0?t[Math.floor(a/l*t.length)]??e:e,s=Math.max(.08,Math.min(1,Number.isFinite(o)?o:.15)),c=.55+.45*Math.sin(n*.45+a*.58)*Math.cos(n*.23-a*.27),u=11.5,d=1-Math.abs(a-u)/(u*1.45),f=Math.max(.16,Math.min(1,s*(.45+.55*c)*d+.16));i.push(f)}return i}async function ot(e){return e.transcripts?.stats?y(await e.transcripts.stats()):e.stats?.get?y(await e.stats.get()):e.getStats?y(await e.getStats()):e.invoke?y(await e.invoke(`transcripts:stats`)):null}async function st(e){return e.app?.checkPermissions?v(await e.app.checkPermissions()):e.permissions?.check?v(await e.permissions.check()):e.permissions?.get?v(await e.permissions.get()):e.getPermissions?v(await e.getPermissions()):e.invoke?v(await e.invoke(`app:check-permissions`)):null}async function ct(e){return e.transcripts?.list?b(await e.transcripts.list({limit:c})):e.history?.list?b(await e.history.list({limit:c})):e.invoke?b(await e.invoke(`transcripts:list`,{limit:c})):null}var lt=[{kind:`microphone`,title:`Microphone`,description:`Captures your voice locally for live speech-to-text transcription.`,required:!0},{kind:`accessibility`,title:`Accessibility`,description:`Inserts dictated text directly into whichever app you are focused on.`,required:!0},{kind:`inputMonitoring`,title:`Input Monitoring`,description:`Listens for your push-to-talk hotkey globally across all apps.`,required:!1}];function ut(e){switch(e){case`granted`:return{label:`Granted`,tone:`success`};case`denied`:return{label:`Denied`,tone:`danger`};case`restricted`:return{label:`Restricted`,tone:`danger`};case`not-determined`:return{label:`Not granted`,tone:`warning`};default:return{label:`Check needed`,tone:`neutral`}}}var dt=({size:e=16})=>i.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[i.jsx(`rect`,{x:`9`,y:`2`,width:`6`,height:`12`,rx:`3`}),i.jsx(`path`,{d:`M5 10a7 7 0 0 0 14 0`}),i.jsx(`line`,{x1:`12`,y1:`17`,x2:`12`,y2:`22`}),i.jsx(`line`,{x1:`8`,y1:`22`,x2:`16`,y2:`22`})]}),en=({size:e=16})=>i.jsx(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`currentColor`,"aria-hidden":`true`,children:i.jsx(`rect`,{x:`6`,y:`6`,width:`12`,height:`12`,rx:`2.5`})}),tn=({size:e=16})=>i.jsx(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:i.jsx(`polygon`,{points:`13 2 3 14 12 14 11 22 21 10 12 10 13 2`})}),nn=({size:e=16})=>i.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[i.jsx(`circle`,{cx:`12`,cy:`12`,r:`9`}),i.jsx(`polyline`,{points:`12 7 12 12 15.5 14`})]}),rn=({size:e=16})=>i.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[i.jsx(`path`,{d:`M4 6h16`}),i.jsx(`path`,{d:`M4 12h12`}),i.jsx(`path`,{d:`M4 18h8`})]}),an=({size:e=16})=>i.jsx(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:i.jsx(`path`,{d:`M12 2c1 3 4 5.2 4 9a4 4 0 1 1-8 0c0-1.9.8-3.6 2-5-.2 1.6.7 2.8 2 3-1-2.5-.5-4.8 0-7z`})}),on=({size:e=16})=>i.jsx(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:i.jsx(`polyline`,{points:`22 12 18 12 15 21 9 3 6 12 2 12`})}),sn=({size:e=16})=>i.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[i.jsx(`path`,{d:`M12 2l7 3.5v6c0 4.8-3 8.8-7 10.5-4-1.7-7-5.7-7-10.5v-6L12 2z`}),i.jsx(`polyline`,{points:`9 12 11.2 14.2 15.5 9.8`})]}),cn=({size:e=14})=>i.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[i.jsx(`polyline`,{points:`23 4 23 10 17 10`}),i.jsx(`path`,{d:`M20.49 15a9 9 0 1 1-2.12-9.36L23 10`})]}),ln=({size:e=14})=>i.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[i.jsx(`rect`,{x:`9`,y:`9`,width:`13`,height:`13`,rx:`2`}),i.jsx(`path`,{d:`M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1`})]}),un=({size:e=14})=>i.jsx(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2.2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:i.jsx(`polyline`,{points:`20 6 9 17 4 12`})}),dn=({size:e=13})=>i.jsx(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:i.jsx(`path`,{d:`M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z`})}),er=({size:e=14})=>i.jsxs(`svg`,{width:e,height:e,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[i.jsx(`line`,{x1:`5`,y1:`12`,x2:`19`,y2:`12`}),i.jsx(`polyline`,{points:`12 5 19 12 12 19`})]}),tr=({label:e,value:t,detail:n,badge:r,badgeTone:a=`brand`,icon:o,footerExtra:s})=>i.jsxs(`article`,{className:`of-home-stat-card`,children:[i.jsxs(`div`,{className:`of-home-stat-top`,children:[i.jsx(`span`,{className:`of-home-stat-label`,children:e}),i.jsx(`span`,{className:`of-home-stat-icon`,children:o})]}),i.jsxs(`div`,{className:`of-home-stat-value-row`,children:[i.jsx(`span`,{className:`of-home-stat-value`,children:t}),r?i.jsx(`span`,{className:`of-home-stat-badge of-home-stat-badge--${a}`,children:r}):null]}),i.jsx(`p`,{className:`of-home-stat-detail`,children:n}),s]}),nr=`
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
`,C=({userName:e,shortcutLabel:t,stats:n,permissions:l,recentTranscripts:u,maxRecentItems:f=s,isDictating:h,liveTranscript:g,onRefreshStats:oe,onRefreshPermissions:S,onRefreshActivity:C,onRequestPermission:rr,onOpenPermissionSettings:ir,onStartTestDictation:ar,onStopTestDictation:or,onCopyTranscript:sr,onOpenHistory:cr,onOpenSettings:lr,className:ur})=>{let[dr,w]=r.useState({}),[ei,T]=r.useState({}),[ti,ni]=r.useState([]),[ri,ii]=r.useState(null),[ai,oi]=r.useState(null),[si,ci]=r.useState(null),[li,ui]=r.useState(`top`),[E,di]=r.useState(null),[ea,ta]=r.useState(!1),[na,ra]=r.useState(!1),[ia,aa]=r.useState(null),[oa,sa]=r.useState(!1),[D,O]=r.useState(``),[k,A]=r.useState(``),[j,M]=r.useState(!1),[ca,la]=r.useState(!1),[ua,da]=r.useState(!1),[N,eo]=r.useState(0),[to,P]=r.useState(null),[no,ro]=r.useState(!1),[io,ao]=r.useState(null),[oo,so]=r.useState(null),[co,F]=r.useState(0),[lo,uo]=r.useState(void 0),[es,ts]=r.useState(0),I=r.useRef(null),L=r.useRef(null),R=r.useRef(null),z=r.useRef(null),B=r.useRef(null),ns=r.useRef(null),V=r.useRef(!1),rs=r.useRef(!1),H=r.useRef(!1),U=r.useRef(!0),is=r.useRef(null),as=r.useRef(!1);r.useEffect(()=>{rs.current=j},[j]);let W=t??ri??o,os=r.useMemo(()=>t||ae(W),[W,t]),ss=r.useMemo(()=>ai?ae(ai):null,[ai]),cs=r.useMemo(()=>si?ae(si):null,[si]),ls=r.useMemo(()=>{var e=li;return e===`bottom`?`Bottom Bar`:e===`cursor`?`Follow Cursor`:`Top Notch`},[li]),G=r.useMemo(()=>u?b(u):ti,[ti,u]),K=r.useMemo(()=>rt(G),[G]),q=r.useMemo(()=>{let e={...ee,...dr,...n,todayWords:n?.todayWords??dr.todayWords??K.todayWords,dailyStreakDays:n?.dailyStreakDays??dr.dailyStreakDays??K.dailyStreakDays},t=e.baselineTypingWpm&&e.baselineTypingWpm>0?e.baselineTypingWpm:a,r=e.timeSavedSeconds>0?e.timeSavedSeconds:ue(e.wordsDictated,e.averageWpm,t);return{...e,baselineTypingWpm:t,timeSavedSeconds:r}},[K.dailyStreakDays,K.todayWords,dr,n]),J=r.useMemo(()=>({...te,...ei,...l}),[ei,l]),us=r.useCallback(async()=>{let e=p();if(e)try{let[t,n,r,i,a]=await Promise.all([ot(e).catch(()=>null),st(e).catch(()=>null),e.app?.getState?e.app.getState().catch(()=>null):Promise.resolve(null),e.settings?.get?e.settings.get().catch(()=>null):Promise.resolve(null),ct(e).catch(()=>null)]);if(!U.current)return;t&&w(e=>({...e,...t})),n&&T(e=>({...e,...n})),a&&ni(a),m(r)&&(m(r.permissions)&&T(e=>({...e,...v(r.permissions)})),typeof r.isRecording==`boolean`&&la(r.isRecording),typeof r.isProcessing==`boolean`&&da(r.isProcessing),typeof r.audioLevel==`number`&&F(r.audioLevel));let o=se(i);o&&(o.shortcut&&ii(o.shortcut),oi(o.mouseButton),ci(o.mouseSendButton),ui(o.overlayPosition));let s=ce(i);s&&di(s)}catch{}},[]);r.useEffect(()=>{us();let e=p();if(!e)return;let t=[],n=e=>{typeof e==`function`&&t.push(e)};return e.events?.onStateChanged&&n(e.events.onStateChanged(e=>{m(e)&&(m(e.permissions)&&T(t=>({...t,...v(e.permissions)})),typeof e.isRecording==`boolean`&&la(e.isRecording),typeof e.isProcessing==`boolean`&&da(e.isProcessing),typeof e.audioLevel==`number`&&F(e.audioLevel))})),e.events?.onAudioLevel&&n(e.events.onAudioLevel(e=>{m(e)&&(as.current=!0,typeof e.level==`number`&&Number.isFinite(e.level)&&F(Math.max(0,Math.min(1,e.level))),Array.isArray(e.bands)&&uo(e.bands.filter(e=>typeof e==`number`&&Number.isFinite(e))))})),e.events?.onPartialTranscript&&n(e.events.onPartialTranscript(e=>{if((V.current||rs.current||H.current)&&m(e)&&typeof e.text==`string`){if(e.isFinal){let t=e.text.trim();t&&O(e=>e?`${e.trimEnd()} ${t}`:t),A(``)}else A(e.text)}})),e.events?.onTranscriptCreated&&n(e.events.onTranscriptCreated(t=>{if(m(t)){let e=ie(t);if(e&&ni(t=>{let n=t.filter(t=>t.id!==e.id);return[e,...n].slice(0,c)}),V.current||rs.current||H.current){let e=typeof t.id==`string`?t.id:null;if(!(e&&is.current===e)){let{formattedText:n}=re(t);n&&(e&&(is.current=e),O(e=>e?`${e.trimEnd()} ${n}`:n),A(``))}H.current=!1,B.current!==null&&(window.clearTimeout(B.current),B.current=null)}}ot(e).then(e=>{U.current&&e&&w(t=>({...t,...e}))}).catch(()=>void 0)})),e.events?.onSettingsChanged&&n(e.events.onSettingsChanged(e=>{let t=se(e);t&&(t.shortcut&&ii(t.shortcut),oi(t.mouseButton),ci(t.mouseSendButton),ui(t.overlayPosition));let n=ce(e);n&&di(n)})),e.events?.onError&&n(e.events.onError(e=>{m(e)&&typeof e.message==`string`&&(rs.current||H.current)&&(P(e.message),M(!1),H.current=!1)})),e.stats?.onUpdate&&n(e.stats.onUpdate(e=>{w(t=>({...t,...y(e)}))})),e.permissions?.onChange&&n(e.permissions.onChange(e=>{T(t=>({...t,...v(e)}))})),e.dictation?.onStatusChange&&n(e.dictation.onStatusChange(e=>{la(!!e)})),e.dictation?.onTranscript&&n(e.dictation.onTranscript(e=>{let t=typeof e==`string`?e:m(e)&&typeof e.text==`string`?e.text:``;t&&(typeof e==`string`||m(e)&&e.isFinal!==!1?(O(e=>e?`${e.trimEnd()} ${t.trim()}`:t.trim()),A(``)):A(t))})),()=>{for(let e of t)e()}},[us]),r.useEffect(()=>{typeof g==`string`&&g.length>0?A(g):g===``&&A(``)},[g]);let Y=!!(h||j||ca);r.useEffect(()=>{if(!Y){L.current=null,as.current=!1,F(0),uo(void 0);return}(V.current||j)&&(H.current=!0,B.current!==null&&(window.clearTimeout(B.current),B.current=null)),L.current=Date.now(),eo(0);let e=window.setInterval(()=>{L.current!==null&&eo(Math.max(0,Math.floor((Date.now()-L.current)/1e3)))},500),t=window.setInterval(()=>{ts(e=>e+1),as.current||F(e=>e>.1?e:.36)},110);return()=>{window.clearInterval(e),window.clearInterval(t),L.current=null}},[Y,j]),r.useEffect(()=>(U.current=!0,()=>{if(U.current=!1,I.current){try{I.current.stop()}catch{}I.current=null}R.current!==null&&window.clearTimeout(R.current),z.current!==null&&window.clearTimeout(z.current),B.current!==null&&window.clearTimeout(B.current)}),[]);let ds=r.useCallback(async()=>{ta(!0);try{if(S){let e=await S();U.current&&e&&T(t=>({...t,...v(e)}))}else{let e=p();if(e){let t=await st(e);U.current&&t&&T(e=>({...e,...t}))}}if(oe){let e=await oe();U.current&&e&&w(t=>({...t,...y(e)}))}else{let e=p();if(e){let t=await ot(e).catch(()=>null);U.current&&t&&w(e=>({...e,...t}))}}}finally{U.current&&ta(!1)}},[S,oe]),ec=r.useCallback(async()=>{ra(!0);try{if(C){let e=await C();U.current&&e&&ni(b(e));return}let e=p();if(e){let[t,n]=await Promise.all([ct(e).catch(()=>null),ot(e).catch(()=>null)]);U.current&&(t&&ni(t),n&&w(e=>({...e,...n})))}}finally{U.current&&ra(!1)}},[C]),tc=r.useCallback(async(e,t)=>{aa(e);try{let n=t===`denied`||t===`restricted`||e!==`microphone`;if(n&&ir){await ir(e);return}if(rr){let t=await rr(e);t!==void 0&&T(n=>({...n,[e]:_(t)}));return}let r=p(),i=e===`microphone`||e===`accessibility`?e:null;if(n)i&&r?.app?.openPermissionSettings?await r.app.openPermissionSettings(i):r?.permissions?.openSettings?await r.permissions.openSettings(e):r?.openPermissionSettings&&await r.openPermissionSettings(e);else if(i&&r?.app?.requestPermission){let t=await r.app.requestPermission(i);T(n=>({...n,[e]:t?`granted`:`denied`}))}else if(r?.permissions?.request){let t=await r.permissions.request(e);t!==void 0&&T(n=>({...n,[e]:_(t)}))}else if(r?.requestPermission){let t=await r.requestPermission(e);t!==void 0&&T(n=>({...n,[e]:_(t)}))}else if(e===`microphone`&&navigator.mediaDevices?.getUserMedia){let e=await navigator.mediaDevices.getUserMedia({audio:!0});for(let t of e.getTracks())t.stop();T(e=>({...e,microphone:`granted`}))}if(U.current&&r){let e=await st(r).catch(()=>null);U.current&&e&&T(t=>({...t,...e}))}}catch{U.current&&T(t=>({...t,[e]:`denied`}))}finally{U.current&&aa(null)}},[ir,rr]),nc=r.useCallback(async()=>{if(I.current){try{I.current.stop()}catch{}I.current=null}if(H.current=!0,B.current!==null&&window.clearTimeout(B.current),B.current=window.setTimeout(()=>{H.current=!1,B.current=null},3e4),M(!1),A(``),or){await or();return}let e=p();if(e?.dictation?.stopTest)await e.dictation.stopTest();else if(e?.stopTestDictation)await e.stopTestDictation();else if(e?.dictation?.stop){let t=await e.dictation.stop().catch(()=>null);if(m(t)){let e=typeof t.id==`string`?t.id:null;if(e&&is.current===e)return;let{formattedText:n}=re(t);n&&(e&&(is.current=e),O(e=>e?`${e.trimEnd()} ${n}`:n))}}},[or]),rc=r.useCallback(async()=>{P(null),L.current=Date.now(),eo(0),V.current=!0,ns.current?.focus();let e=p(),t=ar?()=>ar():e?.dictation?.startTest?()=>e.dictation.startTest():e?.startTestDictation?()=>e.startTestDictation():e?.dictation?.start?()=>e.dictation.start({mode:`toggle`}):void 0;if(t){H.current=!0,M(!0);try{await t()}catch(e){if(H.current=!1,U.current){M(!1);let t=e instanceof Error?e.message:`Unable to start dictation test`;P(`${t}. You can still type in the box to measure words and WPM.`)}}return}let n=ne(),r=n?.SpeechRecognition??n?.webkitSpeechRecognition;if(r)try{let e=new r;e.continuous=!0,e.interimResults=!0,e.lang=navigator.language||`en-US`,e.onresult=e=>{let t=``,n=``;for(let r=e.resultIndex;r<e.results.length;r+=1){let i=e.results[r],a=i[0]?.transcript??``;i.isFinal?t+=a:n+=a}t.trim()&&O(e=>e?`${e.trimEnd()} ${t.trim()}`:t.trim()),A(n)},e.onerror=e=>{let t=e.error||e.message||`unknown error`;P(`Voice test stopped (${t}). You can still test by holding ${W} or typing.`),M(!1),A(``)},e.onend=()=>{M(!1),A(``),I.current=null},I.current=e,M(!0),e.start();return}catch{I.current=null}P(`Ready in sandbox mode — hold ${W} to dictate with Open Flow, or type here to measure words and WPM.`)},[ar,W]),ic=r.useCallback(()=>{Y?nc():rc()},[Y,rc,nc]),ac=r.useCallback(e=>{let t=e.target.value;t.length>0&&L.current===null&&(L.current=Date.now()),O(t),A(``)},[]),oc=r.useCallback(e=>{e.key===`Escape`&&Y&&(e.preventDefault(),nc())},[Y,nc]),sc=r.useCallback(()=>{H.current=!1,B.current!==null&&(window.clearTimeout(B.current),B.current=null),O(``),A(``),eo(0),P(null),L.current=Y?Date.now():null},[Y]),cc=r.useCallback(async()=>{let e=[D,k].filter(Boolean).join(` `).trim();e&&await it(e)&&U.current&&(ro(!0),R.current!==null&&window.clearTimeout(R.current),R.current=window.setTimeout(()=>{U.current&&ro(!1)},1600))},[k,D]),lc=r.useCallback(async e=>{let t=!1;if(sr)t=await sr(e.formattedText,e)!==!1;else{let n=p();n?.transcripts?.copy&&(t=await n.transcripts.copy(e.id).catch(()=>!1)),t||=await it(e.formattedText)}t&&U.current&&(ao(e.id),z.current!==null&&window.clearTimeout(z.current),z.current=window.setTimeout(()=>{U.current&&ao(null)},1600))},[sr]),uc=k?D?`${D.trimEnd()} ${k}`:k:D,X=r.useMemo(()=>le(uc),[uc]),dc=r.useMemo(()=>X===0||N<2?null:Math.round(X/N*60),[X,N]),el=r.useMemo(()=>at(co,lo,es,Y),[lo,co,Y,es]),tl=r.useMemo(()=>d.find(e=>e.id===oo)??null,[oo]),nl=r.useMemo(()=>lt.filter(e=>e.required||J[e.kind]!==void 0),[J]),Z=r.useMemo(()=>lt.filter(e=>e.required).every(e=>J[e.kind]===`granted`),[J]),Q=q.baselineTypingWpm??a,rl=r.useMemo(()=>{if(q.averageWpm<=0||Q<=0)return;let e=q.averageWpm/Q;if(e>=1.2)return`${e.toFixed(1)}× faster`},[Q,q.averageWpm]),il=r.useMemo(()=>q.averageWpm<=0?0:Math.max(12,Math.min(100,Math.round(q.averageWpm/(Q*4)*100))),[Q,q.averageWpm]),al=r.useMemo(()=>{let e=[];return typeof q.dictationCount==`number`&&q.dictationCount>0&&e.push(`${x(q.dictationCount)} ${q.dictationCount===1?`dictation`:`dictations`}`),K.topAppName&&e.push(`Top app: ${K.topAppName}`),e.length>0?e.join(` • `):q.wordsDictated>0?`Lifetime transcribed words`:`Dictate anywhere to start tracking`},[K.topAppName,q.dictationCount,q.wordsDictated]),$=q.dailyStreakDays??0,ol=q.todayWords??0,sl=r.useMemo(()=>Math.max(1,...K.weeklyPoints.map(e=>e.words)),[K.weeklyPoints]),cl=r.useMemo(()=>G.slice(0,Math.max(1,f)),[f,G]),ll=e?.trim()?`Welcome back, ${e.trim()}`:`Welcome back`,ul=!Z||oa;return i.jsxs(`section`,{className:ur?`of-home-root ${ur}`:`of-home-root`,"aria-label":`Open Flow Home`,children:[i.jsx(`style`,{children:nr}),i.jsxs(`div`,{className:`of-home-container`,children:[i.jsxs(`header`,{className:`of-home-hero`,children:[i.jsxs(`div`,{children:[i.jsx(`h1`,{className:`of-home-title`,children:ll}),i.jsxs(`p`,{className:`of-home-subtitle`,children:[i.jsx(`span`,{children:`Hold`}),i.jsx(`kbd`,{className:`of-home-kbd`,"data-testid":`home-keyboard-shortcut`,children:os}),ss?i.jsxs(i.Fragment,{children:[i.jsx(`span`,{children:`or`}),i.jsx(`kbd`,{className:`of-home-kbd of-home-kbd--mouse`,"data-testid":`home-mouse-shortcut`,children:ss})]}):null,cs?i.jsxs(`kbd`,{className:`of-home-kbd of-home-kbd--send`,"data-testid":`home-mouse-send-shortcut`,children:[cs,` · Send`]}):null,i.jsx(`span`,{children:`anywhere to dictate cleanly at speaking speed.`})]})]}),i.jsxs(`div`,{className:`of-home-header-actions`,children:[i.jsxs(`span`,{className:`of-home-notch-pill`,"data-testid":`home-notch-badge`,title:`Transcription Notch: ${ls}`,children:[i.jsx(`span`,{className:`of-home-notch-dot`,"aria-hidden":`true`}),ls]}),i.jsxs(`span`,{className:`of-home-status-pill`,role:`status`,children:[i.jsx(`span`,{className:`of-home-status-dot ${Y?`of-home-status-dot--live`:Z?`of-home-status-dot--ok`:`of-home-status-dot--warn`}`}),Y?`Listening now`:Z?`Ready to dictate`:`Setup incomplete`]}),cr?i.jsx(`button`,{type:`button`,className:`of-home-btn of-home-btn--sm`,onClick:cr,children:`History`}):null,lr?i.jsx(`button`,{type:`button`,className:`of-home-btn of-home-btn--sm`,onClick:lr,children:`Settings`}):null]})]}),i.jsxs(`section`,{className:`of-home-stats-section`,"aria-label":`Dictation statistics`,children:[i.jsxs(`div`,{className:`of-home-stats-grid`,children:[i.jsx(tr,{label:`Average speed`,value:q.averageWpm>0?`${Math.round(q.averageWpm)} WPM`:`—`,badge:rl,badgeTone:`brand`,detail:`vs ${Q} WPM average typing`,icon:i.jsx(tn,{}),footerExtra:q.averageWpm>0?i.jsx(`div`,{className:`of-home-speed-meter`,"aria-hidden":`true`,children:i.jsx(`div`,{className:`of-home-speed-fill`,style:{width:`${il}%`}})}):null}),i.jsx(tr,{label:`Words dictated`,value:x(q.wordsDictated),badge:ol>0?`+${x(ol)} today`:void 0,badgeTone:`success`,detail:al,icon:i.jsx(rn,{})}),i.jsx(tr,{label:`Time saved`,value:de(q.timeSavedSeconds),badge:q.timeSavedSeconds>=3600?`Hours saved`:void 0,badgeTone:`brand`,detail:`Estimated time saved over typing`,icon:i.jsx(nn,{})}),i.jsx(tr,{label:`Sessions & streak`,value:$>0?`${$}d`:`0d`,badge:typeof q.dictationCount==`number`&&q.dictationCount>0?`${x(q.dictationCount)} ${q.dictationCount===1?`session`:`sessions`}`:ol>0?`Active today`:void 0,badgeTone:`warm`,detail:$>0?`${$} consecutive ${$===1?`day`:`days`} in flow`:`Dictate today to start your streak`,icon:i.jsx(an,{})})]}),i.jsxs(`div`,{className:`of-home-cadence-bar`,"aria-label":`7-day dictation activity`,children:[i.jsxs(`div`,{className:`of-home-cadence-copy`,children:[i.jsx(`span`,{className:`of-home-cadence-title`,children:`Last 7 days`}),i.jsx(`span`,{className:`of-home-cadence-sub`,children:K.weeklyWords>0?`${x(K.weeklyWords)} words across the past week`:`Your daily dictation rhythm appears here as you speak`})]}),i.jsx(`div`,{className:`of-home-sparkline`,children:K.weeklyPoints.map(e=>{let t=e.words>0?Math.max(20,Math.round(e.words/sl*100)):12;return i.jsxs(`div`,{className:`of-home-spark-day${e.isToday?` is-today`:``}${e.words===0?` is-empty`:``}`,title:`${e.label}: ${x(e.words)} words (${e.count} ${e.count===1?`dictation`:`dictations`})`,children:[i.jsx(`div`,{className:`of-home-spark-track`,children:i.jsx(`div`,{className:`of-home-spark-fill`,style:{height:`${t}%`}})}),i.jsx(`span`,{className:`of-home-spark-label`,children:e.label})]},e.dayKey)})})]})]}),i.jsxs(`section`,{className:`of-home-card`,"aria-label":`Quick test dictation`,children:[i.jsxs(`div`,{className:`of-home-card-header`,children:[i.jsxs(`div`,{children:[i.jsxs(`div`,{className:`of-home-card-title-row`,children:[i.jsxs(`h2`,{className:`of-home-card-title`,children:[i.jsx(dt,{size:17}),`Quick voice test`]}),E?i.jsx(`span`,{className:`of-home-engine-chip`,children:E.styleLabel?`${E.providerLabel} • ${E.styleLabel}`:E.providerLabel}):null]}),i.jsxs(`p`,{className:`of-home-card-desc`,children:[`Focus the box and hold `,i.jsx(`strong`,{children:W}),`, or click`,` `,i.jsx(`strong`,{children:`Start test`}),` to verify your microphone and transcription.`]})]}),i.jsxs(`button`,{type:`button`,className:`of-home-btn ${Y?`of-home-btn--recording`:`of-home-btn--primary`}`,onClick:ic,children:[Y?i.jsx(en,{size:14}):i.jsx(dt,{size:15}),Y?`Stop test`:`Start test`]})]}),i.jsxs(`div`,{className:`of-home-voice-stage${Y?` is-listening`:``}`,children:[i.jsxs(`div`,{className:`of-home-wave-row`,children:[i.jsx(`div`,{className:`of-home-waveform`,"aria-hidden":`true`,children:el.map((e,t)=>i.jsx(`span`,{className:`of-home-wave-bar`,style:{height:`${Math.round(e*100)}%`}},t))}),Y?i.jsxs(`span`,{className:`of-home-listening-pill`,children:[i.jsx(`span`,{className:`of-home-pulse-dot`}),`Listening • `,et(N)]}):ua?i.jsx(`span`,{className:`of-home-idle-pill`,children:`Transcribing…`}):i.jsx(`span`,{className:`of-home-idle-pill`,children:`Mic ready`})]}),i.jsxs(`div`,{className:`of-home-prompts-row`,children:[i.jsx(`span`,{className:`of-home-prompts-label`,children:`Try saying:`}),d.map(e=>{let t=oo===e.id;return i.jsx(`button`,{type:`button`,className:`of-home-chip-btn${t?` is-selected`:``}`,onClick:()=>so(t=>t===e.id?null:e.id),children:e.label},e.id)})]}),tl?i.jsxs(`div`,{className:`of-home-prompt-preview`,children:[i.jsxs(`span`,{children:[`Read aloud:`,` `,i.jsxs(`span`,{className:`of-home-prompt-quote`,children:[`“`,tl.sample,`”`]})]}),i.jsx(`button`,{type:`button`,className:`of-home-btn of-home-btn--sm`,onClick:()=>so(null),children:`Hide`})]}):null,i.jsx(`textarea`,{ref:ns,className:`of-home-textarea ${Y?`of-home-textarea--active`:``}`,value:uc,onChange:ac,onKeyDown:oc,onFocus:()=>{V.current=!0},onBlur:()=>{V.current=!1},placeholder:`Click here and hold ${W} to test dictating a quick sentence...`,"aria-label":`Test dictation input`,"aria-live":`polite`}),to?i.jsx(`div`,{className:`of-home-feedback`,role:`status`,children:to}):null]}),i.jsxs(`div`,{className:`of-home-test-footer`,children:[i.jsxs(`div`,{className:`of-home-test-metrics`,children:[i.jsxs(`span`,{children:[x(X),` `,X===1?`word`:`words`]}),dc===null?null:i.jsxs(`span`,{children:[dc,` WPM`]})]}),i.jsxs(`div`,{className:`of-home-test-actions`,children:[i.jsxs(`button`,{type:`button`,className:`of-home-btn of-home-btn--sm`,onClick:cc,disabled:X===0,children:[no?i.jsx(un,{}):i.jsx(ln,{}),no?`Copied`:`Copy`]}),i.jsx(`button`,{type:`button`,className:`of-home-btn of-home-btn--sm`,onClick:sc,disabled:!uc&&N===0&&!to,children:`Clear`})]})]})]}),i.jsxs(`section`,{className:`of-home-card`,"aria-label":`Recent activity`,children:[i.jsxs(`div`,{className:`of-home-card-header`,children:[i.jsxs(`div`,{children:[i.jsxs(`div`,{className:`of-home-card-title-row`,children:[i.jsxs(`h2`,{className:`of-home-card-title`,children:[i.jsx(on,{size:17}),`Recent activity`]}),G.length>0?i.jsxs(`span`,{className:`of-home-engine-chip`,children:[x(G.length),` recent`]}):null]}),i.jsx(`p`,{className:`of-home-card-desc`,children:`Your latest voice transcriptions with app context, speed, and quick copy.`})]}),i.jsxs(`div`,{className:`of-home-test-actions`,children:[i.jsxs(`button`,{type:`button`,className:`of-home-btn of-home-btn--sm`,onClick:ec,disabled:na,children:[i.jsx(cn,{}),na?`Refreshing...`:`Refresh`]}),cr?i.jsxs(`button`,{type:`button`,className:`of-home-btn of-home-btn--sm`,onClick:cr,children:[`View all`,i.jsx(er,{})]}):null]})]}),cl.length===0?i.jsxs(`div`,{className:`of-home-empty`,children:[i.jsx(`p`,{className:`of-home-empty-title`,children:`No recent dictations yet`}),i.jsxs(`p`,{className:`of-home-empty-desc`,children:[`Hold `,i.jsx(`kbd`,{className:`of-home-kbd`,children:W}),` in any app or try the quick voice test above to see your activity here.`]})]}):i.jsx(`div`,{className:`of-home-activity-list`,children:cl.map(e=>{let t=io===e.id,n=nt(e.durationMs);return i.jsxs(`article`,{className:`of-home-activity-item`,children:[i.jsxs(`div`,{className:`of-home-activity-main`,children:[i.jsx(`p`,{className:`of-home-activity-text`,children:e.formattedText}),i.jsxs(`div`,{className:`of-home-activity-meta`,children:[e.appName?i.jsx(`span`,{className:`of-home-activity-app`,children:e.appName}):null,e.hasCleanupChanges?i.jsxs(`span`,{className:`of-home-activity-cleaned`,children:[i.jsx(dn,{size:11}),`Cleaned`]}):null,e.error?i.jsx(`span`,{className:`of-home-activity-error`,children:`Issue`}):null,i.jsxs(`span`,{children:[x(e.wordCount),` `,e.wordCount===1?`word`:`words`]}),e.wpm>0?i.jsxs(`span`,{children:[`• `,Math.round(e.wpm),` WPM`]}):null,n?i.jsxs(`span`,{children:[`• `,n]}):null,e.createdAt>0?i.jsxs(`span`,{children:[`• `,tt(e.createdAt)]}):null]})]}),i.jsxs(`button`,{type:`button`,className:`of-home-btn of-home-btn--sm`,onClick:()=>void lc(e),"aria-label":`Copy transcript ${e.id}`,children:[t?i.jsx(un,{}):i.jsx(ln,{}),t?`Copied`:`Copy`]})]},e.id)})})]}),i.jsxs(`section`,{className:`of-home-card`,"aria-label":`Permission status`,children:[i.jsxs(`div`,{className:`of-home-card-header`,children:[i.jsxs(`div`,{children:[i.jsxs(`div`,{className:`of-home-card-title-row`,children:[i.jsxs(`h2`,{className:`of-home-card-title`,children:[i.jsx(sn,{size:17}),`Permissions`]}),Z?i.jsx(`span`,{className:`of-home-badge of-home-badge--success`,children:`All ready`}):null]}),i.jsx(`p`,{className:`of-home-card-desc`,children:Z?`All required system permissions are enabled.`:`Grant the required permissions below so Open Flow can hear you and insert text.`})]}),i.jsxs(`div`,{className:`of-home-test-actions`,children:[Z?i.jsx(`button`,{type:`button`,className:`of-home-btn of-home-btn--sm`,onClick:()=>sa(e=>!e),children:oa?`Hide details`:`Details`}):null,i.jsxs(`button`,{type:`button`,className:`of-home-btn of-home-btn--sm`,onClick:ds,disabled:ea,children:[i.jsx(cn,{}),ea?`Checking...`:`Re-check`]})]})]}),ul?i.jsx(`div`,{className:`of-home-perm-list`,children:nl.map(e=>{let t=J[e.kind]??`unknown`,n=ut(t),r=t===`granted`,a=ia===e.kind,o=t===`denied`||t===`restricted`||e.kind!==`microphone`?`Open Settings`:`Grant Access`;return i.jsxs(`div`,{className:`of-home-perm-row`,children:[i.jsxs(`div`,{className:`of-home-perm-info`,children:[i.jsxs(`div`,{className:`of-home-perm-title-row`,children:[i.jsx(`span`,{className:`of-home-perm-title`,children:e.title}),e.required?null:i.jsx(`span`,{className:`of-home-perm-optional`,children:`Optional`}),i.jsx(`span`,{className:`of-home-badge of-home-badge--${n.tone}`,children:n.label})]}),i.jsx(`p`,{className:`of-home-perm-desc`,children:e.description})]}),r?null:i.jsx(`div`,{className:`of-home-perm-actions`,children:i.jsx(`button`,{type:`button`,className:`of-home-btn of-home-btn--sm of-home-btn--primary`,onClick:()=>void tc(e.kind,t),disabled:a,children:a?`Opening...`:o})})]},e.kind)})}):null]})]})]})};export{C as HomeView,C as default};