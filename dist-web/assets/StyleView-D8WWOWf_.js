import{a as e,i as t,o as n,r,t as i}from"./index-CwAgZ2Ch.js";var a=n(e(),1),o=i(),s=`open-flow:style-profiles:v1`,c=`open-flow:style-auto-switch:v1`,l=500,u=80,d=[{id:`personal`,label:`Personal Message`,shortLabel:`Personal`,tagline:`Texts & chats`,description:`Warm and natural for personal chats.`,defaultApps:[`Messages`,`WhatsApp`,`Telegram`,`Signal`,`iMessage`],defaultBundleIds:[`com.apple.MobileSMS`,`net.whatsapp.WhatsApp`,`ru.keepcoder.Telegram`],defaultUrlPatterns:[`web.whatsapp.com`,`web.telegram.org`],sampleInput:`uh hey are you still free for dinner tonight around seven thirty maybe we can grab tacos`},{id:`work`,label:`Work`,shortLabel:`Work`,tagline:`Slack & team docs`,description:`Clear, short updates for work chat and docs.`,defaultApps:[`Slack`,`Microsoft Teams`,`Discord`,`Notion`,`Linear`],defaultBundleIds:[`com.tinyspeck.slackmacgap`,`com.microsoft.teams2`,`notion.id`],defaultUrlPatterns:[`app.slack.com`,`linear.app`,`notion.so`],sampleInput:`hey team um quick update i finished the auth refactor and pushed the pr ready for review whenever someone has ten minutes`},{id:`email`,label:`Email`,shortLabel:`Email`,tagline:`Mail & inbox`,description:`Polite emails with greeting and sign-off.`,defaultApps:[`Mail`,`Gmail`,`Superhuman`,`Outlook`,`Spark`],defaultBundleIds:[`com.apple.mail`,`com.microsoft.Outlook`,`com.superhuman.Electron`],defaultUrlPatterns:[`mail.google.com`,`outlook.office.com`],sampleInput:`hi sarah thanks so much for sending over the proposal looks great overall let us schedule a quick call thursday afternoon to finalize next steps`},{id:`orders`,label:`Orders`,shortLabel:`Orders`,tagline:`Lists & shopping`,description:`Short itemized lists for orders and notes.`,defaultApps:[`Amazon`,`DoorDash`,`Uber Eats`,`Instacart`,`Shopify`],defaultBundleIds:[`com.amazon.Amazon`,`com.doordash.DoorDash`],defaultUrlPatterns:[`amazon.com`,`doordash.com`,`ubereats.com`,`instacart.com`],sampleInput:`um two iced oat lattes light ice no sugar and uh one blueberry muffin please leave it at the front porch and ring the bell`},{id:`ai`,label:`AIs`,shortLabel:`AIs`,tagline:`AI prompts & code`,description:`Clean prompts that keep code words intact.`,defaultApps:[`ChatGPT`,`Claude`,`Cursor`,`Perplexity`,`Gemini`],defaultBundleIds:[`com.openai.chat`,`com.anthropic.claudefordesktop`,`com.todesktop.230313mzl4w4u92`],defaultUrlPatterns:[`chatgpt.com`,`claude.ai`,`perplexity.ai`,`gemini.google.com`],sampleInput:`uh write a typescript function that debounces async search requests cancels stale abort controllers and returns typed results`}],f=[{id:`casual`,label:`Casual`,summary:`Friendly and relaxed.`},{id:`natural`,label:`Natural`,summary:`Clean punctuation, your natural voice.`},{id:`concise`,label:`Concise`,summary:`Short and straight to the point.`},{id:`formal`,label:`Formal`,summary:`Polished and professional.`},{id:`email`,label:`Email`,summary:`Greeting, body, and sign-off.`},{id:`technical`,label:`Technical`,summary:`Keeps technical terms exact.`},{id:`code`,label:`Code`,summary:`Formatted like a code comment.`}],p=new Set(f.map(e=>e.id)),m=new Set([`casual`,`neutral`,`formal`]),h=new Set([`brief`,`balanced`,`detailed`]),g=17356896e5;function _(e,t){let n=d.find(t=>t.id===e)??d[0];return{id:`style-${e}`,category:e,name:n.label,description:n.description,tone:t.tone,formality:t.formality,lengthPreference:t.lengthPreference,systemPrompt:t.systemPrompt,exampleInput:n.sampleInput,formattingRules:{...t.formattingRules},appBundleIds:[...n.defaultBundleIds],appNames:[...n.defaultApps],urlPatterns:[...n.defaultUrlPatterns],enabled:!0,isDefault:e===`personal`,priority:t.priority,createdAt:g,updatedAt:g}}var v={personal:_(`personal`,{tone:`casual`,formality:`casual`,lengthPreference:`balanced`,systemPrompt:``,priority:1,formattingRules:{removeFillerWords:!0,autoPunctuation:!0,autoCapitalization:!0,smartFormatting:!0,preserveTechnicalTerms:!1,useBulletPoints:!1,includeGreeting:!1,includeSignOff:!1}}),work:_(`work`,{tone:`concise`,formality:`neutral`,lengthPreference:`brief`,systemPrompt:``,priority:2,formattingRules:{removeFillerWords:!0,autoPunctuation:!0,autoCapitalization:!0,smartFormatting:!0,preserveTechnicalTerms:!0,useBulletPoints:!1,includeGreeting:!1,includeSignOff:!1}}),email:_(`email`,{tone:`email`,formality:`formal`,lengthPreference:`balanced`,systemPrompt:``,priority:3,formattingRules:{removeFillerWords:!0,autoPunctuation:!0,autoCapitalization:!0,smartFormatting:!0,preserveTechnicalTerms:!1,useBulletPoints:!1,includeGreeting:!0,includeSignOff:!0}}),orders:_(`orders`,{tone:`concise`,formality:`neutral`,lengthPreference:`brief`,systemPrompt:``,priority:4,formattingRules:{removeFillerWords:!0,autoPunctuation:!0,autoCapitalization:!0,smartFormatting:!0,preserveTechnicalTerms:!1,useBulletPoints:!0,includeGreeting:!1,includeSignOff:!1}}),ai:_(`ai`,{tone:`technical`,formality:`neutral`,lengthPreference:`detailed`,systemPrompt:``,priority:5,formattingRules:{removeFillerWords:!0,autoPunctuation:!0,autoCapitalization:!0,smartFormatting:!0,preserveTechnicalTerms:!0,useBulletPoints:!0,includeGreeting:!1,includeSignOff:!1}})};function y(e){return typeof e==`object`&&!!e&&!Array.isArray(e)}function b(e){return{...e,formattingRules:{...e.formattingRules},appBundleIds:[...e.appBundleIds],appNames:[...e.appNames],urlPatterns:e.urlPatterns?[...e.urlPatterns]:void 0}}function x(){return{personal:b(v.personal),work:b(v.work),email:b(v.email),orders:b(v.orders),ai:b(v.ai)}}function S(e,t){if(!Array.isArray(e))return[...t];let n=new Set,r=[];for(let t of e){if(typeof t!=`string`)continue;let e=t.trim();if(!e)continue;let i=e.toLowerCase();n.has(i)||(n.add(i),r.push(e.slice(0,u)))}return r}function C(e,t){return y(e)?{removeFillerWords:typeof e.removeFillerWords==`boolean`?e.removeFillerWords:t.removeFillerWords,autoPunctuation:typeof e.autoPunctuation==`boolean`?e.autoPunctuation:t.autoPunctuation,autoCapitalization:typeof e.autoCapitalization==`boolean`?e.autoCapitalization:t.autoCapitalization,smartFormatting:typeof e.smartFormatting==`boolean`?e.smartFormatting:t.smartFormatting,preserveTechnicalTerms:typeof e.preserveTechnicalTerms==`boolean`?e.preserveTechnicalTerms:t.preserveTechnicalTerms,useBulletPoints:typeof e.useBulletPoints==`boolean`?e.useBulletPoints:t.useBulletPoints,includeGreeting:typeof e.includeGreeting==`boolean`?e.includeGreeting:t.includeGreeting,includeSignOff:typeof e.includeSignOff==`boolean`?e.includeSignOff:t.includeSignOff}:{...t}}function w(e,t,n){if(!y(t))return b(n);let r=typeof t.tone==`string`&&p.has(t.tone)?t.tone:n.tone,i=typeof t.formality==`string`&&m.has(t.formality)?t.formality:n.formality,a=typeof t.lengthPreference==`string`&&h.has(t.lengthPreference)?t.lengthPreference:n.lengthPreference;return{id:typeof t.id==`string`&&t.id.trim()?t.id:n.id,category:e,name:typeof t.name==`string`&&t.name.trim()?t.name:n.name,description:typeof t.description==`string`&&t.description.trim()?t.description:n.description,tone:r,formality:i,lengthPreference:a,systemPrompt:typeof t.systemPrompt==`string`?t.systemPrompt.slice(0,l):n.systemPrompt,exampleInput:typeof t.exampleInput==`string`?t.exampleInput:n.exampleInput,exampleOutput:typeof t.exampleOutput==`string`?t.exampleOutput:n.exampleOutput,formattingRules:C(t.formattingRules,n.formattingRules),appBundleIds:S(t.appBundleIds,n.appBundleIds),appNames:S(t.appNames,n.appNames),urlPatterns:S(t.urlPatterns,n.urlPatterns??[]),enabled:typeof t.enabled==`boolean`?t.enabled:n.enabled,isDefault:typeof t.isDefault==`boolean`?t.isDefault:n.isDefault,priority:typeof t.priority==`number`&&Number.isFinite(t.priority)?t.priority:n.priority,createdAt:typeof t.createdAt==`number`&&Number.isFinite(t.createdAt)?t.createdAt:n.createdAt,updatedAt:typeof t.updatedAt==`number`&&Number.isFinite(t.updatedAt)?t.updatedAt:n.updatedAt}}function T(e,n){let r=x();for(let i of t){let t=e[i]??v[i],a=n?.[i];r[i]=a?w(i,a,t):b(t)}return r}function E(){let e=x();try{if(typeof window>`u`||!window.localStorage)return e;let n=window.localStorage.getItem(s);if(!n)return e;let r=JSON.parse(n);if(!y(r))return e;let i=x();for(let n of t)r[n]!==void 0&&(i[n]=w(n,r[n],e[n]));return i}catch{return e}}function D(e){try{if(typeof window>`u`||!window.localStorage)return;window.localStorage.setItem(s,JSON.stringify(e))}catch{}}function O(e){try{if(typeof window>`u`||!window.localStorage)return;window.localStorage.setItem(c,e?`true`:`false`)}catch{}}function k(){if(typeof window>`u`)return;let e=window;return e.openflow??e.openFlow}function A(e,t,n){if(!e)return e;if(!t)return e.toLowerCase();let r=e.trim(),i=r.charAt(0).toUpperCase()+r.slice(1);return i=i.replace(/\bi\b/g,`I`),n&&(i=i.replace(/\btypescript\b/gi,`TypeScript`).replace(/\babort controllers\b/gi,`AbortController instances`).replace(/\bpr\b/gi,`PR`)),i}function j(e,t){let n=(t??e.exampleInput??``).trim();if(!n)return`Enter or speak a sample sentence to preview how this style formats your speech.`;let r=e.formattingRules,i=r.removeFillerWords?n.replace(/\b(uh+|um+|er+|ah+)\b[\s,]*/gi,``).replace(/\s{2,}/g,` `).trim():n;if(i=i.replace(/\s+/g,` `).trim(),r.smartFormatting&&(i=i.replace(/\bseven thirty\b/gi,`7:30`).replace(/\bten minutes\b/gi,`10 minutes`).replace(/\bthursday afternoon\b/gi,`Thursday afternoon`).replace(/\btwo\b/gi,`2`).replace(/\bone\b/gi,`1`)),r.preserveTechnicalTerms&&(i=i.replace(/\btypescript\b/gi,`TypeScript`).replace(/\babort controllers\b/gi,`AbortController`).replace(/\bpr\b/gi,`PR`)),e.tone===`code`){let e=A(i,!0,!0);return r.autoPunctuation?`// ${e}.`:`// ${e}`}if(e.category===`orders`&&r.useBulletPoints){let e=i.split(/\s+and\s+|\s+please\s+/i).map(e=>e.trim()).filter(Boolean);if(e.length>1)return e.map(e=>{let t=A(e,r.autoCapitalization,!!r.preserveTechnicalTerms);return r.autoPunctuation?`- ${t}.`:`- ${t}`}).join(`
`)}if(e.category===`ai`&&r.useBulletPoints){let e=i.split(/\bthat\b|\band\b/i).map(e=>e.trim()).filter(Boolean);if(e.length>=3)return`${A(e[0],r.autoCapitalization,!!r.preserveTechnicalTerms)}:
${e.slice(1).map(e=>{let t=A(e,r.autoCapitalization,!!r.preserveTechnicalTerms);return r.autoPunctuation?`- ${t}.`:`- ${t}`}).join(`
`)}`}e.formality===`formal`||e.tone===`formal`?i=i.replace(/^hey team\b/i,`Hello team,`).replace(/^hey\b/i,`Hello,`).replace(/^hi sarah\b/i,`Dear Sarah,`).replace(/\bgrab tacos\b/gi,`meet for dinner`).replace(/\blooks great overall\b/gi,`It looks great overall.`).replace(/\bready for review\b/gi,`and it is ready for review`):e.lengthPreference===`brief`||e.tone===`concise`?i=i.replace(/^hey team\s*(quick update)?\s*/i,``).replace(/\bwhenever someone has 10 minutes\b/gi,`when available`).replace(/\bplease\b/gi,``).replace(/\s{2,}/g,` `).trim():e.formality===`casual`&&e.tone===`casual`&&(i=i.replace(/\bhello\b/gi,`hey`));let a=A(i,r.autoCapitalization,!!r.preserveTechnicalTerms);if(r.autoPunctuation?(a=a.replace(/^((?:hi|hello|dear)\s+[a-z]+)/i,`$1,`),/[.!?]$/.test(a)||(a=`${a}.`)):a=a.replace(/[.]+$/g,``),r.includeGreeting||r.includeSignOff||e.tone===`email`){let t=a.match(/^((?:hi|hello|dear|hey)[^,\n]*),?\s*(.*)$/i),n=r.includeGreeting?`Hi there,`:``,i=a;t&&(n=`${t[1].trim()},`,i=A(t[2]||a,r.autoCapitalization,!!r.preserveTechnicalTerms),r.autoPunctuation&&!/[.!?]$/.test(i)&&(i=`${i}.`));let o=[];(r.includeGreeting||e.tone===`email`)&&o.push(n||`Hi there,`),o.push(i),(r.includeSignOff||e.tone===`email`)&&o.push(`Best,`),a=o.join(`

`)}if(e.systemPrompt.trim()){let t=e.systemPrompt.trim().slice(0,72);a=`${a}

[Prompt rule: ${t}${e.systemPrompt.trim().length>72?`…`:``}]`}return a}function M({activeCategory:e,initialCategory:t=`personal`,onCategoryChange:n,profiles:i,initialProfiles:s,autoSwitchByApp:u,onAutoSwitchChange:p,onChange:m,onSave:h,className:g}={}){let _=a.useId(),[S,C]=a.useState(t),w=e??S,[A,M]=a.useState(()=>s?T(x(),s):E()),P=a.useMemo(()=>i?T(A,i):A,[i,A]),[F,I]=a.useState(()=>function(){try{return typeof window>`u`||!window.localStorage||window.localStorage.getItem(c)!==`false`}catch{return!0}}()),L=u??F,[R,z]=a.useState(``),B=P[w],V=d.find(e=>e.id===w)??d[0];a.useEffect(()=>{let e=k();if(!e?.settings?.get)return;let t=!1;return Promise.resolve(e.settings.get()).then(e=>{!t&&y(e)&&y(e.styles)&&typeof e.styles.autoSwitchByApp==`boolean`&&I(e.styles.autoSwitchByApp)}).catch(()=>void 0),()=>{t=!0}},[]);let H=a.useCallback((e,t)=>{i||(M(e),D(e)),m?.(e),h?.(e);let n=k();n?.styles?.update?Promise.resolve(n.styles.update(t)).catch(()=>void 0):n?.invoke&&Promise.resolve(n.invoke(r.STYLE_UPDATE,t)).catch(()=>void 0),z(`Saved ✓`),window.setTimeout(()=>z(``),1400)},[i,m,h]),U=a.useCallback(e=>{let t={...e(B),updatedAt:Date.now()},n={...P,[w]:t};H(n,t)},[w,B,H,P]),W=a.useCallback(t=>{e||C(t),n?.(t);let r=k();r?.styles?.setActive&&Promise.resolve(r.styles.setActive(t)).catch(()=>void 0)},[e,n]),G=a.useCallback(()=>{let e=!L;u===void 0&&(I(e),O(e)),p?.(e);let t=k();if(t?.settings?.update){let n={styles:{autoSwitchByApp:e},formatting:{autoSwitchStyleByApp:e}};Promise.resolve(t.settings.update(n)).catch(()=>void 0)}},[L,u,p]),K=a.useMemo(()=>j(B),[B]);return o.jsxs(`div`,{className:`akai-style-root${g?` ${g}`:``}`,children:[o.jsx(`style`,{children:N}),o.jsxs(`header`,{className:`akai-style-header`,children:[o.jsxs(`div`,{children:[o.jsx(`h2`,{className:`akai-style-title`,children:`Style`}),o.jsx(`p`,{className:`akai-style-subtitle`,children:`Pick how Open Flow shapes your words in each kind of app.`})]}),o.jsxs(`div`,{className:`akai-style-header-right`,children:[R?o.jsx(`span`,{className:`akai-style-saved`,children:R}):null,o.jsxs(`div`,{className:`akai-style-auto-wrap`,children:[o.jsx(`button`,{type:`button`,role:`switch`,"aria-label":`Auto-switch style by app`,"aria-checked":L,className:`akai-style-switch${L?` is-on`:``}`,onClick:G,children:o.jsx(`span`,{className:`akai-style-switch-thumb`})}),o.jsx(`span`,{className:`akai-style-auto-label`,children:`Auto-switch by app`})]})]})]}),o.jsx(`div`,{className:`akai-style-tabs`,role:`tablist`,"aria-label":`Writing style categories`,children:d.map(e=>{let t=e.id===w;return o.jsxs(`button`,{type:`button`,role:`tab`,"aria-selected":t,className:`akai-style-tab${t?` is-active`:``}`,onClick:()=>W(e.id),children:[o.jsx(`span`,{className:`akai-style-tab-name`,children:e.shortLabel}),o.jsx(`span`,{className:`akai-style-tab-sub`,children:e.tagline})]},e.id)})}),o.jsxs(`section`,{className:`akai-style-card`,"aria-label":`${V.label} style settings`,children:[o.jsxs(`div`,{className:`akai-style-card-top`,children:[o.jsxs(`div`,{children:[o.jsx(`h3`,{className:`akai-style-card-title`,children:V.label}),o.jsx(`p`,{className:`akai-style-card-desc`,children:V.description})]}),o.jsx(`button`,{type:`button`,className:`akai-style-reset-btn`,onClick:()=>U(()=>b(v[w])),children:`Reset`})]}),o.jsxs(`div`,{className:`akai-style-section`,children:[o.jsx(`span`,{className:`akai-style-label`,children:`Tone`}),o.jsx(`div`,{className:`akai-style-pills`,role:`radiogroup`,"aria-label":`Tone`,children:f.map(e=>{let t=B.tone===e.id;return o.jsx(`button`,{type:`button`,role:`radio`,"aria-checked":t,className:`akai-style-pill${t?` is-selected`:``}`,onClick:()=>U(t=>({...t,tone:e.id,formality:e.id===`formal`||e.id===`email`?`formal`:e.id===`casual`?`casual`:`neutral`})),children:e.label},e.id)})})]}),o.jsx(`div`,{className:`akai-style-rules`,children:[{key:`removeFillerWords`,label:`Remove "um" & "uh"`},{key:`autoPunctuation`,label:`Auto punctuation`},{key:`useBulletPoints`,label:`Use bullet points`},{key:`includeGreeting`,label:`Add greeting & sign-off`}].map(e=>{let t=e.key===`includeGreeting`?!!(B.formattingRules.includeGreeting||B.formattingRules.includeSignOff):!!B.formattingRules[e.key];return o.jsxs(`div`,{className:`akai-style-rule-row`,children:[o.jsx(`span`,{children:e.label}),o.jsx(`button`,{type:`button`,role:`switch`,"aria-label":e.label,"aria-checked":t,className:`akai-style-switch${t?` is-on`:``}`,onClick:()=>U(n=>({...n,formattingRules:{...n.formattingRules,...e.key===`includeGreeting`?{includeGreeting:!t,includeSignOff:!t}:{[e.key]:!t}}})),children:o.jsx(`span`,{className:`akai-style-switch-thumb`})})]},e.key)})}),o.jsxs(`div`,{className:`akai-style-preview-grid`,children:[o.jsxs(`div`,{className:`akai-style-preview-box`,children:[o.jsx(`span`,{className:`akai-style-preview-label`,children:`If you say`}),o.jsxs(`p`,{className:`akai-style-preview-raw`,children:[`“`,B.exampleInput||V.sampleInput,`”`]})]}),o.jsxs(`div`,{className:`akai-style-preview-box is-after`,children:[o.jsx(`span`,{className:`akai-style-preview-label is-mint`,children:`Open Flow types`}),o.jsx(`pre`,{className:`akai-style-preview-out`,children:K})]})]}),o.jsxs(`details`,{className:`akai-style-advanced`,children:[o.jsx(`summary`,{children:`Advanced: apps & custom rule`}),o.jsxs(`div`,{className:`akai-style-adv-body`,children:[o.jsxs(`div`,{className:`akai-style-apps-line`,children:[o.jsx(`span`,{className:`akai-style-label`,children:`Apps using this style:`}),o.jsx(`span`,{className:`akai-style-apps-text`,children:B.appNames.join(`, `)||`None`})]}),o.jsx(`label`,{htmlFor:_,className:`akai-style-adv-label`,children:`Extra instruction (optional)`}),o.jsx(`input`,{id:_,type:`text`,className:`akai-style-input`,placeholder:`e.g. Keep sentences short and friendly`,value:B.systemPrompt,onChange:e=>U(t=>({...t,systemPrompt:e.target.value.slice(0,l)}))})]})]})]})]})}var N=`
.akai-style-root {
  display: flex;
  flex-direction: column;
  gap: 18px;
  color: #f4f4f2;
  font-family: 'Geist', -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
}

.akai-style-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.akai-style-title {
  margin: 0;
  font-size: 22px;
  font-weight: 500;
  letter-spacing: -0.025em;
  color: #ffffff;
}

.akai-style-subtitle {
  margin: 4px 0 0;
  font-size: 13.5px;
  color: rgba(244, 244, 242, 0.58);
}

.akai-style-header-right {
  display: inline-flex;
  align-items: center;
  gap: 12px;
}

.akai-style-saved {
  font-size: 12px;
  color: #2ce890;
  font-weight: 500;
}

.akai-style-auto-wrap {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  padding: 6px 12px;
  border-radius: 999px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.akai-style-auto-label {
  font-size: 12.5px;
  color: rgba(244, 244, 242, 0.8);
}

.akai-style-tabs {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
}

@media (max-width: 720px) {
  .akai-style-tabs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.akai-style-tab {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 12px 13px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: #141413;
  color: rgba(244, 244, 242, 0.72);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.akai-style-tab:hover {
  border-color: rgba(255, 255, 255, 0.2);
}

.akai-style-tab.is-active {
  border-color: rgba(194, 234, 224, 0.55);
  background: rgba(194, 234, 224, 0.1);
  color: #ffffff;
}

.akai-style-tab-name {
  font-size: 13.5px;
  font-weight: 600;
}

.akai-style-tab-sub {
  font-size: 11.5px;
  color: rgba(244, 244, 242, 0.48);
}

.akai-style-tab.is-active .akai-style-tab-sub {
  color: #c2eae0;
}

.akai-style-card {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 20px;
  border-radius: 16px;
  background: #141413;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.akai-style-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.akai-style-card-title {
  margin: 0;
  font-size: 17px;
  font-weight: 550;
  color: #ffffff;
}

.akai-style-card-desc {
  margin: 3px 0 0;
  font-size: 13px;
  color: rgba(244, 244, 242, 0.56);
}

.akai-style-reset-btn {
  height: 30px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: transparent;
  color: rgba(244, 244, 242, 0.6);
  font-size: 12px;
  cursor: pointer;
}

.akai-style-reset-btn:hover {
  color: #ffffff;
  border-color: rgba(255, 255, 255, 0.25);
}

.akai-style-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.akai-style-label {
  font-size: 11.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: rgba(244, 244, 242, 0.5);
}

.akai-style-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.akai-style-pill {
  height: 32px;
  padding: 0 13px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #090802;
  color: rgba(244, 244, 242, 0.72);
  font-size: 13px;
  cursor: pointer;
}

.akai-style-pill.is-selected {
  background: #c2eae0;
  border-color: #c2eae0;
  color: #090802;
  font-weight: 600;
}

.akai-style-rules {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 640px) {
  .akai-style-rules {
    grid-template-columns: minmax(0, 1fr);
  }
}

.akai-style-rule-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 11px 13px;
  border-radius: 10px;
  background: #090802;
  border: 1px solid rgba(255, 255, 255, 0.07);
  font-size: 13.5px;
}

.akai-style-switch {
  position: relative;
  width: 38px;
  height: 22px;
  padding: 0;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(255, 255, 255, 0.08);
  cursor: pointer;
  flex-shrink: 0;
}

.akai-style-switch.is-on {
  background: #c2eae0;
  border-color: #c2eae0;
}

.akai-style-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 999px;
  background: #ffffff;
  transition: transform 0.15s ease;
}

.akai-style-switch.is-on .akai-style-switch-thumb {
  transform: translateX(16px);
  background: #090802;
}

.akai-style-preview-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 720px) {
  .akai-style-preview-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.akai-style-preview-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  border-radius: 12px;
  background: #090802;
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.akai-style-preview-box.is-after {
  border-color: rgba(194, 234, 224, 0.3);
}

.akai-style-preview-label {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: rgba(244, 244, 242, 0.45);
}

.akai-style-preview-label.is-mint {
  color: #c2eae0;
}

.akai-style-preview-raw {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.5;
  color: rgba(244, 244, 242, 0.65);
}

.akai-style-preview-out {
  margin: 0;
  font-family: inherit;
  font-size: 13.5px;
  line-height: 1.55;
  color: #ffffff;
  white-space: pre-wrap;
}

.akai-style-advanced {
  padding: 10px 14px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.025);
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.akai-style-advanced summary {
  font-size: 12.5px;
  color: rgba(244, 244, 242, 0.52);
  cursor: pointer;
}

.akai-style-adv-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 12px;
}

.akai-style-apps-line {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 12.5px;
}

.akai-style-apps-text {
  color: rgba(244, 244, 242, 0.78);
}

.akai-style-adv-label {
  font-size: 12px;
  color: rgba(244, 244, 242, 0.6);
}

.akai-style-input {
  height: 36px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: #090802;
  color: #ffffff;
  font-size: 13px;
  outline: none;
}

.akai-style-input:focus {
  border-color: #c2eae0;
}
`;export{M as StyleView,M as default};