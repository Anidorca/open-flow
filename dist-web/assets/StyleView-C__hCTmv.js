import{a as e,c as t,o as n,s as r,t as i}from"./index-B_Uw4oQW.js";var a=t(r(),1),o=i(),s=`open-flow:style-profiles:v1`,ee=`open-flow:style-auto-switch:v1`,c=500,l=80,u=[{id:`personal`,label:`Personal Message`,shortLabel:`Personal`,tagline:`Texts, DMs & chats`,description:`Warm, conversational phrasing that sounds natural in personal chats.`,defaultApps:[`Messages`,`WhatsApp`,`Telegram`,`Signal`,`iMessage`],defaultBundleIds:[`com.apple.MobileSMS`,`net.whatsapp.WhatsApp`,`ru.keepcoder.Telegram`],defaultUrlPatterns:[`web.whatsapp.com`,`web.telegram.org`],sampleInput:`uh hey are you still free for dinner tonight around seven thirty maybe we can grab tacos`},{id:`work`,label:`Work`,shortLabel:`Work`,tagline:`Team chat & docs`,description:`Clear, collaborative updates tailored for Slack, Teams, and workspace docs.`,defaultApps:[`Slack`,`Microsoft Teams`,`Discord`,`Notion`,`Linear`],defaultBundleIds:[`com.tinyspeck.slackmacgap`,`com.microsoft.teams2`,`notion.id`],defaultUrlPatterns:[`app.slack.com`,`linear.app`,`notion.so`],sampleInput:`hey team um quick update i finished the auth refactor and pushed the pr ready for review whenever someone has ten minutes`},{id:`email`,label:`Email`,shortLabel:`Email`,tagline:`Inbox & outreach`,description:`Polished paragraphs with clear greetings, clean structure, and sign-offs.`,defaultApps:[`Mail`,`Gmail`,`Superhuman`,`Outlook`,`Spark`],defaultBundleIds:[`com.apple.mail`,`com.microsoft.Outlook`,`com.superhuman.Electron`],defaultUrlPatterns:[`mail.google.com`,`outlook.office.com`],sampleInput:`hi sarah thanks so much for sending over the proposal looks great overall let us schedule a quick call thursday afternoon to finalize next steps`},{id:`orders`,label:`Orders`,shortLabel:`Orders`,tagline:`Purchases & delivery`,description:`Direct, itemized instructions for food delivery, shopping notes, and support.`,defaultApps:[`Amazon`,`DoorDash`,`Uber Eats`,`Instacart`,`Shopify`],defaultBundleIds:[`com.amazon.Amazon`,`com.doordash.DoorDash`],defaultUrlPatterns:[`amazon.com`,`doordash.com`,`ubereats.com`,`instacart.com`],sampleInput:`um two iced oat lattes light ice no sugar and uh one blueberry muffin please leave it at the front porch and ring the bell`},{id:`ai`,label:`AIs`,shortLabel:`AIs`,tagline:`Prompts & coding assistants`,description:`Structured, filler-free prompts that preserve code identifiers and specifications.`,defaultApps:[`ChatGPT`,`Claude`,`Cursor`,`Perplexity`,`Gemini`],defaultBundleIds:[`com.openai.chat`,`com.anthropic.claudefordesktop`,`com.todesktop.230313mzl4w4u92`],defaultUrlPatterns:[`chatgpt.com`,`claude.ai`,`perplexity.ai`,`gemini.google.com`],sampleInput:`uh write a typescript function that debounces async search requests cancels stale abort controllers and returns typed results`}],d=[{id:`casual`,label:`Casual`,summary:`Friendly, relaxed phrasing suited for DMs and everyday messages.`},{id:`natural`,label:`Natural`,summary:`Cleans up filler words and punctuation while keeping your exact voice.`},{id:`concise`,label:`Concise`,summary:`Crisp, direct sentences stripped of unnecessary padding.`},{id:`formal`,label:`Formal`,summary:`Polished, structured prose tailored for clients and leadership.`},{id:`email`,label:`Email`,summary:`Formats speech with a clear greeting, body flow, and sign-off.`},{id:`technical`,label:`Technical`,summary:`Preserves identifiers, CLI flags, APIs, and engineering terms.`},{id:`code`,label:`Code`,summary:`Biased toward inline symbols, developer specs, and code comments.`}],f=new Set(n),p=new Set(d.map(e=>e.id)),m=new Set([`casual`,`neutral`,`formal`]),h=new Set([`brief`,`balanced`,`detailed`]),g=17356896e5;function _(e,t){let n=u.find(t=>t.id===e)??u[0];return{id:`style-${e}`,category:e,name:n.label,description:n.description,tone:t.tone,formality:t.formality,lengthPreference:t.lengthPreference,systemPrompt:t.systemPrompt,exampleInput:n.sampleInput,formattingRules:{...t.formattingRules},appBundleIds:[...n.defaultBundleIds],appNames:[...n.defaultApps],urlPatterns:[...n.defaultUrlPatterns],enabled:!0,isDefault:e===`personal`,priority:t.priority,createdAt:g,updatedAt:g}}var v={personal:_(`personal`,{tone:`casual`,formality:`casual`,lengthPreference:`balanced`,systemPrompt:``,priority:1,formattingRules:{removeFillerWords:!0,autoPunctuation:!0,autoCapitalization:!0,smartFormatting:!0,preserveTechnicalTerms:!1,useBulletPoints:!1,includeGreeting:!1,includeSignOff:!1}}),work:_(`work`,{tone:`concise`,formality:`neutral`,lengthPreference:`brief`,systemPrompt:``,priority:2,formattingRules:{removeFillerWords:!0,autoPunctuation:!0,autoCapitalization:!0,smartFormatting:!0,preserveTechnicalTerms:!0,useBulletPoints:!1,includeGreeting:!1,includeSignOff:!1}}),email:_(`email`,{tone:`email`,formality:`formal`,lengthPreference:`balanced`,systemPrompt:``,priority:3,formattingRules:{removeFillerWords:!0,autoPunctuation:!0,autoCapitalization:!0,smartFormatting:!0,preserveTechnicalTerms:!1,useBulletPoints:!1,includeGreeting:!0,includeSignOff:!0}}),orders:_(`orders`,{tone:`concise`,formality:`neutral`,lengthPreference:`brief`,systemPrompt:``,priority:4,formattingRules:{removeFillerWords:!0,autoPunctuation:!0,autoCapitalization:!0,smartFormatting:!0,preserveTechnicalTerms:!1,useBulletPoints:!0,includeGreeting:!1,includeSignOff:!1}}),ai:_(`ai`,{tone:`technical`,formality:`neutral`,lengthPreference:`detailed`,systemPrompt:``,priority:5,formattingRules:{removeFillerWords:!0,autoPunctuation:!0,autoCapitalization:!0,smartFormatting:!0,preserveTechnicalTerms:!0,useBulletPoints:!0,includeGreeting:!1,includeSignOff:!1}})};function y(e){return typeof e==`object`&&!!e&&!Array.isArray(e)}function b(e){return{...e,formattingRules:{...e.formattingRules},appBundleIds:[...e.appBundleIds],appNames:[...e.appNames],urlPatterns:e.urlPatterns?[...e.urlPatterns]:void 0}}function x(){return{personal:b(v.personal),work:b(v.work),email:b(v.email),orders:b(v.orders),ai:b(v.ai)}}function S(e,t){if(!Array.isArray(e))return[...t];let n=new Set,r=[];for(let t of e){if(typeof t!=`string`)continue;let e=t.trim();if(!e)continue;let i=e.toLowerCase();n.has(i)||(n.add(i),r.push(e.slice(0,l)))}return r}function C(e,t){return y(e)?{removeFillerWords:typeof e.removeFillerWords==`boolean`?e.removeFillerWords:t.removeFillerWords,autoPunctuation:typeof e.autoPunctuation==`boolean`?e.autoPunctuation:t.autoPunctuation,autoCapitalization:typeof e.autoCapitalization==`boolean`?e.autoCapitalization:t.autoCapitalization,smartFormatting:typeof e.smartFormatting==`boolean`?e.smartFormatting:t.smartFormatting,preserveTechnicalTerms:typeof e.preserveTechnicalTerms==`boolean`?e.preserveTechnicalTerms:t.preserveTechnicalTerms,useBulletPoints:typeof e.useBulletPoints==`boolean`?e.useBulletPoints:t.useBulletPoints,includeGreeting:typeof e.includeGreeting==`boolean`?e.includeGreeting:t.includeGreeting,includeSignOff:typeof e.includeSignOff==`boolean`?e.includeSignOff:t.includeSignOff}:{...t}}function w(e,t,n){if(!y(t))return b(n);let r=typeof t.tone==`string`&&p.has(t.tone)?t.tone:n.tone,i=typeof t.formality==`string`&&m.has(t.formality)?t.formality:n.formality,a=typeof t.lengthPreference==`string`&&h.has(t.lengthPreference)?t.lengthPreference:n.lengthPreference;return{id:typeof t.id==`string`&&t.id.trim()?t.id:n.id,category:e,name:typeof t.name==`string`&&t.name.trim()?t.name:n.name,description:typeof t.description==`string`&&t.description.trim()?t.description:n.description,tone:r,formality:i,lengthPreference:a,systemPrompt:typeof t.systemPrompt==`string`?t.systemPrompt.slice(0,c):n.systemPrompt,exampleInput:typeof t.exampleInput==`string`?t.exampleInput:n.exampleInput,exampleOutput:typeof t.exampleOutput==`string`?t.exampleOutput:n.exampleOutput,formattingRules:C(t.formattingRules,n.formattingRules),appBundleIds:S(t.appBundleIds,n.appBundleIds),appNames:S(t.appNames,n.appNames),urlPatterns:S(t.urlPatterns,n.urlPatterns??[]),enabled:typeof t.enabled==`boolean`?t.enabled:n.enabled,isDefault:typeof t.isDefault==`boolean`?t.isDefault:n.isDefault,priority:typeof t.priority==`number`&&Number.isFinite(t.priority)?t.priority:n.priority,createdAt:typeof t.createdAt==`number`&&Number.isFinite(t.createdAt)?t.createdAt:n.createdAt,updatedAt:typeof t.updatedAt==`number`&&Number.isFinite(t.updatedAt)?t.updatedAt:n.updatedAt}}function T(e,t){let r=x();for(let i of n){let n=e[i]??v[i],a=t?.[i];r[i]=a?w(i,a,n):b(n)}return r}function te(){let e=x();try{if(typeof window>`u`||!window.localStorage)return e;let t=window.localStorage.getItem(s);if(!t)return e;let r=JSON.parse(t);if(!y(r))return e;let i=x();for(let t of n)r[t]!==void 0&&(i[t]=w(t,r[t],e[t]));return i}catch{return e}}function ne(e){try{if(typeof window>`u`||!window.localStorage)return;window.localStorage.setItem(s,JSON.stringify(e))}catch{}}function re(e){try{if(typeof window>`u`||!window.localStorage)return;window.localStorage.setItem(ee,e?`true`:`false`)}catch{}}function E(){if(typeof window>`u`)return;let e=window;return e.openflow??e.openFlow}function ie(e){let t=v[e.category];return e.enabled===t.enabled&&e.tone===t.tone&&e.formality===t.formality&&e.lengthPreference===t.lengthPreference&&e.systemPrompt===t.systemPrompt&&(e.exampleInput??``)===(t.exampleInput??``)&&e.formattingRules.removeFillerWords===t.formattingRules.removeFillerWords&&e.formattingRules.autoPunctuation===t.formattingRules.autoPunctuation&&e.formattingRules.autoCapitalization===t.formattingRules.autoCapitalization&&e.formattingRules.smartFormatting===t.formattingRules.smartFormatting&&!!e.formattingRules.preserveTechnicalTerms==!!t.formattingRules.preserveTechnicalTerms&&!!e.formattingRules.useBulletPoints==!!t.formattingRules.useBulletPoints&&!!e.formattingRules.includeGreeting==!!t.formattingRules.includeGreeting&&!!e.formattingRules.includeSignOff==!!t.formattingRules.includeSignOff&&e.appNames.length===t.appNames.length&&e.appNames.every((e,n)=>e===t.appNames[n])&&e.appBundleIds.length===t.appBundleIds.length&&e.appBundleIds.every((e,n)=>e===t.appBundleIds[n])}function D(e,t,n){if(!e)return e;if(!t)return e.toLowerCase();let r=e.trim(),i=r.charAt(0).toUpperCase()+r.slice(1);return i=i.replace(/\bi\b/g,`I`),n&&(i=i.replace(/\btypescript\b/gi,`TypeScript`).replace(/\babort controllers\b/gi,`AbortController instances`).replace(/\bpr\b/gi,`PR`)),i}function ae(e,t){let n=(t??e.exampleInput??``).trim();if(!n)return`Enter or speak a sample sentence to preview how this style formats your speech.`;let r=e.formattingRules,i=r.removeFillerWords?n.replace(/\b(uh+|um+|er+|ah+)\b[\s,]*/gi,``).replace(/\s{2,}/g,` `).trim():n;if(i=i.replace(/\s+/g,` `).trim(),r.smartFormatting&&(i=i.replace(/\bseven thirty\b/gi,`7:30`).replace(/\bten minutes\b/gi,`10 minutes`).replace(/\bthursday afternoon\b/gi,`Thursday afternoon`).replace(/\btwo\b/gi,`2`).replace(/\bone\b/gi,`1`)),r.preserveTechnicalTerms&&(i=i.replace(/\btypescript\b/gi,`TypeScript`).replace(/\babort controllers\b/gi,`AbortController`).replace(/\bpr\b/gi,`PR`)),e.tone===`code`){let e=D(i,!0,!0);return r.autoPunctuation?`// ${e}.`:`// ${e}`}if(e.category===`orders`&&r.useBulletPoints){let e=i.split(/\s+and\s+|\s+please\s+/i).map(e=>e.trim()).filter(Boolean);if(e.length>1)return e.map(e=>{let t=D(e,r.autoCapitalization,!!r.preserveTechnicalTerms);return r.autoPunctuation?`- ${t}.`:`- ${t}`}).join(`
`)}if(e.category===`ai`&&r.useBulletPoints){let e=i.split(/\bthat\b|\band\b/i).map(e=>e.trim()).filter(Boolean);if(e.length>=3)return`${D(e[0],r.autoCapitalization,!!r.preserveTechnicalTerms)}:
${e.slice(1).map(e=>{let t=D(e,r.autoCapitalization,!!r.preserveTechnicalTerms);return r.autoPunctuation?`- ${t}.`:`- ${t}`}).join(`
`)}`}e.formality===`formal`||e.tone===`formal`?i=i.replace(/^hey team\b/i,`Hello team,`).replace(/^hey\b/i,`Hello,`).replace(/^hi sarah\b/i,`Dear Sarah,`).replace(/\bgrab tacos\b/gi,`meet for dinner`).replace(/\blooks great overall\b/gi,`It looks great overall.`).replace(/\bready for review\b/gi,`and it is ready for review`):e.lengthPreference===`brief`||e.tone===`concise`?i=i.replace(/^hey team\s*(quick update)?\s*/i,``).replace(/\bwhenever someone has 10 minutes\b/gi,`when available`).replace(/\bplease\b/gi,``).replace(/\s{2,}/g,` `).trim():e.formality===`casual`&&e.tone===`casual`&&(i=i.replace(/\bhello\b/gi,`hey`));let a=D(i,r.autoCapitalization,!!r.preserveTechnicalTerms);if(r.autoPunctuation?(a=a.replace(/^((?:hi|hello|dear)\s+[a-z]+)/i,`$1,`),/[.!?]$/.test(a)||(a=`${a}.`)):a=a.replace(/[.]+$/g,``),r.includeGreeting||r.includeSignOff||e.tone===`email`){let t=a.match(/^((?:hi|hello|dear|hey)[^,\n]*),?\s*(.*)$/i),n=r.includeGreeting?`Hi there,`:``,i=a;t&&(n=`${t[1].trim()},`,i=D(t[2]||a,r.autoCapitalization,!!r.preserveTechnicalTerms),r.autoPunctuation&&!/[.!?]$/.test(i)&&(i=`${i}.`));let o=[];(r.includeGreeting||e.tone===`email`)&&o.push(n||`Hi there,`),o.push(i),(r.includeSignOff||e.tone===`email`)&&o.push(`Best,`),a=o.join(`

`)}if(e.systemPrompt.trim()){let t=e.systemPrompt.trim().slice(0,72);a=`${a}

[Prompt rule: ${t}${e.systemPrompt.trim().length>72?`…`:``}]`}return a}function O({category:e}){switch(e){case`personal`:return o.jsx(`svg`,{width:`16`,height:`16`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`1.9`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:o.jsx(`path`,{d:`M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z`})});case`work`:return o.jsxs(`svg`,{width:`16`,height:`16`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`1.9`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[o.jsx(`rect`,{x:`2`,y:`7`,width:`20`,height:`14`,rx:`2`}),o.jsx(`path`,{d:`M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2`})]});case`email`:return o.jsxs(`svg`,{width:`16`,height:`16`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`1.9`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[o.jsx(`rect`,{x:`2`,y:`4`,width:`20`,height:`16`,rx:`2`}),o.jsx(`path`,{d:`m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7`})]});case`orders`:return o.jsxs(`svg`,{width:`16`,height:`16`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`1.9`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[o.jsx(`path`,{d:`M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z`}),o.jsx(`line`,{x1:`3`,y1:`6`,x2:`21`,y2:`6`}),o.jsx(`path`,{d:`M16 10a4 4 0 0 1-8 0`})]});case`ai`:return o.jsx(`svg`,{width:`16`,height:`16`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`1.9`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:o.jsx(`path`,{d:`m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3z`})})}}function k(){return o.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2.4`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:o.jsx(`polyline`,{points:`20 6 9 17 4 12`})})}function oe(){return o.jsxs(`svg`,{width:`14`,height:`14`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2.1`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[o.jsx(`line`,{x1:`12`,y1:`5`,x2:`12`,y2:`19`}),o.jsx(`line`,{x1:`5`,y1:`12`,x2:`19`,y2:`12`})]})}function se(){return o.jsxs(`svg`,{width:`12`,height:`12`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2.2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[o.jsx(`line`,{x1:`18`,y1:`6`,x2:`6`,y2:`18`}),o.jsx(`line`,{x1:`6`,y1:`6`,x2:`18`,y2:`18`})]})}function ce(){return o.jsxs(`svg`,{width:`14`,height:`14`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`1.9`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[o.jsx(`path`,{d:`M3 12a9 9 0 1 0 3-6.7L3 8`}),o.jsx(`path`,{d:`M3 3v5h5`})]})}function le(){return o.jsxs(`svg`,{width:`14`,height:`14`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`1.9`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[o.jsx(`rect`,{x:`9`,y:`9`,width:`13`,height:`13`,rx:`2`}),o.jsx(`path`,{d:`M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1`})]})}function A({id:e,checked:t,label:n,description:r,onChange:i}){return o.jsxs(`div`,{className:`of-style-toggle-row`,children:[o.jsxs(`div`,{className:`of-style-toggle-text`,children:[o.jsx(`label`,{htmlFor:e,className:`of-style-toggle-label`,children:n}),o.jsx(`p`,{className:`of-style-toggle-desc`,children:r})]}),o.jsx(`button`,{id:e,type:`button`,role:`switch`,"aria-checked":t,className:`of-style-switch${t?` is-checked`:``}`,onClick:()=>i(!t),children:o.jsx(`span`,{className:`of-style-switch-thumb`})})]})}function j({activeCategory:t,initialCategory:r=`personal`,onCategoryChange:i,profiles:s,initialProfiles:p,autoSwitchByApp:m,onAutoSwitchChange:h,onChange:g,onSave:_,className:S}={}){let C=a.useId(),[D,j]=a.useState(()=>f.has(r)?r:`personal`),M=t??D,[N,P]=a.useState(()=>{let e=te();return p?T(e,p):e}),[de,F]=a.useState(()=>function(){try{return typeof window>`u`||!window.localStorage||window.localStorage.getItem(ee)!==`false`}catch{return!0}}()),I=m??de,L=a.useMemo(()=>s?T(N,s):N,[s,N]),[R,z]=a.useState(``),[B,V]=a.useState(null),[H,et]=a.useState(null),[tt,nt]=a.useState(!1),rt=a.useRef({}),U=a.useRef(null),W=a.useRef(null),G=a.useCallback(e=>{et(e),U.current!==null&&window.clearTimeout(U.current),U.current=window.setTimeout(()=>{et(null),U.current=null},2200)},[]);a.useEffect(()=>()=>{U.current!==null&&window.clearTimeout(U.current),W.current!==null&&window.clearTimeout(W.current)},[]),a.useEffect(()=>{let r=!1,i=E();return!i||s?void 0:((async()=>{try{if(i.styles?.list){let e=await i.styles.list();if(!r&&Array.isArray(e)&&e.length>0){P(t=>{let n=T(t);for(let t of e)if(y(t)&&typeof t.category==`string`&&f.has(t.category)){let e=t.category;n[e]=w(e,t,n[e])}return n});return}}let a=i.settings?.get?()=>i.settings.get():i.invoke?()=>i.invoke(e.SETTINGS_GET):void 0;if(!a)return;let o=await a();if(r||!y(o))return;let s=y(o.styles)?o.styles:void 0;if(!s)return;if(m===void 0&&typeof s.autoSwitchByApp==`boolean`&&F(s.autoSwitchByApp),t===void 0&&typeof s.activeCategory==`string`&&f.has(s.activeCategory)&&j(s.activeCategory),y(s.profiles)){let e=s.profiles;P(t=>{let r=T(t);for(let t of n)e[t]!==void 0&&(r[t]=w(t,e[t],r[t]));return r})}}catch{}})(),()=>{r=!0})},[m,t,s]);let K=a.useCallback((t,n,r)=>{let i=E();if(!i)return;let a={activeCategory:n,autoSwitchByApp:r,profiles:t};i.settings?.update?Promise.resolve(i.settings.update({styles:a})).catch(()=>void 0):i.invoke&&Promise.resolve(i.invoke(e.SETTINGS_UPDATE,{styles:a})).catch(()=>void 0)},[]),q=a.useCallback(e=>{t===void 0&&j(e),z(``),V(null),i?.(e);let n=E();n?.styles?.setActive&&Promise.resolve(n.styles.setActive(e)).catch(()=>void 0),K(L,e,I)},[I,t,i,L,K]),J=a.useCallback((e,t,n)=>{ne(e),g?.(e);let r=E();t&&r?.styles?.update&&Promise.resolve(r.styles.update(e[t])).catch(()=>void 0),K(e,M,I),_&&Promise.resolve(_(e)).catch(()=>void 0),n&&G(n)},[M,I,g,_,G,K]),Y=a.useCallback((e,t,n=`Style saved`)=>{let r=L[e],i=T(L,{[e]:{...r,...t,formattingRules:t.formattingRules?{...r.formattingRules,...t.formattingRules}:r.formattingRules,updatedAt:Date.now()}});s||P(i),J(i,e,n)},[s,J,L]),X=a.useCallback((e,t)=>{let n=L[e];Y(e,{formattingRules:{...n.formattingRules,...t}})},[L,Y]),it=a.useCallback(e=>{m===void 0&&F(e),re(e),h?.(e),K(L,M,e),G(e?`Auto-switch enabled`:`Auto-switch paused`)},[M,m,h,L,G,K]),Z=a.useMemo(()=>u.find(e=>e.id===M)??u[0],[M]),Q=L[M],at=a.useMemo(()=>d.find(e=>e.id===Q.tone)??d[1],[Q.tone]),$=a.useMemo(()=>ae(Q),[Q]),ot=a.useMemo(()=>n.every(e=>ie(L[e])),[L]),st=a.useMemo(()=>ie(Q),[Q]),ct=a.useMemo(()=>n.filter(e=>L[e].enabled).length,[L]),lt=a.useCallback((e,t)=>{let n=-1;if(e.key===`ArrowRight`?n=(t+1)%u.length:e.key===`ArrowLeft`?n=(t-1+u.length)%u.length:e.key===`Home`?n=0:e.key===`End`&&(n=u.length-1),n>=0){e.preventDefault();let t=u[n].id;q(t),rt.current[t]?.focus()}},[q]),ut=a.useCallback(e=>{e.preventDefault();let t=R.trim();if(!t){V(`Enter an app name or bundle ID.`);return}if(t.length>l){V(`App name must be under ${l} characters.`);return}let n=t.includes(`.`)&&!t.includes(` `);(n?Q.appBundleIds:Q.appNames).some(e=>e.toLowerCase()===t.toLowerCase())?V(`"${t}" is already in ${Z.label}.`):(n?Y(M,{appBundleIds:[...Q.appBundleIds,t]},`Added ${t}`):Y(M,{appNames:[...Q.appNames,t]},`Added ${t}`),z(``),V(null))},[M,Z.label,Q.appBundleIds,Q.appNames,R,Y]),dt=a.useCallback(e=>{Y(M,{appNames:Q.appNames.filter(t=>t!==e)},`Removed ${e}`)},[M,Q.appNames,Y]),en=a.useCallback(e=>{Y(M,{appBundleIds:Q.appBundleIds.filter(t=>t!==e)},`Removed ${e}`)},[M,Q.appBundleIds,Y]),tn=a.useCallback(()=>{let e=b(v[M]);Y(M,e,`${Z.label} reset to defaults`)},[M,Z.label,Y]),nn=a.useCallback(()=>{let e=x();s||P(e),z(``),V(null),J(e,void 0,`All styles reset to defaults`)},[s,J]),rn=a.useCallback(async()=>{try{typeof navigator<`u`&&navigator.clipboard?.writeText&&await navigator.clipboard.writeText($),nt(!0),W.current!==null&&window.clearTimeout(W.current),W.current=window.setTimeout(()=>{nt(!1),W.current=null},1800)}catch{G(`Copy unavailable`)}},[$,G]);return o.jsxs(`div`,{className:[`of-style-root`,S].filter(Boolean).join(` `),children:[o.jsx(`style`,{"data-openflow-style-styles":`true`,children:ue}),o.jsxs(`header`,{className:`of-style-header`,children:[o.jsxs(`div`,{children:[o.jsx(`h2`,{className:`of-style-title`,children:`Style`}),o.jsx(`p`,{className:`of-style-subtitle`,children:`Customize tone, formality, and app rules for Personal Message, Work, Email, Orders, and AIs.`})]}),o.jsxs(`div`,{className:`of-style-header-actions`,children:[H&&o.jsx(`span`,{className:`of-style-status-pill`,role:`status`,"aria-live":`polite`,children:H}),o.jsxs(`button`,{type:`button`,role:`switch`,"aria-checked":I,className:`of-style-autoswitch-pill${I?` is-active`:``}`,onClick:()=>it(!I),children:[o.jsx(`span`,{className:`of-style-autoswitch-dot`,"aria-hidden":`true`}),o.jsx(`span`,{children:`Auto-switch by app`})]}),o.jsxs(`span`,{className:`of-style-count-pill`,children:[ct,` of `,u.length,` active`]}),o.jsxs(`button`,{type:`button`,className:`hub-btn of-style-btn-compact`,disabled:ot,onClick:nn,children:[o.jsx(ce,{}),o.jsx(`span`,{children:`Reset All`})]})]})]}),o.jsx(`section`,{"aria-label":`Style context cards`,className:`of-style-cards-grid`,children:u.map(e=>{let t=L[e.id],n=d.find(e=>e.id===t.tone)??d[1],r=M===e.id,i=t.appNames.slice(0,3),a=Math.max(0,t.appNames.length-i.length);return o.jsxs(`article`,{"data-style-card":e.id,className:`of-style-context-card${r?` is-selected`:``}${t.enabled?``:` is-disabled`}`,onClick:()=>q(e.id),children:[o.jsxs(`div`,{className:`of-style-card-top`,children:[o.jsx(`span`,{className:`of-style-card-icon`,children:o.jsx(O,{category:e.id})}),o.jsx(`button`,{type:`button`,role:`switch`,"aria-checked":t.enabled,"aria-label":`Enable ${e.label} style`,className:`of-style-switch of-style-switch-sm${t.enabled?` is-checked`:``}`,onClick:n=>{n.stopPropagation(),Y(e.id,{enabled:!t.enabled},`${e.label} ${t.enabled?`paused`:`enabled`}`)},children:o.jsx(`span`,{className:`of-style-switch-thumb`})})]}),o.jsxs(`div`,{className:`of-style-card-body`,children:[o.jsxs(`div`,{className:`of-style-card-heading-row`,children:[o.jsx(`h3`,{className:`of-style-card-name`,children:e.label}),r&&o.jsx(`span`,{className:`of-style-card-active-dot`,"aria-label":`Selected`,children:o.jsx(k,{})})]}),o.jsx(`p`,{className:`of-style-card-tagline`,children:e.tagline})]}),o.jsxs(`div`,{className:`of-style-card-footer`,children:[o.jsxs(`span`,{className:`of-style-tone-badge`,children:[n.label,` · `,t.formality]}),o.jsxs(`div`,{className:`of-style-card-apps`,"aria-label":`${e.label} apps`,children:[i.map(e=>o.jsx(`span`,{className:`of-style-mini-chip`,children:e},e)),a>0&&o.jsxs(`span`,{className:`of-style-mini-chip is-more`,children:[`+`,a]})]})]})]},e.id)})}),o.jsx(`div`,{className:`of-style-tablist`,role:`tablist`,"aria-label":`Writing style categories`,children:u.map((e,t)=>{let n=M===e.id,r=L[e.id],i=d.find(e=>e.id===r.tone)??d[1];return o.jsxs(`button`,{ref:t=>{rt.current[e.id]=t},id:`${C}-tab-${e.id}`,type:`button`,role:`tab`,"aria-selected":n,"aria-controls":`${C}-panel-${e.id}`,tabIndex:n?0:-1,className:`of-style-tab${n?` is-selected`:``}`,onClick:()=>q(e.id),onKeyDown:e=>lt(e,t),children:[o.jsx(`span`,{className:`of-style-tab-icon`,children:o.jsx(O,{category:e.id})}),o.jsx(`span`,{className:`of-style-tab-label`,children:e.label}),o.jsx(`span`,{className:`of-style-tab-tone`,children:i.label})]},e.id)})}),o.jsxs(`section`,{id:`${C}-panel-${M}`,role:`tabpanel`,"aria-labelledby":`${C}-tab-${M}`,className:`hub-card of-style-editor-card`,children:[o.jsxs(`div`,{className:`hub-card-header of-style-editor-header`,children:[o.jsxs(`div`,{className:`of-style-editor-title-wrap`,children:[o.jsx(`span`,{className:`of-style-editor-icon`,children:o.jsx(O,{category:M})}),o.jsxs(`div`,{children:[o.jsx(`h3`,{className:`hub-card-title`,children:Z.label}),o.jsx(`p`,{className:`hub-card-subtitle`,children:Z.description})]})]}),o.jsx(`div`,{className:`of-style-editor-header-actions`,children:o.jsxs(`button`,{type:`button`,className:`hub-btn of-style-btn-compact`,disabled:st,onClick:tn,children:[o.jsx(ce,{}),o.jsxs(`span`,{children:[`Reset `,Z.shortLabel]})]})})]}),o.jsxs(`div`,{className:`of-style-editor-body`,children:[!Q.enabled&&o.jsxs(`div`,{className:`of-style-paused-banner`,role:`status`,children:[o.jsxs(`span`,{children:[o.jsx(`strong`,{children:Z.label}),` profile is paused. Dictations in these apps will fall back to your global style.`]}),o.jsx(`button`,{type:`button`,className:`hub-btn of-style-btn-compact`,onClick:()=>Y(M,{enabled:!0},`${Z.label} enabled`),children:`Enable`})]}),o.jsxs(`div`,{className:`of-style-section`,children:[o.jsxs(`div`,{className:`of-style-section-head`,children:[o.jsx(`h4`,{className:`of-style-section-title`,children:`Tone Preset`}),o.jsxs(`span`,{className:`of-style-section-meta`,children:[`Active: `,o.jsx(`strong`,{children:at.label})]})]}),o.jsx(`div`,{className:`of-style-tone-grid`,role:`radiogroup`,"aria-label":`${Z.label} tone preset`,children:d.map(e=>{let t=Q.tone===e.id;return o.jsxs(`button`,{type:`button`,role:`radio`,"aria-checked":t,className:`of-style-tone-option${t?` is-selected`:``}`,onClick:()=>Y(M,{tone:e.id,formattingRules:e.id===`email`?{...Q.formattingRules,includeGreeting:!0,includeSignOff:!0}:Q.formattingRules},`${Z.label} set to ${e.label}`),children:[o.jsxs(`div`,{className:`of-style-tone-option-top`,children:[o.jsx(`span`,{className:`of-style-tone-option-name`,children:e.label}),t&&o.jsx(`span`,{className:`of-style-tone-check`,children:o.jsx(k,{})})]}),o.jsx(`p`,{className:`of-style-tone-option-desc`,children:e.summary})]},e.id)})})]}),o.jsxs(`div`,{className:`of-style-section of-style-two-col`,children:[o.jsxs(`div`,{className:`of-style-subpanel`,children:[o.jsx(`h4`,{className:`of-style-section-title`,children:`Voice & Structure`}),o.jsxs(`div`,{className:`of-style-control-group`,children:[o.jsx(`span`,{className:`of-style-control-label`,children:`Formality`}),o.jsx(`div`,{className:`hub-segmented`,role:`group`,"aria-label":`Formality level`,children:[{id:`casual`,label:`Casual`},{id:`neutral`,label:`Neutral`},{id:`formal`,label:`Formal`}].map(e=>o.jsx(`button`,{type:`button`,className:`hub-segmented-btn${Q.formality===e.id?` is-active`:``}`,"aria-pressed":Q.formality===e.id,onClick:()=>Y(M,{formality:e.id}),children:e.label},e.id))})]}),o.jsxs(`div`,{className:`of-style-control-group`,children:[o.jsx(`span`,{className:`of-style-control-label`,children:`Length`}),o.jsx(`div`,{className:`hub-segmented`,role:`group`,"aria-label":`Length preference`,children:[{id:`brief`,label:`Brief`},{id:`balanced`,label:`Balanced`},{id:`detailed`,label:`Detailed`}].map(e=>o.jsx(`button`,{type:`button`,className:`hub-segmented-btn${Q.lengthPreference===e.id?` is-active`:``}`,"aria-pressed":Q.lengthPreference===e.id,onClick:()=>Y(M,{lengthPreference:e.id}),children:e.label},e.id))})]}),o.jsxs(`div`,{className:`of-style-toggle-list`,children:[o.jsx(A,{id:`${C}-cap-${M}`,checked:Q.formattingRules.autoCapitalization,label:`Auto capitalization`,description:`Capitalize sentence starts and proper nouns (disable for lowercase texts).`,onChange:e=>X(M,{autoCapitalization:e})}),o.jsx(A,{id:`${C}-punct-${M}`,checked:Q.formattingRules.autoPunctuation,label:`Auto punctuation`,description:`Insert commas and ending punctuation cleanly.`,onChange:e=>X(M,{autoPunctuation:e})})]})]}),o.jsxs(`div`,{className:`of-style-subpanel`,children:[o.jsx(`h4`,{className:`of-style-section-title`,children:`Cleanup Rules`}),o.jsxs(`div`,{className:`of-style-toggle-list`,children:[o.jsx(A,{id:`${C}-fillers-${M}`,checked:Q.formattingRules.removeFillerWords,label:`Remove filler words`,description:`Strip spoken pauses like “um”, “uh”, and hesitations.`,onChange:e=>X(M,{removeFillerWords:e})}),o.jsx(A,{id:`${C}-smart-${M}`,checked:Q.formattingRules.smartFormatting,label:`Smart numbers & dates`,description:`Convert spoken times, quantities, and weekdays cleanly.`,onChange:e=>X(M,{smartFormatting:e})}),o.jsx(A,{id:`${C}-bullets-${M}`,checked:!!Q.formattingRules.useBulletPoints,label:`Format items as bullet points`,description:`Break multi-item requests or requirements into clean bullets.`,onChange:e=>X(M,{useBulletPoints:e})}),o.jsx(A,{id:`${C}-greeting-${M}`,checked:!!Q.formattingRules.includeGreeting,label:`Include greeting & sign-off`,description:`Separate opening salutation and closing signature for messages.`,onChange:e=>X(M,{includeGreeting:e,includeSignOff:e})}),o.jsx(A,{id:`${C}-tech-${M}`,checked:!!Q.formattingRules.preserveTechnicalTerms,label:`Preserve technical terms`,description:`Keep APIs, code casing, and developer terms intact.`,onChange:e=>X(M,{preserveTechnicalTerms:e})})]})]})]}),o.jsxs(`div`,{className:`of-style-section of-style-two-col`,children:[o.jsxs(`div`,{className:`of-style-subpanel`,children:[o.jsxs(`div`,{className:`of-style-section-head`,children:[o.jsx(`h4`,{className:`of-style-section-title`,children:`Matched Apps & Bundle IDs`}),o.jsxs(`span`,{className:`of-style-section-meta`,children:[Q.appNames.length+Q.appBundleIds.length,` rule`,Q.appNames.length+Q.appBundleIds.length===1?``:`s`]})]}),o.jsxs(`p`,{className:`of-style-helper-text`,children:[`Open Flow applies `,Z.label,` style automatically when dictating into these apps.`]}),o.jsx(`div`,{className:`of-style-app-chips`,children:Q.appNames.length===0&&Q.appBundleIds.length===0?o.jsx(`span`,{className:`of-style-empty-apps`,children:`No apps assigned yet. Add an app name or macOS bundle ID below.`}):o.jsxs(o.Fragment,{children:[Q.appNames.map(e=>o.jsxs(`span`,{className:`of-style-app-chip`,children:[o.jsx(`span`,{children:e}),o.jsx(`button`,{type:`button`,className:`of-style-chip-remove`,"aria-label":`Remove ${e} from ${Z.label}`,onClick:()=>dt(e),children:o.jsx(se,{})})]},`app-${e}`)),Q.appBundleIds.map(e=>o.jsxs(`span`,{className:`of-style-app-chip is-bundle`,children:[o.jsx(`span`,{children:e}),o.jsx(`button`,{type:`button`,className:`of-style-chip-remove`,"aria-label":`Remove ${e} from ${Z.label}`,onClick:()=>en(e),children:o.jsx(se,{})})]},`bundle-${e}`))]})}),o.jsxs(`form`,{className:`of-style-add-app-form`,onSubmit:ut,children:[o.jsx(`input`,{type:`text`,className:`hub-input of-style-app-input`,value:R,maxLength:l,placeholder:`Add app or bundle ID (e.g. Raycast, com.apple.Notes)`,"aria-label":`Add app to ${Z.label}`,onChange:e=>{z(e.target.value),B&&V(null)}}),o.jsxs(`button`,{type:`submit`,className:`hub-btn hub-btn-primary of-style-btn-compact`,children:[o.jsx(oe,{}),o.jsx(`span`,{children:`Add App`})]})]}),B&&o.jsx(`p`,{className:`of-style-error-text`,role:`alert`,children:B})]}),o.jsxs(`div`,{className:`of-style-subpanel`,children:[o.jsxs(`div`,{className:`of-style-section-head`,children:[o.jsx(`label`,{htmlFor:`${C}-instructions-${M}`,className:`of-style-section-title`,children:`Custom Style Instructions`}),o.jsxs(`span`,{className:`of-style-section-meta`,children:[Q.systemPrompt.length,`/`,c]})]}),o.jsxs(`p`,{className:`of-style-helper-text`,children:[`Extra system prompt guidance appended when formatting `,Z.label,` dictations.`]}),o.jsx(`textarea`,{id:`${C}-instructions-${M}`,rows:4,maxLength:c,className:`of-style-textarea`,value:Q.systemPrompt,placeholder:`Example: For ${Z.label}, keep sentences brief and use plain ASCII quotes.`,onChange:e=>Y(M,{systemPrompt:e.target.value})})]})]}),o.jsxs(`div`,{className:`of-style-preview-panel`,children:[o.jsxs(`div`,{className:`of-style-section-head`,children:[o.jsx(`h4`,{className:`of-style-section-title`,children:`Live Style Preview`}),o.jsxs(`div`,{className:`of-style-preview-actions`,children:[(Q.exampleInput??``)!==Z.sampleInput&&o.jsx(`button`,{type:`button`,className:`hub-btn of-style-btn-compact`,onClick:()=>Y(M,{exampleInput:Z.sampleInput}),children:`Restore Sample`}),o.jsxs(`button`,{type:`button`,className:`hub-btn of-style-btn-compact`,onClick:()=>void rn(),children:[tt?o.jsx(k,{}):o.jsx(le,{}),o.jsx(`span`,{children:tt?`Copied`:`Copy Output`})]})]})]}),o.jsxs(`div`,{className:`of-style-preview-grid`,children:[o.jsxs(`div`,{className:`of-style-preview-col`,children:[o.jsx(`label`,{htmlFor:`${C}-sample-${M}`,className:`of-style-preview-label`,children:`Spoken Dictation (editable)`}),o.jsx(`textarea`,{id:`${C}-sample-${M}`,rows:3,className:`of-style-textarea of-style-preview-input`,value:Q.exampleInput??``,onChange:e=>Y(M,{exampleInput:e.target.value})})]}),o.jsxs(`div`,{className:`of-style-preview-col`,children:[o.jsxs(`span`,{className:`of-style-preview-label`,children:[Z.label,` · `,at.label,` Output`]}),o.jsx(`div`,{className:`of-style-preview-output`,"data-testid":`style-preview-output`,children:$})]})]})]})]})]})]})}var ue=`
.of-style-root {
  --of-bg: var(--hub-bg-canvas, #ffffff);
  --of-surface: var(--hub-bg-surface, #ffffff);
  --of-surface-subtle: var(--hub-bg-surface-subtle, #f7f7fa);
  --of-border: var(--hub-border-subtle, rgba(0, 0, 0, 0.085));
  --of-border-strong: var(--hub-border-strong, rgba(0, 0, 0, 0.16));
  --of-text: var(--hub-text-primary, #141418);
  --of-text-muted: var(--hub-text-secondary, #5c5c66);
  --of-text-tertiary: var(--hub-text-tertiary, #8a8a94);
  --of-accent: var(--hub-accent, #007aff);
  --of-accent-soft: var(--hub-accent-soft, rgba(0, 122, 255, 0.11));
  --of-danger: var(--hub-danger, #ff3b30);
  --of-warn-bg: rgba(217, 119, 6, 0.11);
  --of-warn: #b45309;

  color: var(--of-text);
  font-family: var(--hub-font-sans, -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Inter', sans-serif);
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  box-sizing: border-box;
}

@media (prefers-color-scheme: dark) {
  .of-style-root {
    --of-bg: var(--hub-bg-canvas, #131316);
    --of-surface: var(--hub-bg-surface, #1b1b1f);
    --of-surface-subtle: var(--hub-bg-surface-subtle, #222227);
    --of-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.085));
    --of-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
    --of-text: var(--hub-text-primary, #f5f5f7);
    --of-text-muted: var(--hub-text-secondary, #a1a1aa);
    --of-text-tertiary: var(--hub-text-tertiary, #71717a);
    --of-accent: var(--hub-accent, #0a84ff);
    --of-accent-soft: var(--hub-accent-soft, rgba(10, 132, 255, 0.18));
    --of-danger: var(--hub-danger, #ff453a);
    --of-warn-bg: rgba(245, 158, 11, 0.14);
    --of-warn: #fbbf24;
  }
}

[data-theme='light'] .of-style-root {
  --of-bg: var(--hub-bg-canvas, #ffffff);
  --of-surface: var(--hub-bg-surface, #ffffff);
  --of-surface-subtle: var(--hub-bg-surface-subtle, #f7f7fa);
  --of-border: var(--hub-border-subtle, rgba(0, 0, 0, 0.085));
  --of-border-strong: var(--hub-border-strong, rgba(0, 0, 0, 0.16));
  --of-text: var(--hub-text-primary, #141418);
  --of-text-muted: var(--hub-text-secondary, #5c5c66);
  --of-text-tertiary: var(--hub-text-tertiary, #8a8a94);
  --of-accent: var(--hub-accent, #007aff);
  --of-accent-soft: var(--hub-accent-soft, rgba(0, 122, 255, 0.11));
  --of-danger: var(--hub-danger, #ff3b30);
  --of-warn-bg: rgba(217, 119, 6, 0.11);
  --of-warn: #b45309;
}

[data-theme='dark'] .of-style-root {
  --of-bg: var(--hub-bg-canvas, #131316);
  --of-surface: var(--hub-bg-surface, #1b1b1f);
  --of-surface-subtle: var(--hub-bg-surface-subtle, #222227);
  --of-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.085));
  --of-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
  --of-text: var(--hub-text-primary, #f5f5f7);
  --of-text-muted: var(--hub-text-secondary, #a1a1aa);
  --of-text-tertiary: var(--hub-text-tertiary, #71717a);
  --of-accent: var(--hub-accent, #0a84ff);
  --of-accent-soft: var(--hub-accent-soft, rgba(10, 132, 255, 0.18));
  --of-danger: var(--hub-danger, #ff453a);
  --of-warn-bg: rgba(245, 158, 11, 0.14);
  --of-warn: #fbbf24;
}

.of-style-root *,
.of-style-root *::before,
.of-style-root *::after {
  box-sizing: border-box;
}

.of-style-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
}

.of-style-title {
  margin: 0;
  font-size: 19px;
  font-weight: 650;
  letter-spacing: -0.02em;
}

.of-style-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--of-text-muted);
  line-height: 1.45;
}

.of-style-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-style-autoswitch-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 30px;
  padding: 0 11px;
  border-radius: 999px;
  font-family: inherit;
  font-size: 12px;
  font-weight: 550;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
  color: var(--of-text-muted);
  cursor: pointer;
}

.of-style-autoswitch-pill.is-active {
  background: var(--of-accent-soft);
  border-color: var(--of-accent);
  color: var(--of-accent);
}

.of-style-autoswitch-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}

.of-style-count-pill {
  display: inline-flex;
  align-items: center;
  height: 30px;
  padding: 0 11px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 550;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
  color: var(--of-text-muted);
}

.of-style-status-pill {
  display: inline-flex;
  align-items: center;
  height: 30px;
  padding: 0 11px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 550;
  background: var(--of-accent-soft);
  border: 1px solid var(--of-accent);
  color: var(--of-accent);
}

.of-style-btn-compact {
  height: 30px;
  padding: 0 11px;
  font-size: 12px;
}

.of-style-btn-compact:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* Cards Grid */
.of-style-cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(195px, 1fr));
  gap: 12px;
}

.of-style-context-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 12px;
  padding: 14px;
  border-radius: 12px;
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  box-shadow: var(--hub-shadow-xs, 0 1px 2px rgba(0, 0, 0, 0.04));
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, transform 140ms ease;
}

.of-style-context-card:hover {
  border-color: var(--of-border-strong);
  transform: translateY(-1px);
}

.of-style-context-card.is-selected {
  border-color: var(--of-accent);
  background: var(--of-accent-soft);
}

.of-style-context-card.is-disabled {
  opacity: 0.68;
}

.of-style-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.of-style-card-icon,
.of-style-editor-icon {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: var(--of-accent-soft);
  color: var(--of-accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.of-style-context-card.is-selected .of-style-card-icon {
  background: var(--of-accent);
  color: #ffffff;
}

.of-style-card-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.of-style-card-heading-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.of-style-card-name {
  margin: 0;
  font-size: 13.5px;
  font-weight: 620;
  color: var(--of-text);
}

.of-style-card-active-dot {
  color: var(--of-accent);
  display: inline-flex;
}

.of-style-card-tagline {
  margin: 0;
  font-size: 12px;
  color: var(--of-text-muted);
}

.of-style-card-footer {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.of-style-tone-badge {
  align-self: flex-start;
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
  color: var(--of-text);
  text-transform: capitalize;
}

.of-style-card-apps {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.of-style-mini-chip {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--of-surface-subtle);
  color: var(--of-text-muted);
  border: 1px solid var(--of-border);
}

.of-style-mini-chip.is-more {
  color: var(--of-text-tertiary);
}

/* Tab Strip */
.of-style-tablist {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 4px;
  border-radius: 10px;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
}

.of-style-tab {
  flex: 1 1 auto;
  min-width: 120px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 7px 11px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--of-text-muted);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 550;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
}

.of-style-tab:hover {
  color: var(--of-text);
  background: var(--of-surface);
}

.of-style-tab.is-selected {
  background: var(--of-surface);
  color: var(--of-text);
  border-color: var(--of-border);
  box-shadow: var(--hub-shadow-xs, 0 1px 2px rgba(0, 0, 0, 0.06));
}

.of-style-tab:focus-visible {
  outline: none;
  box-shadow: var(--hub-focus-ring, 0 0 0 3px rgba(0, 122, 255, 0.32));
}

.of-style-tab-icon {
  display: inline-flex;
  color: var(--of-accent);
}

.of-style-tab-tone {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--of-surface-subtle);
  color: var(--of-text-tertiary);
}

.of-style-tab.is-selected .of-style-tab-tone {
  background: var(--of-accent-soft);
  color: var(--of-accent);
}

/* Editor Panel */
.of-style-editor-card {
  overflow: visible;
}

.of-style-editor-header {
  flex-wrap: wrap;
}

.of-style-editor-title-wrap {
  display: flex;
  align-items: center;
  gap: 11px;
}

.of-style-editor-body {
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.of-style-paused-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  border-radius: 9px;
  background: var(--of-warn-bg);
  color: var(--of-warn);
  font-size: 12.5px;
}

.of-style-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.of-style-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.of-style-section-title {
  margin: 0;
  font-size: 13px;
  font-weight: 620;
  color: var(--of-text);
}

.of-style-section-meta {
  font-size: 12px;
  color: var(--of-text-muted);
}

.of-style-tone-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(185px, 1fr));
  gap: 9px;
}

.of-style-tone-option {
  text-align: left;
  padding: 11px 12px;
  border-radius: 10px;
  border: 1px solid var(--of-border);
  background: var(--of-surface-subtle);
  color: var(--of-text);
  font-family: inherit;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease;
}

.of-style-tone-option:hover {
  border-color: var(--of-border-strong);
}

.of-style-tone-option.is-selected {
  border-color: var(--of-accent);
  background: var(--of-accent-soft);
}

.of-style-tone-option-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 4px;
}

.of-style-tone-option-name {
  font-size: 13px;
  font-weight: 600;
}

.of-style-tone-check {
  color: var(--of-accent);
  display: inline-flex;
}

.of-style-tone-option-desc {
  margin: 0;
  font-size: 11.5px;
  color: var(--of-text-muted);
  line-height: 1.4;
}

.of-style-two-col {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 14px;
}

.of-style-subpanel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border-radius: 10px;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
}

.of-style-control-group {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.of-style-control-label {
  font-size: 12.5px;
  font-weight: 550;
  color: var(--of-text);
}

.of-style-toggle-list {
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.of-style-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.of-style-toggle-text {
  min-width: 0;
}

.of-style-toggle-label {
  display: block;
  font-size: 12.5px;
  font-weight: 550;
  cursor: pointer;
}

.of-style-toggle-desc {
  margin: 2px 0 0;
  font-size: 11.5px;
  color: var(--of-text-muted);
  line-height: 1.35;
}

.of-style-switch {
  width: 40px;
  height: 22px;
  border-radius: 999px;
  border: 1px solid var(--of-border-strong);
  background: var(--of-surface);
  padding: 2px;
  cursor: pointer;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  transition: background-color 140ms ease, border-color 140ms ease;
}

.of-style-switch-sm {
  width: 34px;
  height: 20px;
}

.of-style-switch.is-checked {
  background: var(--of-accent);
  border-color: var(--of-accent);
}

.of-style-switch-thumb {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
  transform: translateX(0);
  transition: transform 140ms ease;
}

.of-style-switch-sm .of-style-switch-thumb {
  width: 14px;
  height: 14px;
}

.of-style-switch.is-checked .of-style-switch-thumb {
  transform: translateX(18px);
}

.of-style-switch-sm.is-checked .of-style-switch-thumb {
  transform: translateX(14px);
}

.of-style-helper-text {
  margin: 0;
  font-size: 12px;
  color: var(--of-text-muted);
  line-height: 1.4;
}

.of-style-app-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.of-style-empty-apps {
  font-size: 12px;
  color: var(--of-text-tertiary);
}

.of-style-app-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 8px;
  border-radius: 7px;
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  font-size: 12px;
  font-weight: 500;
}

.of-style-app-chip.is-bundle {
  font-family: var(--hub-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 11px;
  color: var(--of-text-muted);
}

.of-style-chip-remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--of-text-tertiary);
  cursor: pointer;
}

.of-style-chip-remove:hover {
  color: var(--of-danger);
  background: rgba(255, 59, 48, 0.1);
}

.of-style-add-app-form {
  display: flex;
  align-items: center;
  gap: 8px;
}

.of-style-app-input {
  height: 30px;
  font-size: 12.5px;
}

.of-style-error-text {
  margin: 0;
  font-size: 11.5px;
  color: var(--of-danger);
}

.of-style-textarea {
  width: 100%;
  padding: 9px 11px;
  border-radius: 8px;
  border: 1px solid var(--of-border-strong);
  background: var(--of-surface);
  color: var(--of-text);
  font-family: inherit;
  font-size: 12.5px;
  line-height: 1.45;
  resize: vertical;
  outline: none;
}

.of-style-textarea:focus {
  border-color: var(--of-accent);
  box-shadow: var(--hub-focus-ring, 0 0 0 3px rgba(0, 122, 255, 0.28));
}

.of-style-preview-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 10px;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
}

.of-style-preview-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.of-style-preview-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 12px;
}

.of-style-preview-col {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.of-style-preview-label {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--of-text-tertiary);
}

.of-style-preview-input {
  min-height: 88px;
}

.of-style-preview-output {
  min-height: 88px;
  padding: 9px 11px;
  border-radius: 8px;
  border: 1px solid var(--of-border);
  background: var(--of-surface);
  color: var(--of-text);
  font-size: 12.5px;
  line-height: 1.5;
  white-space: pre-wrap;
  user-select: text;
}

@media (max-width: 640px) {
  .of-style-cards-grid {
    grid-template-columns: repeat(auto-fill, minmax(155px, 1fr));
  }

  .of-style-tab {
    min-width: 105px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .of-style-context-card,
  .of-style-tab,
  .of-style-tone-option,
  .of-style-switch,
  .of-style-switch-thumb {
    transition: none !important;
  }
}
`;export{j as StyleView,j as default};