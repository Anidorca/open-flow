import{c as e,n as t,s as n,t as r}from"./index-DMm15UJ0.js";var i=e(n(),1),a=r(),o=`open-flow:t3-notes:v1`,s=`open-flow:t3-bot-config:v1`,c=24,l=44,u=200,d=16,f={endpointUrl:``,apiToken:``,channel:`#t3-notes`,authorName:``,autoIncludeRaw:!0},p=[{value:`structured-prompt`,label:`Structured Prompt`,description:`Role, objective, focus keywords, steps & expected output`},{value:`engineering-task`,label:`Engineering Task`,description:`Problem, scope, implementation plan & done criteria`},{value:`t3-note`,label:`T3 Note`,description:`TL;DR summary, key context, action checklist & questions`},{value:`concise-brief`,label:`Concise Brief`,description:`Tightened filler-free prose with clear takeaways`}],m=[{value:`standard`,label:`Standard`},{value:`technical`,label:`Technical`},{value:`executive`,label:`Executive`},{value:`direct`,label:`Direct`}],ee={action:[`Implement`,`Debug`,`Refactor`,`Research`,`Summarize`,`Action Items`,`Architecture`,`Code Review`,`Plan`,`Write Spec`],format:[`Step-by-step`,`Concise`,`Checklist`,`Bullet Points`,`Acceptance Criteria`,`Technical`,`TL;DR`,`Examples Included`],context:[`Urgent`,`P0`,`Follow-up`,`Decision`,`Blocker`,`Frontend`,`Backend`,`API`,`UX`,`Test Coverage`]},h=new Set(`a.about.above.after.again.against.all.also.am.an.and.any.are.as.at.be.because.been.before.being.below.between.both.but.by.can.could.did.do.does.doing.done.down.during.each.else.even.every.few.for.from.further.get.got.had.has.have.having.he.her.here.hers.herself.him.himself.his.how.however.i.if.in.into.is.it.its.itself.just.kind.know.let.like.likely.literally.make.many.may.me.mean.might.more.most.much.must.my.myself.need.needs.no.nor.not.now.of.off.often.ok.okay.on.once.only.or.other.our.ours.ourselves.out.over.own.really.right.said.same.say.see.she.should.since.so.some.something.sort.still.such.sure.take.than.that.the.their.theirs.them.themselves.then.there.these.they.thing.things.think.this.those.though.through.to.too.try.uh.um.under.until.up.us.use.used.using.very.want.was.way.we.well.were.what.when.where.which.while.who.whom.why.will.with.would.yeah.yes.you.your.yours.yourself.add.check.come.find.fix.give.going.help.keep.look.put.set.show.start.stop.tell.work`.split(`.`)),te=`Um, hey so I was thinking about the authentication flow on the mobile onboarding screen. Right now when users sign in with Google, uh, it takes like four seconds and sometimes the session token doesn't refresh properly. We need to add a clean loading skeleton, check why the OAuth callback retries twice, and make sure we don't break existing email magic link logins. Also can we add unit tests for the token refresh edge cases before Friday's release?`;function g(e){return typeof e==`object`&&!!e}function ne(){if(typeof window<`u`)return window}function _(){let e=ne();return e?.openflow??e?.openFlow??e?.electronAPI}function v(e){let t=e.trim();return t?t.split(/\s+/).length:0}function re(e){let t=Math.max(0,Math.floor(e)),n=Math.floor(t/60),r=t%60;return`${String(n).padStart(2,`0`)}:${String(r).padStart(2,`0`)}`}function ie(e){let t=e.trim();if(!t)return null;try{let e=new URL(t);return e.protocol!==`http:`&&e.protocol!==`https:`?null:e.toString()}catch{return null}}function y(e){return e.replace(/\s+/g,` `).trim().slice(0,l)}function b(e){return!e||!e.trim()?``:e.replace(/\r\n?/g,`
`).split(`
`).map(e=>{let t=e.trim();return!t||(t=t.replace(/\b(um+|uh+|er+|ah+|hmm+)\b[,\s]*/gi,` `).replace(/(?:^|[,\s])(you know|i mean|sort of|kind of|basically|literally)(?:[,\s]|$)/gi,` `).replace(/\b([a-zA-Z]{2,})\s+\1\b/gi,`$1`),!(t=t.replace(/\s+([,.;:!?])/g,`$1`).replace(/([,.;:!?])([^\s\d"'”’)\]])/g,`$1 $2`).replace(/,\s*([.!?])/g,`$1`).replace(/^[,\s]+/,``).replace(/\s{2,}/g,` `).trim()))?``:(t=t.replace(/(^|[.!?]\s+)([a-z])/g,(e,t,n)=>`${t}${n.toUpperCase()}`),/[.!?…:]$/.test(t)||(t=`${t}.`),t)}).filter(Boolean).join(`
`)}function ae(e,t=[],n=12){let r=e.trim();if(!r)return[];let i=new Map,a=(e,t)=>{let n=y(e);if(!n||n.length<2)return;let r=n.toLowerCase();if(h.has(r))return;let a=i.get(r);a?(a.score+=t,/^[A-Z]/.test(n)&&!/^[A-Z]/.test(a.label)&&(a.label=n)):i.set(r,{label:n,score:t})},o=r.toLowerCase();for(let e of t){let t=y(e);t.length>=2&&o.includes(t.toLowerCase())&&a(t,6)}for(let[e,t,n]of[[/\b(bug|crash|error|exception|fail|broken|issue|retry|retries|debug|timeout|hang|freeze)\b/i,`Debug`,4],[/\b(test|tests|unit test|vitest|jest|coverage|spec)\b/i,`Test Coverage`,4],[/\b(auth|oauth|login|token|session|security|permission)\b/i,`Auth & Security`,4],[/\b(ui|ux|screen|layout|button|skeleton|modal|css|onboarding)\b/i,`UX / UI`,4],[/\b(api|endpoint|webhook|request|fetch|payload|backend|server)\b/i,`API`,4],[/\b(urgent|asap|friday|deadline|blocker|critical|immediately)\b/i,`Priority`,3.5],[/\b(refactor|cleanup|clean up|performance|slow|latency|optimize)\b/i,`Performance`,3.5],[/\b(plan|roadmap|steps|architecture|design)\b/i,`Architecture`,3.5]])e.test(r)&&a(t,n);let s=r.match(/[A-Za-z0-9][A-Za-z0-9._/-]{1,32}/g)??[],c=[];for(let e=0;e<s.length;e+=1){let t=s[e].replace(/^[._/-]+|[.,!?;:'")\]_/-]+$/g,``);if(t.length<3&&!/^[A-Z0-9]{2,4}$/.test(t))continue;let n=t.toLowerCase();if(h.has(n))continue;c.push(t);let r=1.2;/^[A-Z0-9]{2,}$/.test(t)?r+=2.6:/^[A-Z][a-z]/.test(t)&&e>0&&(r+=1.6),/[A-Z].*[A-Z]|[_/-]/.test(t)&&(r+=1.5),a(/^[A-Z0-9]{2,}$/.test(t)||/[A-Z]/.test(t)?t:t.charAt(0).toUpperCase()+t.slice(1),r)}for(let e=0;e<c.length-1;e+=1){let t=c[e],n=c[e+1];if(t.length<3||n.length<3||h.has(t.toLowerCase())||h.has(n.toLowerCase()))continue;let i=`${t} ${n}`;if(i.length<=28){let e=i.replace(/[.*+?^${}()|[\]\\]/g,`\\$&`),o=(r.match(new RegExp(e,`gi`))??[]).length;(o>=2||/^[A-Z]/.test(t)||/^[A-Z]/.test(n))&&a(i.replace(/\b[a-z]/g,e=>e.toUpperCase()),o>=2?4.2:2.1)}}return Array.from(i.values()).sort((e,t)=>t.score-e.score||e.label.localeCompare(t.label)).slice(0,n).map(e=>e.label)}function oe(e,t=[]){let n=b(e);if(n){let e=n.split(/(?<=[.!?])\s+|\n+/)[0]?.replace(/^(hey|hi|hello|so|well|note to self|quick note)[,\s]+/i,``).replace(/[.!?]+$/,``).trim();if(e){let t=e.split(/\s+/).slice(0,8),n=t.join(` `);if(n.length>=4){let r=n.charAt(0).toUpperCase()+n.slice(1);return t.length>=8&&e.split(/\s+/).length>8?`${r}…`:r}}}return t.length>0?`${t.slice(0,3).join(` · `)} Note`:`Untitled Voice Prompt`}function se(e){return e.replace(/^(also|and|plus|then|so|additionally|meanwhile)[,\s]+/i,``).replace(/^([a-z])/,(e,t)=>t.toUpperCase())}function ce(e){let t=Array.from(new Set(e.keywords.map(y).filter(e=>e.length>0))).slice(0,c),n=b(e.rawText),r=n.trim()?n.split(/(?<=[.!?])\s+|\n+/).map(e=>e.trim()).filter(Boolean):[],i=e.titleHint?.trim()||oe(n||e.rawText,t);if(r.length===0)return{title:i,prompt:`# ${i}

**Focus Keywords:** ${t.length>0?t.join(`, `):`None selected`}

Add or record a voice message to generate a structured prompt.`,objective:`Add or record a voice message.`,actionItems:[],constraints:[],questions:[],keywords:t,engine:`local`,providerLabel:`Smart Local Polish`};let a=[],o=[],s=[],l=[],u=/\?$|^(how|what|why|when|where|who|which|whether|can we|should we|could we|do we)\b/i,d=/\b(don't|do not|never|avoid|without|must not|make sure|ensure|only|before|by\s+\w+|keep existing|preserve)\b/i,f=/\b(need to|should|must|have to|let's|please|add|build|create|fix|check|investigate|update|remove|refactor|implement|write|send|prepare|schedule|deploy|test|verify|review|polish)\b/i;for(let e of r){let t=se(e);if(u.test(t)){let e=t.endsWith(`?`)?t:`${t.replace(/[.!]+$/,``)}?`;a.push(e),f.test(t)&&s.push(e.replace(/\?$/,`.`))}else d.test(t)&&o.push(t),f.test(t)?s.push(t):d.test(t)||l.push(t)}let p=l[0]??s[0]??r[0]??n,m=l.filter(e=>e!==p),ee=t.length>0?t.map(e=>`\`${e}\``).join(` · `):`_None specified_`,h=e.customInstruction?.trim(),te={standard:`Act as a clear, thoughtful assistant helping execute the request below accurately.`,technical:`Act as a senior software engineer focused on correctness, edge cases, and maintainability.`,executive:`Act as a concise strategic advisor prioritizing decisions, impact, and next steps.`,direct:`Respond directly and concisely with actionable output and zero fluff.`},g=``;if(e.format===`t3-note`){let t=[`# ${i}`,``,`**Keywords:** ${ee}  `,`**Tone:** ${e.tone.charAt(0).toUpperCase()+e.tone.slice(1)}`,``,`## TL;DR Summary`,p];m.length>0&&t.push(``,`## Key Context`,...m.map(e=>`- ${e}`)),s.length>0&&t.push(``,`## Action Items`,...s.map(e=>`- [ ] ${e}`)),o.length>0&&t.push(``,`## Guardrails & Constraints`,...o.map(e=>`- ${e}`)),a.length>0&&t.push(``,`## Open Questions`,...a.map(e=>`- ${e}`)),h&&t.push(``,`## Additional Guidance`,h),g=t.join(`
`)}else if(e.format===`engineering-task`){let e=[`# Task: ${i}`,``,`## Problem & Context`,[p,...m].join(` `),``,`## Focus Keywords & Scope`,t.length>0?t.map(e=>`- ${e}`).join(`
`):`- General implementation`,``,`## Requirements`,...s.length>0?s.map((e,t)=>`${t+1}. ${e}`):[`1. ${p}`]];o.length>0&&e.push(``,`## Constraints & Non-Regressions`,...o.map(e=>`- ${e}`)),a.length>0&&e.push(``,`## Open Questions to Resolve`,...a.map(e=>`- ${e}`)),h&&e.push(``,`## Additional Instructions`,h),e.push(``,`## Acceptance Criteria`,`- All listed requirements are implemented and verified.`,`- Edge cases and existing behavior remain intact.`,`- Report concrete verification output before finishing.`),g=e.join(`
`)}else if(e.format===`concise-brief`){let e=[`**${i}**`,`Keywords: ${t.length>0?t.join(`, `):`General`}`,``,n];s.length>0&&e.push(``,`Next steps:`,...s.map(e=>`- ${e}`)),h&&e.push(``,`Guidance: ${h}`),g=e.join(`
`)}else{let n=[`# ${i}`,``,`## Role & Tone`,te[e.tone],``,`## Objective`,p];m.length>0&&n.push(``,`## Background Context`,...m.map(e=>`- ${e}`)),n.push(``,`## Focus Keywords`,t.length>0?t.map(e=>`- **${e}**`).join(`
`):`- General clarity and completeness`),s.length>0&&n.push(``,`## Requested Actions`,...s.map((e,t)=>`${t+1}. ${e}`)),o.length>0&&n.push(``,`## Constraints`,...o.map(e=>`- ${e}`)),a.length>0&&n.push(``,`## Questions to Address`,...a.map(e=>`- ${e}`)),h&&n.push(``,`## Additional Guidance`,h),n.push(``,`## Expected Output`,e.tone===`direct`?`Provide a concise, actionable answer covering every requested action and keyword above.`:`Provide a clear, well-structured response that addresses the objective, incorporates the focus keywords, and respects all constraints.`),g=n.join(`
`)}return{title:i,prompt:g,objective:p,actionItems:s,constraints:o,questions:a,keywords:t,engine:`local`,providerLabel:`Smart Local Polish`}}function le(e,t){return{id:e.id,title:e.title,content:e.polishedPrompt,rawText:t.autoIncludeRaw?e.rawText:``,keywords:[...e.keywords],format:e.format,tone:e.tone,channel:e.channel||t.channel||`#t3-notes`,author:t.authorName.trim()||`Open Flow User`,source:`open-flow-transform`,createdAt:new Date(e.createdAt).toISOString(),createdAtMs:e.createdAt,metadata:{wordCountRaw:v(e.rawText),wordCountPolished:v(e.polishedPrompt),polishEngine:e.polishEngine}}}function ue(e){let t=e.keywords.length>0?e.keywords.map(e=>`#${e.replace(/\s+/g,`-`)}`).join(` `):``;return`${[`> T3 Note · Channel: ${e.channel||`#t3-notes`} · Created: ${new Date(e.createdAt).toLocaleString()}`,t?`> Tags: ${t}`:``].filter(Boolean).join(`
`)}

${e.polishedPrompt.trim()}
`}function de(){try{if(typeof window>`u`)return[];let e=window.localStorage.getItem(o);if(!e)return[];let t=JSON.parse(e);return Array.isArray(t)?t.filter(e=>g(e)&&typeof e.id==`string`&&typeof e.title==`string`&&typeof e.polishedPrompt==`string`):[]}catch{return[]}}function et(e){try{if(typeof window>`u`)return;window.localStorage.setItem(o,JSON.stringify(e.slice(0,u)))}catch{}}function tt(){try{if(typeof window>`u`)return{...f};let e=window.localStorage.getItem(s);if(!e)return{...f};let t=JSON.parse(e);return g(t)?{endpointUrl:typeof t.endpointUrl==`string`?t.endpointUrl:``,apiToken:typeof t.apiToken==`string`?t.apiToken:``,channel:typeof t.channel==`string`&&t.channel.trim()?t.channel:`#t3-notes`,authorName:typeof t.authorName==`string`?t.authorName:``,autoIncludeRaw:typeof t.autoIncludeRaw!=`boolean`||t.autoIncludeRaw}:{...f}}catch{return{...f}}}function nt(e){try{if(typeof window>`u`)return;window.localStorage.setItem(s,JSON.stringify(e))}catch{}}function rt(e){return typeof crypto<`u`&&typeof crypto.randomUUID==`function`?`${e}_${crypto.randomUUID()}`:`${e}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,8)}`}async function it(e){if(!e)return!1;try{if(typeof navigator<`u`&&navigator.clipboard?.writeText)return await navigator.clipboard.writeText(e),!0}catch{}try{if(typeof document<`u`){let t=document.createElement(`textarea`);t.value=e,t.setAttribute(`readonly`,`true`),t.style.position=`fixed`,t.style.opacity=`0`,document.body.appendChild(t),t.select();let n=document.execCommand(`copy`);return t.remove(),n}}catch{}return!1}async function at(e,t){let n=t.formatting,r=t.transcription,i=n.llmProvider;if(!i||i===`none`)return null;let a=[`You transform messy spoken voice messages into crisp, structured prompts or T3 notes.`,`Format: ${e.format}`,`Tone: ${e.tone}`,e.keywords.length>0?`Focus keywords that MUST be woven in and highlighted: ${e.keywords.join(`, `)}`:`No extra keywords forced.`,e.customInstruction?.trim()?`Additional guidance: ${e.customInstruction.trim()}`:``,`Return only clean Markdown starting with a # Title heading. Do not invent facts absent from the voice message.`].filter(Boolean).join(`
`),o=`Raw voice message:
"""
${e.rawText.trim()}
"""`,s=new AbortController,c=window.setTimeout(()=>s.abort(),2e4);try{if(i===`openai`||i===`groq`||i===`custom`){let e=i===`groq`?r.groqApiKey:r.openaiApiKey,t=i===`groq`?`https://api.groq.com/openai/v1/chat/completions`:i===`custom`?ie(n.customLlmEndpointUrl):`https://api.openai.com/v1/chat/completions`;if(!t||i!==`custom`&&!e.trim())return null;let c={"Content-Type":`application/json`};e.trim()&&(c.Authorization=`Bearer ${e.trim()}`);let l=await fetch(t,{method:`POST`,headers:c,signal:s.signal,body:JSON.stringify({model:n.llmModel||(i===`groq`?`llama-3.3-70b-versatile`:`gpt-4o-mini`),temperature:.25,messages:[{role:`system`,content:a},{role:`user`,content:o}]})});if(!l.ok)throw Error(`LLM HTTP ${l.status}`);let u=await l.json();return g(u)&&Array.isArray(u.choices)&&g(u.choices[0])&&g(u.choices[0].message)&&typeof u.choices[0].message.content==`string`?{prompt:u.choices[0].message.content.trim(),providerLabel:`${i} (${n.llmModel||`default`})`}:null}if(i===`anthropic`){let e=n.anthropicApiKey.trim();if(!e)return null;let t=await fetch(`https://api.anthropic.com/v1/messages`,{method:`POST`,headers:{"Content-Type":`application/json`,"x-api-key":e,"anthropic-version":`2023-06-01`},signal:s.signal,body:JSON.stringify({model:n.llmModel||`claude-3-5-haiku-latest`,max_tokens:1400,system:a,messages:[{role:`user`,content:o}]})});if(!t.ok)throw Error(`Anthropic HTTP ${t.status}`);let r=await t.json();return g(r)&&Array.isArray(r.content)&&g(r.content[0])&&typeof r.content[0].text==`string`?{prompt:r.content[0].text.trim(),providerLabel:`anthropic (${n.llmModel||`claude`})`}:null}if(i===`ollama`){let e=ie(n.ollamaBaseUrl||`http://127.0.0.1:11434`);if(!e)return null;let t=`${e.replace(/\/+$/,``)}/api/chat`,r=await fetch(t,{method:`POST`,headers:{"Content-Type":`application/json`},signal:s.signal,body:JSON.stringify({model:n.llmModel||`llama3.2`,stream:!1,messages:[{role:`system`,content:a},{role:`user`,content:o}]})});if(!r.ok)throw Error(`Ollama HTTP ${r.status}`);let i=await r.json();return g(i)&&g(i.message)&&typeof i.message.content==`string`?{prompt:i.message.content.trim(),providerLabel:`ollama (${n.llmModel||`local`})`}:null}}finally{window.clearTimeout(c)}return null}function ot(e){let t=Math.max(0,Math.floor((Date.now()-e)/1e3));if(t<15)return`Just now`;if(t<60)return`${t}s ago`;let n=Math.floor(t/60);if(n<60)return`${n}m ago`;let r=Math.floor(n/60);return r<24?`${r}h ago`:new Date(e).toLocaleDateString(void 0,{month:`short`,day:`numeric`})}function st(){return a.jsxs(`svg`,{width:`15`,height:`15`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`1.9`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[a.jsx(`rect`,{x:`9`,y:`2`,width:`6`,height:`11`,rx:`3`}),a.jsx(`path`,{d:`M5 10a7 7 0 0 0 14 0`}),a.jsx(`path`,{d:`M12 17v4`}),a.jsx(`path`,{d:`M8 21h8`})]})}function ct(){return a.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 24 24`,fill:`currentColor`,"aria-hidden":`true`,children:a.jsx(`rect`,{x:`6`,y:`6`,width:`12`,height:`12`,rx:`2.5`})})}function lt(){return a.jsxs(`svg`,{width:`15`,height:`15`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`1.8`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[a.jsx(`path`,{d:`m12 3 1.9 5.3L19 10.2l-5.1 1.9L12 17.4l-1.9-5.3L5 10.2l5.1-1.9Z`}),a.jsx(`path`,{d:`M19 3v4`}),a.jsx(`path`,{d:`M21 5h-4`})]})}function ut(){return a.jsxs(`svg`,{width:`14`,height:`14`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`1.85`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[a.jsx(`path`,{d:`m22 2-7 20-4-9-9-4Z`}),a.jsx(`path`,{d:`M22 2 11 13`})]})}function dt(){return a.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`1.8`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:a.jsx(`path`,{d:`M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z`})})}function en(){return a.jsxs(`svg`,{width:`14`,height:`14`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`1.8`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[a.jsx(`rect`,{x:`9`,y:`9`,width:`13`,height:`13`,rx:`2`}),a.jsx(`path`,{d:`M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1`})]})}function tn(){return a.jsxs(`svg`,{width:`14`,height:`14`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`1.8`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[a.jsx(`path`,{d:`M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2`}),a.jsx(`rect`,{x:`8`,y:`2`,width:`8`,height:`4`,rx:`1`})]})}function nn(){return a.jsxs(`svg`,{width:`15`,height:`15`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`1.8`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[a.jsx(`rect`,{x:`4`,y:`8`,width:`16`,height:`12`,rx:`3`}),a.jsx(`path`,{d:`M12 4v4`}),a.jsx(`circle`,{cx:`12`,cy:`3`,r:`1`}),a.jsx(`circle`,{cx:`9.5`,cy:`14`,r:`1`,fill:`currentColor`}),a.jsx(`circle`,{cx:`14.5`,cy:`14`,r:`1`,fill:`currentColor`})]})}function rn(){return a.jsxs(`svg`,{width:`13.5`,height:`13.5`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`1.8`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[a.jsx(`path`,{d:`M3 6h18`}),a.jsx(`path`,{d:`M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2`}),a.jsx(`path`,{d:`M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6`})]})}function an(){return a.jsxs(`svg`,{width:`14`,height:`14`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`1.8`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[a.jsx(`path`,{d:`M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4`}),a.jsx(`polyline`,{points:`7 10 12 15 17 10`}),a.jsx(`line`,{x1:`12`,y1:`15`,x2:`12`,y2:`3`})]})}function on({initialRawText:e=``,initialKeywords:n=[],initialFormat:r=`structured-prompt`,initialNotes:o,initialBotConfig:s,onPolish:l,onSaveNote:f,onSendToT3NoteBot:h,onStartRecording:b,onStopRecording:se,className:on=``}){let cn=i.useId(),ln=i.useId(),un=i.useId(),dn=i.useId(),[x,S]=i.useState(e),[er,C]=i.useState(``),[tr,nr]=i.useState(!0),[w,T]=i.useState(()=>Array.from(new Set(n.map(y).filter(Boolean))).slice(0,c)),[rr,ir]=i.useState(``),[ar,or]=i.useState(`suggested`),[E,sr]=i.useState(r),[D,cr]=i.useState(`standard`),[lr,ur]=i.useState(`local`),[dr,ei]=i.useState(``),[ti,ni]=i.useState(!1),[O,k]=i.useState(``),[A,j]=i.useState(``),[ri,ii]=i.useState(`local`),[ai,oi]=i.useState(`Smart Local Polish`),[si,ci]=i.useState(`edit`),[M,li]=i.useState(!1),[ui,N]=i.useState(!1),[P,F]=i.useState(!1),[di,ea]=i.useState(0),[ta,I]=i.useState(()=>Array.from({length:d},()=>.14)),[na,L]=i.useState(null),[ra,ia]=i.useState(null),[aa,oa]=i.useState([]),[sa,ca]=i.useState([]),[la,ua]=i.useState(!1),[da,eo]=i.useState(null),[to,no]=i.useState(!1),[R,ro]=i.useState(()=>({...tt(),...s})),[io,ao]=i.useState(!1),[z,oo]=i.useState(()=>o?[...o]:de()),[B,V]=i.useState(null),[so,co]=i.useState(!1),[lo,uo]=i.useState(``),[es,ts]=i.useState(`all`),[ns,rs]=i.useState(null),H=i.useRef(!0),U=i.useRef(!1),W=i.useRef(null),G=i.useRef(null),K=i.useRef(null),q=i.useRef(null),J=i.useRef(null),Y=i.useCallback((e,t)=>{if(!H.current)return;q.current!==null&&window.clearTimeout(q.current);let n=Date.now();rs({id:n,kind:e,text:t}),q.current=window.setTimeout(()=>{H.current&&rs(e=>e?.id===n?null:e),q.current=null},4200)},[]),X=i.useCallback(e=>{let t=e.trim();t&&(S(e=>{if(!tr||!e.trim())return t;let n=e.endsWith(`
`)?``:` `;return`${e.trimEnd()}${n}${t}`}),N(!0))},[tr]);i.useEffect(()=>{H.current=!0;let e=_();no(!!e?.text?.inject),(async()=>{if(e)try{let[t,n,r]=await Promise.all([e.dictionary?.list?.().catch(()=>null),e.transcripts?.list?.({limit:8}).catch(()=>null),e.settings?.get?.().catch(()=>null)]);if(!H.current)return;if(Array.isArray(t)){let e=t.map(e=>g(e)&&typeof e.phrase==`string`?e.phrase:``).filter(Boolean);oa(e)}if(Array.isArray(n)){let e=n.filter(e=>g(e)&&typeof e.id==`string`&&(typeof e.formattedText==`string`||typeof e.rawText==`string`));ca(e)}g(r)&&g(r.formatting)&&(eo(r),typeof r.formatting.llmProvider==`string`&&r.formatting.llmProvider!==`none`&&ur(`ai`))}catch{}})();let t=[];if(e?.events?.onPartialTranscript){let n=e.events.onPartialTranscript(e=>{H.current&&U.current&&g(e)&&typeof e.text==`string`&&C(e.text)});typeof n==`function`&&t.push(n)}if(e?.events?.onTranscriptCreated){let n=e.events.onTranscriptCreated(e=>{if(H.current&&K.current===`bridge`){if(g(e)){let t=typeof e.formattedText==`string`&&e.formattedText.trim()?e.formattedText:typeof e.rawText==`string`?e.rawText:``;t&&X(t)}C(``),F(!1),U.current=!1,K.current=null}});typeof n==`function`&&t.push(n)}if(e?.events?.onAudioLevel){let n=e.events.onAudioLevel(e=>{if(H.current&&U.current&&g(e)){let t=e.bands;if(Array.isArray(t)&&t.length>0){let e=Array.from({length:d},(e,n)=>{let r=Number(t[n%t.length]??.15);return Math.max(.1,Math.min(1,Number.isFinite(r)?r:.15))});I(e)}else if(typeof e.level==`number`){let t=Math.max(.1,Math.min(1,e.level));I(e=>e.map((e,n)=>{let r=.65+.35*Math.sin(Date.now()/110+n*.7);return Math.max(.1,Math.min(1,t*r))}))}}});typeof n==`function`&&t.push(n)}if(e?.events?.onError){let n=e.events.onError(e=>{if(!H.current||K.current!==`bridge`)return;let t=g(e)&&typeof e.message==`string`?e.message:`Dictation error`;L(t),F(!1),U.current=!1,K.current=null});typeof n==`function`&&t.push(n)}return()=>{H.current=!1,U.current=!1;for(let e of t)try{e()}catch{}if(W.current){try{W.current.stop()}catch{}W.current=null}G.current&&=(G.current.dispose().catch(()=>{}),null),q.current!==null&&window.clearTimeout(q.current),J.current&&=(URL.revokeObjectURL(J.current),null)}},[X]),i.useEffect(()=>{if(!P){ea(0),I(Array.from({length:d},()=>.14));return}let e=Date.now(),t=window.setInterval(()=>{ea(Math.floor((Date.now()-e)/1e3)),(K.current===`speech`||K.current===`custom`)&&I(e=>e.map((e,t)=>Math.max(.14,Math.min(.92,.3+.45*Math.abs(Math.sin(Date.now()/180+t*.6))))))},220);return()=>window.clearInterval(t)},[P]),i.useEffect(()=>{o===void 0&&et(z)},[z,o]);let is=i.useMemo(()=>ae(x,aa,12),[x,aa]),as=i.useMemo(()=>new Set(w.map(e=>e.toLowerCase())),[w]),os=i.useCallback(e=>{let t=y(e);t&&(T(e=>{let n=t.toLowerCase();return e.some(e=>e.toLowerCase()===n)?e.filter(e=>e.toLowerCase()!==n):e.length>=c?e:[...e,t]}),N(!0))},[]),ss=i.useCallback(()=>{let e=rr.split(`,`).map(y).filter(Boolean);e.length!==0&&(T(t=>{let n=[...t],r=new Set(t.map(e=>e.toLowerCase()));for(let t of e){if(n.length>=c)break;let e=t.toLowerCase();r.has(e)||(r.add(e),n.push(t))}return n}),ir(``),N(!0))},[rr]),cs=i.useCallback(async()=>{let e=K.current;if(U.current=!1,F(!1),C(``),e===`custom`&&se){K.current=null;try{let e=await se();typeof e==`string`&&e.trim()&&X(e)}catch(e){let t=e instanceof Error?e.message:`Unable to stop recording`;L(t)}return}if(e===`speech`&&W.current){K.current=null;try{W.current.stop()}catch{}W.current=null;return}if(e===`audio`&&G.current){K.current=null;try{let e=await G.current.stop();J.current&&URL.revokeObjectURL(J.current);let t=URL.createObjectURL(e.blob);J.current=t,H.current&&(ia(t),L(`Audio clip captured. Paste/type transcript below or configure STT in Settings.`))}catch(e){let t=e instanceof Error?e.message:`Audio capture stopped`;L(t)}finally{await G.current.dispose().catch(()=>{}),G.current=null}return}let t=_();if(e===`bridge`&&t?.dictation?.stop){K.current=null;try{let e=await t.dictation.stop();if(g(e)){let t=typeof e.formattedText==`string`&&e.formattedText.trim()?e.formattedText:typeof e.rawText==`string`?e.rawText:``;t&&X(t)}}catch(e){let t=e instanceof Error?e.message:`Unable to stop dictation`;L(t)}}},[X,se]),ls=i.useCallback(async()=>{if(L(null),b){try{K.current=`custom`,U.current=!0,F(!0),await b()}catch(e){U.current=!1,F(!1),K.current=null,L(e instanceof Error?e.message:`Unable to start recording`)}return}let e=_();if(e?.dictation?.start)try{K.current=`bridge`,U.current=!0,F(!0),await e.dictation.start({mode:`toggle`});return}catch{U.current=!1,F(!1),K.current=null}let n=ne(),r=n?.SpeechRecognition??n?.webkitSpeechRecognition;if(r)try{let e=new r;e.continuous=!0,e.interimResults=!0,e.lang=typeof navigator<`u`&&navigator.language||`en-US`,e.onresult=e=>{let t=``,n=``;for(let r=e.resultIndex;r<e.results.length;r+=1){let i=e.results[r],a=i?.[0]?.transcript??``;i?.isFinal?t+=a:n+=a}t.trim()&&X(t),H.current&&C(n)},e.onerror=e=>{if(!H.current)return;let t=e.error||e.message||`microphone error`;L(`Speech capture stopped (${t}). You can paste or type your message below.`),U.current=!1,F(!1),C(``),K.current=null},e.onend=()=>{H.current&&(U.current=!1,F(!1),C(``),W.current=null,K.current=null)},W.current=e,K.current=`speech`,U.current=!0,F(!0),e.start();return}catch{W.current=null,U.current=!1,F(!1),K.current=null}if(typeof navigator<`u`&&typeof navigator.mediaDevices?.getUserMedia==`function`)try{let e=new t({format:`wav`,waveformBars:d});e.on(`level`,e=>{H.current&&U.current&&e.bars.length>0&&I(Array.from({length:d},(t,n)=>{let r=e.bars[n%e.bars.length]??.14;return Math.max(.1,Math.min(1,r))}))}),G.current=e,K.current=`audio`,U.current=!0,F(!0),await e.start();return}catch(e){G.current=null,U.current=!1,F(!1),K.current=null;let t=e instanceof Error?e.message:`Microphone unavailable`;L(`${t}. Paste or type your voice message below.`);return}L(`Live microphone recording is unavailable in this environment — paste or type your voice message below.`)},[X,b]),us=i.useCallback(()=>{P?cs():ls()},[P,ls,cs]),ds=i.useCallback(async()=>{try{if(typeof navigator>`u`||!navigator.clipboard?.readText){Y(`info`,`Use Cmd/Ctrl+V inside the voice message box to paste.`);return}let e=await navigator.clipboard.readText();if(!e.trim()){Y(`info`,`Clipboard is empty.`);return}X(e),Y(`success`,`Pasted voice message from clipboard.`)}catch{Y(`info`,`Clipboard access blocked — press Cmd/Ctrl+V inside the text box.`)}},[X,Y]),ec=i.useCallback(async e=>{let t=e.name.toLowerCase();if(t.endsWith(`.txt`)||t.endsWith(`.md`)){let t=await e.text();t.trim()&&(X(t),Y(`success`,`Loaded "${e.name}".`))}else if(/\.(wav|mp3|m4a|webm|ogg)$/i.test(t)){J.current&&URL.revokeObjectURL(J.current);let t=URL.createObjectURL(e);J.current=t,ia(t),Y(`info`,`Attached audio "${e.name}". Paste transcript or polish notes below.`)}else Y(`error`,`Unsupported file. Drop a .txt, .md, or audio file.`)},[X,Y]),Z=i.useCallback(async e=>{let t=e?.rawText??x,n=e?.keywords??w,r=e?.format??E,i=e?.tone??D,a=e?.customInstruction??dr;if(!t.trim())return Y(`info`,`Record or paste a voice message first.`),null;let o={rawText:t,keywords:n,format:r,tone:i,customInstruction:a,titleHint:O.trim()||void 0};li(!0);try{if(l){let e=await l(o);if(!H.current)return null;let t=ce(o),n=typeof e==`string`?{...t,prompt:e,engine:`custom`,providerLabel:`Custom Polish`}:{...t,...e,prompt:e.prompt??t.prompt,title:e.title??t.title,engine:e.engine??`custom`,providerLabel:e.providerLabel??`Custom Polish`};return k(n.title),j(n.prompt),ii(n.engine),oi(n.providerLabel||`Custom Polish`),N(!1),n}if(lr===`ai`){let e=da;if(!e){let t=await _()?.settings?.get?.().catch(()=>null);g(t)&&g(t.formatting)&&(e=t,H.current&&eo(e))}if(e)try{let r=await at(o,e);if(r&&r.prompt){let e=r.prompt.match(/^#\s+(.+)$/m),i=O.trim()||e?.[1]?.trim()||oe(t,n),a={...ce(o),title:i,prompt:r.prompt,engine:`llm`,providerLabel:r.providerLabel};return H.current&&(k(a.title),j(a.prompt),ii(`llm`),oi(r.providerLabel),N(!1),Y(`success`,`Polished with ${r.providerLabel}.`)),a}}catch{H.current&&Y(`info`,`AI provider unreachable — used Smart Local Polish instead.`)}else Y(`info`,`No LLM configured in Settings — using Smart Local Polish.`)}let e=ce(o);return H.current&&(k(e.title),j(e.prompt),ii(`local`),oi(`Smart Local Polish`),N(!1)),e}finally{H.current&&li(!1)}},[da,dr,l,lr,E,O,x,w,Y,D]),Q=i.useCallback(e=>{oo(t=>{let n=t.findIndex(t=>t.id===e.id);if(n>=0){let r=[...t];return r[n]=e,r}return[e,...t].slice(0,u)})},[]),tc=i.useCallback(async(e=!1)=>{let t=A.trim(),n=O.trim(),r=ri;if(!t||ui){if(!x.trim()&&!t)return Y(`info`,`Record or paste a voice message first.`),null;if(x.trim()){let e=await Z();e&&(t=e.prompt,n||=e.title,r=e.engine)}}if(!t)return Y(`info`,`Nothing to save yet.`),null;let i=Date.now(),a=!e&&B?z.find(e=>e.id===B)??null:null;return{id:a?a.id:rt(`t3note`),title:n||oe(x||t,w),rawText:x.trim(),polishedPrompt:t,keywords:[...w],format:E,tone:D,channel:R.channel.trim()||`#t3-notes`,status:a?.status??`saved`,polishEngine:r,createdAt:a?.createdAt??i,updatedAt:i,sentAt:a?.sentAt??null,endpointUsed:a?.endpointUsed??null,errorMessage:null}},[B,R.channel,ui,ri,z,A,E,O,x,Z,w,Y,D]),nc=i.useCallback(async(e=!1)=>{let t=await tc(e);if(!t)return;let n={...t,status:t.status===`sent`?`sent`:`saved`,errorMessage:null};try{if(f){let e=await f(n);if(e&&H.current){Q(e),V(e.id),Y(`success`,`Saved "${e.title}" to T3 Notes.`);return}}let e=_();e?.t3NoteBot?.save?await e.t3NoteBot.save(n):e?.notes?.save&&await e.notes.save(n)}catch{}H.current&&(Q(n),V(n.id),Y(`success`,`Saved "${n.title}" to T3 Notes.`))},[tc,f,Y,Q]),rc=i.useCallback(async e=>{co(!0);let t=le(e,R),n=_(),r=ie(R.endpointUrl);try{if(h){let n=await h(t,e);if(!(n===void 0||n===!0||g(n)&&n.ok!==!1)){let e=g(n)&&typeof n.message==`string`?n.message:`T3 note bot rejected the note.`;throw Error(e)}let r={...e,status:`sent`,sentAt:Date.now(),updatedAt:Date.now(),endpointUsed:`custom-handler`,errorMessage:null};H.current&&(Q(r),V(r.id),Y(`success`,`Sent "${r.title}" to T3 note bot.`));return}if(n?.t3NoteBot?.send||n?.notes?.send||n?.t3?.sendNote){let r=n.t3NoteBot?.send?await n.t3NoteBot.send(t):n.notes?.send?await n.notes.send(t):await n.t3.sendNote({id:e.id,title:e.title,body:e.polishedPrompt,rawTranscript:R.autoIncludeRaw?e.rawText:void 0,kind:e.format===`engineering-task`?`task`:e.format===`t3-note`?`meeting-note`:`note`,tags:[...e.keywords],project:e.channel,createdAt:e.createdAt});if(g(r)&&r.ok===!1)throw Error(typeof r.error==`string`?r.error:`T3 note bridge error`);let i={...e,status:`sent`,sentAt:Date.now(),updatedAt:Date.now(),endpointUsed:`ipc-bridge`,errorMessage:null};H.current&&(Q(i),V(i.id),Y(`success`,`Sent "${i.title}" to T3 note bot.`));return}if(r){let n=new AbortController,i=window.setTimeout(()=>n.abort(),15e3);try{let e={"Content-Type":`application/json`};R.apiToken.trim()&&(e.Authorization=`Bearer ${R.apiToken.trim()}`);let i=await fetch(r,{method:`POST`,headers:e,signal:n.signal,body:JSON.stringify(t)});if(!i.ok)throw Error(`T3 bot webhook returned HTTP ${i.status}`)}finally{window.clearTimeout(i)}let a={...e,status:`sent`,sentAt:Date.now(),updatedAt:Date.now(),endpointUsed:r,errorMessage:null};H.current&&(Q(a),V(a.id),Y(`success`,`Sent "${a.title}" to T3 note bot.`));return}if(n?.invoke)try{let t=await n.invoke(`t3:send-note`,{id:e.id,title:e.title,body:e.polishedPrompt,rawTranscript:R.autoIncludeRaw?e.rawText:void 0,kind:e.format===`engineering-task`?`task`:e.format===`t3-note`?`meeting-note`:`note`,tags:[...e.keywords],project:e.channel,createdAt:e.createdAt});if(!g(t)||t.ok!==!1){let t={...e,status:`sent`,sentAt:Date.now(),updatedAt:Date.now(),endpointUsed:`t3:send-note`,errorMessage:null};H.current&&(Q(t),V(t.id),Y(`success`,`Sent "${t.title}" to T3 note bot.`));return}}catch(e){let t=e instanceof Error?e.message:``;if(t&&!/unauthorized ipc|no handler registered/i.test(t))throw e}let i={...e,status:`saved`,updatedAt:Date.now(),endpointUsed:`local-vault`,errorMessage:null},a=await it(ue(i));H.current&&(Q(i),V(i.id),Y(`info`,a?`Saved to T3 Notes & copied to clipboard. Add a Bot Webhook URL in Bot Settings to auto-post.`:`Saved to T3 Notes. Configure a Bot Webhook URL in Bot Settings to auto-post.`))}catch(t){let n=t instanceof Error?t.message:`Failed to send to T3 note bot`,i={...e,status:`failed`,updatedAt:Date.now(),endpointUsed:r??`t3-note-bot`,errorMessage:n};H.current&&(Q(i),V(i.id),Y(`error`,`Send failed (note saved locally): ${n}`))}finally{H.current&&co(!1)}},[R,h,Y,Q]),ic=i.useCallback(async()=>{let e=await tc(!1);e&&await rc(e)},[tc,rc]),$=i.useCallback(e=>{ro(t=>{let n={...t,...e};return nt(n),n})},[]),ac=i.useCallback(async()=>{let e=A.trim();if(!e){Y(`info`,`Polish your voice message first.`);return}let t=await it(e);Y(t?`success`:`error`,t?`Polished prompt copied to clipboard.`:`Copy failed.`)},[A,Y]),oc=i.useCallback(async()=>{let e=A.trim();if(!e){Y(`info`,`Polish your voice message first.`);return}let t=_();if(!t?.text?.inject)Y(`info`,`Direct app injection requires the Open Flow desktop app.`);else try{let n=await t.text.inject(e);Y(n?`success`:`error`,n?`Injected into active app.`:`Injection failed.`)}catch{Y(`error`,`Unable to inject text into active app.`)}},[A,Y]),sc=i.useCallback(()=>{if(!A.trim()){Y(`info`,`Polish your voice message first.`);return}let e={id:B||`draft`,title:O.trim()||oe(x,w),rawText:x,polishedPrompt:A,keywords:w,format:E,tone:D,channel:R.channel||`#t3-notes`,status:`saved`,polishEngine:ri,createdAt:Date.now(),updatedAt:Date.now(),sentAt:null,endpointUsed:null,errorMessage:null},t=ue(e),n=e.title.toLowerCase().replace(/[^a-z0-9]+/g,`-`).replace(/^-|-$/g,``)||`t3-note`,r=new Blob([t],{type:`text/markdown;charset=utf-8`}),i=URL.createObjectURL(r),a=document.createElement(`a`);a.href=i,a.download=`${n}.md`,document.body.appendChild(a),a.click(),a.remove(),URL.revokeObjectURL(i),Y(`info`,`Downloaded ${n}.md`)},[B,R.channel,ri,A,E,O,x,w,Y,D]),cc=i.useCallback(e=>{V(e.id),S(e.rawText),k(e.title),j(e.polishedPrompt),T([...e.keywords]),sr(e.format),cr(e.tone),ii(e.polishEngine),N(!1),Y(`info`,`Loaded "${e.title}" into editor.`)},[Y]),lc=i.useCallback(e=>{oo(t=>t.filter(t=>t.id!==e)),V(t=>t===e?null:t)},[]),uc=i.useCallback(()=>{V(null),S(``),C(``),T([]),ir(``),k(``),j(``),ei(``),N(!1),L(null),J.current&&(URL.revokeObjectURL(J.current),J.current=null,ia(null))},[]),dc=i.useMemo(()=>{let e=lo.trim().toLowerCase();return z.filter(t=>es!==`all`&&t.status!==es?!1:!e||t.title.toLowerCase().includes(e)||t.polishedPrompt.toLowerCase().includes(e)||t.rawText.toLowerCase().includes(e)||t.keywords.some(t=>t.toLowerCase().includes(e)))},[z,es,lo]),el=i.useMemo(()=>v(x),[x]),tl=i.useMemo(()=>v(A),[A]),nl=!!ie(R.endpointUrl),rl=ar===`suggested`?is:ee[ar];return a.jsxs(`div`,{className:`of-tr-root ${on}`,onDragOver:e=>{e.preventDefault()},onDrop:e=>{e.preventDefault();let t=e.dataTransfer?.files?.[0];t&&ec(t)},children:[a.jsx(`style`,{children:sn}),a.jsxs(`header`,{className:`of-tr-header`,children:[a.jsxs(`div`,{children:[a.jsx(`h1`,{className:`of-tr-title`,children:`Transform & T3 Notes`}),a.jsx(`p`,{className:`of-tr-subtitle`,children:`Record or paste voice messages, pick focus keywords, polish into a structured prompt, and save or send directly to T3 note bot.`})]}),a.jsxs(`div`,{className:`of-tr-header-actions`,children:[a.jsxs(`button`,{type:`button`,className:`of-tr-btn ${io?`is-active`:``}`,"aria-expanded":io,onClick:()=>ao(e=>!e),children:[a.jsx(`span`,{className:`of-tr-dot ${nl?`is-connected`:`is-local`}`,"aria-hidden":`true`}),a.jsx(nn,{}),a.jsx(`span`,{children:`T3 Bot Settings`})]}),a.jsx(`button`,{type:`button`,className:`of-tr-btn`,onClick:uc,disabled:!x&&!A&&w.length===0,children:`Clear Workspace`})]})]}),ns&&a.jsxs(`div`,{className:`of-tr-toast of-tr-toast--${ns.kind}`,role:ns.kind===`error`?`alert`:`status`,children:[a.jsx(`span`,{children:ns.text}),a.jsx(`button`,{type:`button`,className:`of-tr-toast-close`,onClick:()=>rs(null),"aria-label":`Dismiss notification`,children:`×`})]}),io&&a.jsxs(`section`,{className:`of-tr-card of-tr-config-panel`,"aria-label":`T3 Note Bot settings`,children:[a.jsxs(`div`,{className:`of-tr-card-head`,children:[a.jsxs(`div`,{children:[a.jsxs(`h2`,{className:`of-tr-card-title`,children:[a.jsx(nn,{}),a.jsx(`span`,{children:`T3 Note Bot Connection`})]}),a.jsx(`p`,{className:`of-tr-card-desc`,children:`Configure an HTTP webhook for T3 note bot, or leave blank to save locally and copy formatted notes to clipboard.`})]}),a.jsx(`span`,{className:`of-tr-pill`,children:nl?`Webhook Ready`:`Local Vault + Clipboard`})]}),a.jsxs(`div`,{className:`of-tr-config-grid`,children:[a.jsxs(`label`,{className:`of-tr-field`,children:[a.jsx(`span`,{className:`of-tr-field-label`,children:`T3 Bot Webhook URL`}),a.jsx(`input`,{type:`url`,className:`of-tr-input`,placeholder:`https://your-t3-bot.example.com/notes`,value:R.endpointUrl,onChange:e=>$({endpointUrl:e.target.value})})]}),a.jsxs(`label`,{className:`of-tr-field`,children:[a.jsx(`span`,{className:`of-tr-field-label`,children:`Target Channel / Tag`}),a.jsx(`input`,{type:`text`,className:`of-tr-input`,placeholder:`#t3-notes`,value:R.channel,onChange:e=>$({channel:e.target.value})})]}),a.jsxs(`label`,{className:`of-tr-field`,children:[a.jsx(`span`,{className:`of-tr-field-label`,children:`Author Name`}),a.jsx(`input`,{type:`text`,className:`of-tr-input`,placeholder:`Open Flow User`,value:R.authorName,onChange:e=>$({authorName:e.target.value})})]}),a.jsxs(`label`,{className:`of-tr-field`,children:[a.jsx(`span`,{className:`of-tr-field-label`,children:`Bearer Token (optional)`}),a.jsx(`input`,{type:`password`,className:`of-tr-input`,placeholder:`Optional auth token`,value:R.apiToken,onChange:e=>$({apiToken:e.target.value})})]})]}),a.jsxs(`label`,{className:`of-tr-checkbox-row`,children:[a.jsx(`input`,{type:`checkbox`,checked:R.autoIncludeRaw,onChange:e=>$({autoIncludeRaw:e.target.checked})}),a.jsx(`span`,{children:`Include raw voice transcript alongside polished prompt in T3 bot payload`})]})]}),a.jsxs(`div`,{className:`of-tr-grid`,children:[a.jsxs(`div`,{className:`of-tr-col`,children:[a.jsxs(`section`,{className:`of-tr-card`,"aria-label":`Voice message input`,children:[a.jsxs(`div`,{className:`of-tr-card-head`,children:[a.jsxs(`div`,{children:[a.jsx(`span`,{className:`of-tr-step-badge`,children:`Step 1`}),a.jsx(`h2`,{className:`of-tr-card-title`,children:`Record or Paste Voice Message`})]}),a.jsx(`div`,{className:`of-tr-btn-group`,children:a.jsxs(`button`,{type:`button`,className:`of-tr-btn ${P?`of-tr-btn--recording`:`of-tr-btn--primary`}`,"aria-pressed":P,onClick:us,children:[P?a.jsx(ct,{}):a.jsx(st,{}),a.jsx(`span`,{children:P?`Stop (${re(di)})`:`Record Voice`})]})})]}),P&&a.jsxs(`div`,{className:`of-tr-waveform-bar`,role:`status`,"aria-live":`polite`,children:[a.jsxs(`span`,{className:`of-tr-live-pill`,children:[a.jsx(`span`,{className:`of-tr-live-dot`,"aria-hidden":`true`}),`Listening`]}),a.jsx(`div`,{className:`of-tr-wave-bars`,"aria-hidden":`true`,children:ta.map((e,t)=>a.jsx(`span`,{className:`of-tr-wave-col`,style:{height:`${Math.round(e*22)}px`}},t))}),a.jsx(`span`,{className:`of-tr-timer`,children:re(di)})]}),a.jsxs(`div`,{className:`of-tr-toolbar`,children:[a.jsxs(`button`,{type:`button`,className:`of-tr-btn of-tr-btn--sm`,onClick:()=>void ds(),children:[a.jsx(tn,{}),a.jsx(`span`,{children:`Paste`})]}),sa.length>0&&a.jsxs(`div`,{className:`of-tr-dropdown-wrap`,children:[a.jsxs(`button`,{type:`button`,className:`of-tr-btn of-tr-btn--sm ${la?`is-active`:``}`,"aria-expanded":la,onClick:()=>ua(e=>!e),children:[`Recent Dictations (`,sa.length,`)`]}),la&&a.jsx(`div`,{className:`of-tr-dropdown`,role:`menu`,children:sa.map(e=>{let t=(e.formattedText||e.rawText||``).trim();return a.jsxs(`button`,{type:`button`,className:`of-tr-dropdown-item`,onClick:()=>{X(t),ua(!1),Y(`info`,`Inserted recent dictation.`)},children:[a.jsxs(`span`,{className:`of-tr-dropdown-text`,children:[t.slice(0,88),t.length>88?`…`:``]}),a.jsx(`span`,{className:`of-tr-dropdown-meta`,children:ot(e.createdAt)})]},e.id)})})]}),a.jsx(`button`,{type:`button`,className:`of-tr-btn of-tr-btn--sm`,onClick:()=>{S(te),N(!0),L(null)},children:`Load Sample`}),a.jsxs(`label`,{className:`of-tr-inline-toggle`,children:[a.jsx(`input`,{type:`checkbox`,checked:tr,onChange:e=>nr(e.target.checked)}),a.jsx(`span`,{children:`Append`})]}),x&&a.jsx(`button`,{type:`button`,className:`of-tr-btn of-tr-btn--sm of-tr-btn--ghost`,onClick:()=>{S(``),C(``),N(!0)},children:`Clear`})]}),na&&a.jsx(`div`,{className:`of-tr-notice`,role:`status`,children:na}),ra&&a.jsx(`div`,{className:`of-tr-audio-preview`,children:a.jsx(`audio`,{controls:!0,src:ra,className:`of-tr-audio-player`})}),a.jsx(`label`,{className:`of-tr-sr-only`,htmlFor:ln,children:`Raw voice message transcript`}),a.jsx(`textarea`,{id:ln,className:`of-tr-textarea`,placeholder:`Click Record Voice to speak, paste a voice note transcript here, or drop a .txt / .md file…`,value:x,onChange:e=>{S(e.target.value),N(!0)},onKeyDown:e=>{(e.metaKey||e.ctrlKey)&&e.key===`Enter`&&(e.preventDefault(),Z())}}),er.trim()&&a.jsxs(`div`,{className:`of-tr-interim`,"aria-live":`polite`,children:[a.jsx(`strong`,{children:`Live:`}),` `,er]}),a.jsxs(`div`,{className:`of-tr-meta-row`,children:[a.jsxs(`span`,{children:[el,` `,el===1?`word`:`words`,` · `,x.length,` chars`]}),a.jsx(`span`,{children:`Tip: Press ⌘Enter to polish`})]})]}),a.jsxs(`section`,{className:`of-tr-card`,"aria-label":`Pick focus keywords`,children:[a.jsxs(`div`,{className:`of-tr-card-head`,children:[a.jsxs(`div`,{children:[a.jsx(`span`,{className:`of-tr-step-badge`,children:`Step 2`}),a.jsx(`h2`,{className:`of-tr-card-title`,children:`Pick Keywords`}),a.jsx(`p`,{className:`of-tr-card-desc`,children:`Choose keywords extracted from your message or add your own to steer the prompt.`})]}),w.length>0&&a.jsxs(`button`,{type:`button`,className:`of-tr-btn of-tr-btn--sm of-tr-btn--ghost`,onClick:()=>{T([]),N(!0)},children:[`Clear (`,w.length,`)`]})]}),a.jsx(`div`,{className:`of-tr-selected-tray`,"aria-label":`Selected keywords`,children:w.length===0?a.jsx(`span`,{className:`of-tr-muted`,children:`No keywords selected yet — click any chip below or type your own.`}):w.map(e=>a.jsxs(`button`,{type:`button`,className:`of-tr-chip is-selected`,onClick:()=>os(e),"aria-label":`Remove keyword ${e}`,children:[a.jsx(`span`,{children:e}),a.jsx(`span`,{className:`of-tr-chip-x`,"aria-hidden":`true`,children:`×`})]},e))}),a.jsxs(`div`,{className:`of-tr-keyword-add-row`,children:[a.jsx(`label`,{className:`of-tr-sr-only`,htmlFor:un,children:`Add custom keyword`}),a.jsx(`input`,{id:un,type:`text`,className:`of-tr-input`,placeholder:`Add custom keyword (e.g. OAuth, Sprint 14, P0)…`,value:rr,onChange:e=>ir(e.target.value),onKeyDown:e=>{(e.key===`Enter`||e.key===`,`)&&(e.preventDefault(),ss())}}),a.jsx(`button`,{type:`button`,className:`of-tr-btn`,onClick:ss,disabled:!rr.trim(),children:`Add`})]}),a.jsx(`div`,{className:`of-tr-tabs`,role:`tablist`,"aria-label":`Keyword categories`,children:[{id:`suggested`,label:`Suggested (${is.length})`},{id:`action`,label:`Action`},{id:`format`,label:`Format`},{id:`context`,label:`Context`}].map(e=>a.jsx(`button`,{type:`button`,role:`tab`,"aria-selected":ar===e.id,className:`of-tr-tab ${ar===e.id?`is-active`:``}`,onClick:()=>or(e.id),children:e.label},e.id))}),a.jsx(`div`,{className:`of-tr-chip-cloud`,children:rl.length===0?a.jsx(`span`,{className:`of-tr-muted`,children:`Type or record a voice message to auto-extract suggested keywords.`}):rl.map(e=>{let t=as.has(e.toLowerCase());return a.jsxs(`button`,{type:`button`,className:`of-tr-chip ${t?`is-picked`:``}`,"aria-pressed":t,onClick:()=>os(e),children:[a.jsx(`span`,{children:t?`✓`:`+`}),a.jsx(`span`,{children:e})]},e)})})]})]}),a.jsx(`div`,{className:`of-tr-col`,children:a.jsxs(`section`,{className:`of-tr-card of-tr-card--output`,"aria-label":`Prompt polishing workspace`,children:[a.jsxs(`div`,{className:`of-tr-card-head`,children:[a.jsxs(`div`,{children:[a.jsx(`span`,{className:`of-tr-step-badge`,children:`Step 3`}),a.jsx(`h2`,{className:`of-tr-card-title`,children:`Polish into Structured Prompt`})]}),a.jsxs(`button`,{type:`button`,className:`of-tr-btn of-tr-btn--primary`,onClick:()=>void Z(),disabled:M||!x.trim(),children:[a.jsx(lt,{}),a.jsx(`span`,{children:M?`Polishing…`:`Polish Prompt`})]})]}),a.jsxs(`div`,{className:`of-tr-controls-row`,children:[a.jsxs(`label`,{className:`of-tr-select-wrap`,children:[a.jsx(`span`,{className:`of-tr-field-label`,children:`Structure`}),a.jsx(`select`,{className:`of-tr-select`,value:E,onChange:e=>{let t=e.target.value;sr(t),x.trim()&&A.trim()?Z({format:t}):N(!0)},children:p.map(e=>a.jsx(`option`,{value:e.value,children:e.label},e.value))})]}),a.jsxs(`label`,{className:`of-tr-select-wrap`,children:[a.jsx(`span`,{className:`of-tr-field-label`,children:`Tone`}),a.jsx(`select`,{className:`of-tr-select`,value:D,onChange:e=>{let t=e.target.value;cr(t),x.trim()&&A.trim()?Z({tone:t}):N(!0)},children:m.map(e=>a.jsx(`option`,{value:e.value,children:e.label},e.value))})]}),a.jsxs(`div`,{className:`of-tr-select-wrap`,children:[a.jsx(`span`,{className:`of-tr-field-label`,children:`Engine`}),a.jsxs(`div`,{className:`of-tr-segmented`,role:`group`,"aria-label":`Polishing engine`,children:[a.jsx(`button`,{type:`button`,className:`of-tr-seg-btn ${lr===`local`?`is-active`:``}`,onClick:()=>ur(`local`),children:`Smart Local`}),a.jsx(`button`,{type:`button`,className:`of-tr-seg-btn ${lr===`ai`?`is-active`:``}`,onClick:()=>ur(`ai`),children:`AI Polish`})]})]})]}),a.jsxs(`div`,{className:`of-tr-guide-toggle-row`,children:[a.jsx(`button`,{type:`button`,className:`of-tr-link-btn`,"aria-expanded":ti,onClick:()=>ni(e=>!e),children:ti?`Hide extra guidance`:`+ Add extra guidance`}),A&&a.jsxs(`span`,{className:`of-tr-engine-badge`,children:[ai,ui?` · Out of sync (click Polish)`:``]})]}),ti&&a.jsxs(`div`,{className:`of-tr-field`,children:[a.jsx(`label`,{className:`of-tr-sr-only`,htmlFor:dn,children:`Additional polishing guidance`}),a.jsx(`input`,{id:dn,type:`text`,className:`of-tr-input`,placeholder:`Optional guidance (e.g. Highlight migration risks, keep under 150 words)`,value:dr,onChange:e=>{ei(e.target.value),N(!0)}})]}),a.jsxs(`div`,{className:`of-tr-title-row`,children:[a.jsx(`label`,{className:`of-tr-sr-only`,htmlFor:cn,children:`Note or prompt title`}),a.jsx(`input`,{id:cn,type:`text`,className:`of-tr-input of-tr-input--title`,placeholder:`Prompt / T3 Note Title…`,value:O,onChange:e=>k(e.target.value)}),a.jsxs(`div`,{className:`of-tr-segmented`,role:`group`,"aria-label":`Prompt editor mode`,children:[a.jsx(`button`,{type:`button`,className:`of-tr-seg-btn ${si===`edit`?`is-active`:``}`,onClick:()=>ci(`edit`),children:`Edit`}),a.jsx(`button`,{type:`button`,className:`of-tr-seg-btn ${si===`preview`?`is-active`:``}`,onClick:()=>ci(`preview`),children:`Preview`})]})]}),si===`edit`?a.jsx(`textarea`,{"aria-label":`Polished structured prompt`,className:`of-tr-textarea of-tr-textarea--output`,placeholder:`Your polished structured prompt will appear here. Click Polish Prompt after recording or pasting a voice message.`,value:A,onChange:e=>j(e.target.value)}):a.jsx(`div`,{className:`of-tr-preview-box`,"aria-label":`Structured prompt preview`,children:A.trim()?A.split(`
`).map((e,t)=>e.startsWith(`# `)?a.jsx(`h3`,{className:`of-tr-md-h1`,children:e.slice(2)},t):e.startsWith(`## `)?a.jsx(`h4`,{className:`of-tr-md-h2`,children:e.slice(3)},t):e.startsWith(`- [ ] `)?a.jsxs(`div`,{className:`of-tr-md-check`,children:[a.jsx(`span`,{"aria-hidden":`true`,children:`☐`}),a.jsx(`span`,{children:e.slice(6)})]},t):e.startsWith(`- `)?a.jsxs(`div`,{className:`of-tr-md-li`,children:[`• `,e.slice(2)]},t):e.trim()?a.jsx(`p`,{className:`of-tr-md-p`,children:e},t):a.jsx(`div`,{className:`of-tr-md-gap`},t)):a.jsx(`p`,{className:`of-tr-muted`,children:`No polished prompt yet.`})}),a.jsxs(`div`,{className:`of-tr-meta-row`,children:[a.jsxs(`span`,{children:[tl,` `,tl===1?`word`:`words`]}),a.jsxs(`div`,{className:`of-tr-btn-group`,children:[a.jsxs(`button`,{type:`button`,className:`of-tr-btn of-tr-btn--sm`,onClick:()=>void ac(),disabled:!A.trim(),children:[a.jsx(en,{}),a.jsx(`span`,{children:`Copy`})]}),to&&a.jsx(`button`,{type:`button`,className:`of-tr-btn of-tr-btn--sm`,onClick:()=>void oc(),disabled:!A.trim(),children:`Paste to App`}),a.jsxs(`button`,{type:`button`,className:`of-tr-btn of-tr-btn--sm`,onClick:sc,disabled:!A.trim(),children:[a.jsx(an,{}),a.jsx(`span`,{children:`.md`})]})]})]}),a.jsxs(`div`,{className:`of-tr-bot-bar`,children:[a.jsxs(`div`,{className:`of-tr-bot-target`,children:[a.jsx(`span`,{className:`of-tr-step-badge`,children:`Step 4`}),a.jsxs(`div`,{children:[a.jsx(`div`,{className:`of-tr-bot-title`,children:`T3 Note Bot`}),a.jsxs(`div`,{className:`of-tr-bot-sub`,children:[`Target: `,a.jsx(`strong`,{children:R.channel||`#t3-notes`}),` ·`,` `,nl?`Webhook active`:`Saves to vault + copies note`]})]})]}),a.jsxs(`div`,{className:`of-tr-btn-group`,children:[a.jsxs(`button`,{type:`button`,className:`of-tr-btn`,onClick:()=>void nc(!1),disabled:!x.trim()&&!A.trim()||M,children:[a.jsx(dt,{}),a.jsx(`span`,{children:B?`Update Note`:`Save Note`})]}),a.jsxs(`button`,{type:`button`,className:`of-tr-btn of-tr-btn--primary`,onClick:()=>void ic(),disabled:!x.trim()&&!A.trim()||so||M,children:[a.jsx(ut,{}),a.jsx(`span`,{children:so?`Sending…`:`Send to T3 Note Bot`})]})]})]})]})})]}),a.jsxs(`section`,{className:`of-tr-card of-tr-outbox`,"aria-label":`Saved and sent T3 notes`,children:[a.jsxs(`div`,{className:`of-tr-card-head`,children:[a.jsxs(`div`,{children:[a.jsxs(`h2`,{className:`of-tr-card-title`,children:[`T3 Notes Vault & Outbox (`,z.length,`)`]}),a.jsx(`p`,{className:`of-tr-card-desc`,children:`Review saved prompts, copy formatted notes, or retry sending to T3 note bot.`})]}),a.jsxs(`div`,{className:`of-tr-outbox-controls`,children:[a.jsx(`input`,{type:`search`,className:`of-tr-input of-tr-search`,placeholder:`Search notes or keywords…`,"aria-label":`Search T3 notes`,value:lo,onChange:e=>uo(e.target.value)}),a.jsx(`div`,{className:`of-tr-segmented`,role:`group`,"aria-label":`Filter T3 notes by status`,children:[`all`,`sent`,`saved`,`failed`].map(e=>a.jsx(`button`,{type:`button`,className:`of-tr-seg-btn ${es===e?`is-active`:``}`,onClick:()=>ts(e),children:e.charAt(0).toUpperCase()+e.slice(1)},e))})]})]}),dc.length===0?a.jsx(`div`,{className:`of-tr-empty`,children:z.length===0?`No T3 notes yet. Polish a voice message above and click Save Note or Send to T3 Note Bot.`:`No T3 notes match your current search or filter.`}):a.jsx(`div`,{className:`of-tr-notes-list`,children:dc.map(e=>a.jsxs(`article`,{className:`of-tr-note-item ${B===e.id?`is-active`:``}`,children:[a.jsxs(`div`,{className:`of-tr-note-top`,children:[a.jsxs(`div`,{className:`of-tr-note-heading`,children:[a.jsx(`h3`,{className:`of-tr-note-title`,children:e.title}),a.jsx(`span`,{className:`of-tr-status of-tr-status--${e.status}`,children:e.status===`sent`?`Sent to T3`:e.status===`failed`?`Send Failed`:`Saved`}),a.jsx(`span`,{className:`of-tr-note-channel`,children:e.channel})]}),a.jsx(`span`,{className:`of-tr-note-time`,children:ot(e.updatedAt)})]}),e.keywords.length>0&&a.jsxs(`div`,{className:`of-tr-note-tags`,children:[e.keywords.slice(0,8).map(e=>a.jsx(`span`,{className:`of-tr-mini-tag`,children:e},e)),e.keywords.length>8&&a.jsxs(`span`,{className:`of-tr-mini-tag`,children:[`+`,e.keywords.length-8]})]}),a.jsxs(`p`,{className:`of-tr-note-snippet`,children:[e.polishedPrompt.replace(/\s+/g,` `).slice(0,190),e.polishedPrompt.length>190?`…`:``]}),e.errorMessage&&a.jsx(`p`,{className:`of-tr-note-error`,children:e.errorMessage}),a.jsxs(`div`,{className:`of-tr-note-actions`,children:[a.jsx(`button`,{type:`button`,className:`of-tr-btn of-tr-btn--sm`,onClick:()=>cc(e),children:`Load`}),a.jsx(`button`,{type:`button`,className:`of-tr-btn of-tr-btn--sm`,onClick:()=>{it(ue(e)).then(e=>{Y(e?`success`:`error`,e?`Copied T3 note.`:`Copy failed.`)})},children:`Copy`}),(e.status===`failed`||e.status===`saved`)&&a.jsx(`button`,{type:`button`,className:`of-tr-btn of-tr-btn--sm of-tr-btn--primary`,disabled:so,onClick:()=>void rc(e),children:e.status===`failed`?`Retry Send`:`Send to T3`}),a.jsx(`button`,{type:`button`,className:`of-tr-btn of-tr-btn--sm of-tr-btn--ghost`,"aria-label":`Delete note ${e.title}`,onClick:()=>lc(e.id),children:a.jsx(rn,{})})]})]},e.id))})]})]})}var sn=`
.of-tr-root {
  --tr-bg: var(--hub-bg-canvas, #f7f7fa);
  --tr-surface: var(--hub-bg-surface, #ffffff);
  --tr-surface-subtle: var(--hub-bg-surface-subtle, #f4f4f7);
  --tr-border: var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  --tr-border-strong: var(--hub-border-strong, rgba(0, 0, 0, 0.15));
  --tr-text: var(--hub-text-primary, #141418);
  --tr-text-muted: var(--hub-text-secondary, #5c5c66);
  --tr-text-tertiary: var(--hub-text-tertiary, #8a8a94);
  --tr-accent: var(--hub-accent, #007aff);
  --tr-accent-hover: var(--hub-accent-hover, #0066dc);
  --tr-accent-soft: var(--hub-accent-soft, rgba(0, 122, 255, 0.12));
  --tr-accent-fg: var(--hub-accent-fg, #ffffff);
  --tr-success: var(--hub-status-ready, #188038);
  --tr-success-bg: rgba(40, 205, 65, 0.13);
  --tr-danger: var(--hub-danger, #dc2626);
  --tr-danger-bg: var(--hub-danger-soft, rgba(255, 59, 48, 0.12));
  --tr-shadow: var(--hub-shadow-sm, 0 1px 3px rgba(0, 0, 0, 0.05));

  color: var(--tr-text);
  font-family: var(--hub-font-sans, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif);
  width: 100%;
  max-width: 1120px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
  box-sizing: border-box;
  user-select: text;
}

@media (prefers-color-scheme: dark) {
  .of-tr-root {
    --tr-bg: var(--hub-bg-canvas, #131316);
    --tr-surface: var(--hub-bg-surface, #1b1b1f);
    --tr-surface-subtle: var(--hub-bg-surface-subtle, #222227);
    --tr-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.09));
    --tr-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
    --tr-text: var(--hub-text-primary, #f5f5f7);
    --tr-text-muted: var(--hub-text-secondary, #a1a1aa);
    --tr-text-tertiary: var(--hub-text-tertiary, #71717a);
    --tr-accent: var(--hub-accent, #0a84ff);
    --tr-accent-hover: var(--hub-accent-hover, #3399ff);
    --tr-accent-soft: var(--hub-accent-soft, rgba(10, 132, 255, 0.18));
    --tr-success: var(--hub-status-ready, #30d158);
    --tr-success-bg: rgba(48, 209, 88, 0.16);
    --tr-danger: var(--hub-danger, #ff453a);
    --tr-danger-bg: var(--hub-danger-soft, rgba(255, 69, 58, 0.16));
  }
}

[data-theme="light"] .of-tr-root {
  --tr-bg: var(--hub-bg-canvas, #f7f7fa);
  --tr-surface: var(--hub-bg-surface, #ffffff);
  --tr-surface-subtle: var(--hub-bg-surface-subtle, #f4f4f7);
  --tr-border: var(--hub-border-subtle, rgba(0, 0, 0, 0.08));
  --tr-border-strong: var(--hub-border-strong, rgba(0, 0, 0, 0.15));
  --tr-text: var(--hub-text-primary, #141418);
  --tr-text-muted: var(--hub-text-secondary, #5c5c66);
}

[data-theme="dark"] .of-tr-root {
  --tr-bg: var(--hub-bg-canvas, #131316);
  --tr-surface: var(--hub-bg-surface, #1b1b1f);
  --tr-surface-subtle: var(--hub-bg-surface-subtle, #222227);
  --tr-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.09));
  --tr-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.16));
  --tr-text: var(--hub-text-primary, #f5f5f7);
  --tr-text-muted: var(--hub-text-secondary, #a1a1aa);
}

.of-tr-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.of-tr-title {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.2;
}

.of-tr-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--tr-text-muted);
  max-width: 640px;
}

.of-tr-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-tr-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr);
  gap: 16px;
  align-items: stretch;
}

@media (max-width: 880px) {
  .of-tr-grid {
    grid-template-columns: 1fr;
  }
}

.of-tr-col {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.of-tr-card {
  background: var(--tr-surface);
  border: 1px solid var(--tr-border);
  border-radius: 14px;
  padding: 16px 18px;
  box-shadow: var(--tr-shadow);
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.of-tr-card--output {
  flex: 1;
}

.of-tr-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.of-tr-step-badge {
  display: inline-block;
  font-size: 10.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--tr-accent);
  background: var(--tr-accent-soft);
  padding: 2px 7px;
  border-radius: 999px;
  margin-bottom: 4px;
}

.of-tr-card-title {
  margin: 0;
  font-size: 15px;
  font-weight: 650;
  letter-spacing: -0.015em;
  display: flex;
  align-items: center;
  gap: 7px;
}

.of-tr-card-desc {
  margin: 3px 0 0;
  font-size: 12.5px;
  color: var(--tr-text-muted);
}

.of-tr-btn-group {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.of-tr-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 9px;
  font-size: 12.5px;
  font-weight: 560;
  font-family: inherit;
  border: 1px solid var(--tr-border-strong);
  background: var(--tr-surface);
  color: var(--tr-text);
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, opacity 140ms ease;
}

.of-tr-btn:hover:not(:disabled) {
  background: var(--tr-surface-subtle);
}

.of-tr-btn:disabled {
  opacity: 0.52;
  cursor: not-allowed;
}

.of-tr-btn.is-active {
  border-color: var(--tr-accent);
  background: var(--tr-accent-soft);
  color: var(--tr-accent);
}

.of-tr-btn--sm {
  padding: 5px 9px;
  font-size: 12px;
  border-radius: 7.5px;
}

.of-tr-btn--ghost {
  border-color: transparent;
  background: transparent;
  color: var(--tr-text-muted);
}

.of-tr-btn--ghost:hover:not(:disabled) {
  color: var(--tr-text);
  background: var(--tr-surface-subtle);
}

.of-tr-btn--primary {
  background: var(--tr-accent);
  color: var(--tr-accent-fg);
  border-color: transparent;
}

.of-tr-btn--primary:hover:not(:disabled) {
  background: var(--tr-accent-hover);
}

.of-tr-btn--recording {
  background: var(--tr-danger);
  color: #ffffff;
  border-color: transparent;
}

.of-tr-btn--recording:hover:not(:disabled) {
  opacity: 0.92;
  background: var(--tr-danger);
}

.of-tr-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
}

.of-tr-dot.is-connected {
  background: var(--tr-success);
}

.of-tr-dot.is-local {
  background: var(--tr-text-tertiary);
}

.of-tr-pill {
  font-size: 11.5px;
  font-weight: 600;
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--tr-surface-subtle);
  border: 1px solid var(--tr-border);
  color: var(--tr-text-muted);
}

.of-tr-toast {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 10px;
  font-size: 12.5px;
  font-weight: 500;
  border: 1px solid var(--tr-border);
}

.of-tr-toast--success {
  background: var(--tr-success-bg);
  color: var(--tr-success);
}

.of-tr-toast--error {
  background: var(--tr-danger-bg);
  color: var(--tr-danger);
}

.of-tr-toast--info {
  background: var(--tr-accent-soft);
  color: var(--tr-accent);
}

.of-tr-toast-close {
  border: none;
  background: transparent;
  color: inherit;
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}

.of-tr-waveform-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 12px;
  border-radius: 10px;
  background: var(--tr-danger-bg);
  border: 1px solid rgba(255, 59, 48, 0.2);
}

.of-tr-live-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 650;
  color: var(--tr-danger);
}

.of-tr-live-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--tr-danger);
  animation: of-tr-pulse 1.1s ease-in-out infinite;
}

@keyframes of-tr-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.4; transform: scale(0.8); }
}

.of-tr-wave-bars {
  display: flex;
  align-items: center;
  gap: 3px;
  height: 24px;
  flex: 1;
  justify-content: center;
}

.of-tr-wave-col {
  width: 3px;
  min-height: 4px;
  border-radius: 999px;
  background: var(--tr-danger);
  transition: height 120ms ease;
}

.of-tr-timer {
  font-family: var(--hub-font-mono, monospace);
  font-size: 12px;
  font-weight: 600;
  color: var(--tr-danger);
}

.of-tr-toolbar {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.of-tr-inline-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--tr-text-muted);
  margin-left: auto;
  cursor: pointer;
}

.of-tr-dropdown-wrap {
  position: relative;
}

.of-tr-dropdown {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 30;
  width: 300px;
  max-height: 240px;
  overflow-y: auto;
  background: var(--tr-surface);
  border: 1px solid var(--tr-border-strong);
  border-radius: 10px;
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.16);
  padding: 4px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.of-tr-dropdown-item {
  text-align: left;
  border: none;
  background: transparent;
  color: var(--tr-text);
  padding: 7px 9px;
  border-radius: 7px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.of-tr-dropdown-item:hover {
  background: var(--tr-surface-subtle);
}

.of-tr-dropdown-text {
  font-size: 12px;
  line-height: 1.35;
}

.of-tr-dropdown-meta {
  font-size: 11px;
  color: var(--tr-text-tertiary);
}

.of-tr-notice {
  padding: 8px 11px;
  border-radius: 8px;
  font-size: 12px;
  background: var(--tr-surface-subtle);
  color: var(--tr-text-muted);
  border: 1px solid var(--tr-border);
}

.of-tr-audio-preview {
  display: flex;
  align-items: center;
}

.of-tr-audio-player {
  width: 100%;
  height: 34px;
}

.of-tr-textarea {
  width: 100%;
  min-height: 148px;
  resize: vertical;
  border-radius: 10px;
  border: 1px solid var(--tr-border-strong);
  background: var(--tr-surface-subtle);
  color: var(--tr-text);
  font-family: inherit;
  font-size: 13px;
  line-height: 1.5;
  padding: 10px 12px;
  box-sizing: border-box;
}

.of-tr-textarea--output {
  min-height: 250px;
  flex: 1;
  font-family: var(--hub-font-mono, ui-monospace, monospace);
  font-size: 12.5px;
  line-height: 1.55;
}

.of-tr-textarea:focus,
.of-tr-input:focus,
.of-tr-select:focus {
  outline: 2px solid var(--tr-accent);
  outline-offset: 1px;
}

.of-tr-interim {
  font-size: 12.5px;
  color: var(--tr-accent);
  background: var(--tr-accent-soft);
  padding: 7px 10px;
  border-radius: 8px;
}

.of-tr-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  font-size: 11.5px;
  color: var(--tr-text-tertiary);
}

.of-tr-selected-tray {
  min-height: 38px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--tr-surface-subtle);
  border: 1px dashed var(--tr-border-strong);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.of-tr-muted {
  margin: 0;
  font-size: 12px;
  color: var(--tr-text-tertiary);
}

.of-tr-keyword-add-row {
  display: flex;
  gap: 8px;
}

.of-tr-input,
.of-tr-select {
  width: 100%;
  border-radius: 8px;
  border: 1px solid var(--tr-border-strong);
  background: var(--tr-surface-subtle);
  color: var(--tr-text);
  font-family: inherit;
  font-size: 12.5px;
  padding: 7px 10px;
  box-sizing: border-box;
}

.of-tr-input--title {
  font-weight: 600;
  font-size: 13px;
}

.of-tr-tabs {
  display: flex;
  gap: 4px;
  border-bottom: 1px solid var(--tr-border);
  padding-bottom: 6px;
  flex-wrap: wrap;
}

.of-tr-tab {
  border: none;
  background: transparent;
  color: var(--tr-text-muted);
  font-family: inherit;
  font-size: 12px;
  font-weight: 560;
  padding: 5px 9px;
  border-radius: 7px;
  cursor: pointer;
}

.of-tr-tab:hover {
  background: var(--tr-surface-subtle);
  color: var(--tr-text);
}

.of-tr-tab.is-active {
  background: var(--tr-accent-soft);
  color: var(--tr-accent);
}

.of-tr-chip-cloud {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.of-tr-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 540;
  font-family: inherit;
  border: 1px solid var(--tr-border-strong);
  background: var(--tr-surface);
  color: var(--tr-text);
  cursor: pointer;
  transition: all 120ms ease;
}

.of-tr-chip:hover {
  border-color: var(--tr-accent);
}

.of-tr-chip.is-selected,
.of-tr-chip.is-picked {
  background: var(--tr-accent);
  color: var(--tr-accent-fg);
  border-color: transparent;
}

.of-tr-chip-x {
  font-size: 14px;
  line-height: 1;
  opacity: 0.85;
}

.of-tr-controls-row {
  display: grid;
  grid-template-columns: 1fr 0.8fr auto;
  gap: 10px;
  align-items: end;
}

@media (max-width: 600px) {
  .of-tr-controls-row {
    grid-template-columns: 1fr;
  }
}

.of-tr-select-wrap,
.of-tr-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.of-tr-field-label {
  font-size: 11.5px;
  font-weight: 560;
  color: var(--tr-text-muted);
}

.of-tr-segmented {
  display: inline-flex;
  padding: 2px;
  border-radius: 8px;
  background: var(--tr-surface-subtle);
  border: 1px solid var(--tr-border);
}

.of-tr-seg-btn {
  border: none;
  background: transparent;
  color: var(--tr-text-muted);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 560;
  padding: 5px 9px;
  border-radius: 6px;
  cursor: pointer;
  white-space: nowrap;
}

.of-tr-seg-btn.is-active {
  background: var(--tr-surface);
  color: var(--tr-text);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

.of-tr-guide-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.of-tr-link-btn {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--tr-accent);
  font-family: inherit;
  font-size: 12px;
  font-weight: 560;
  cursor: pointer;
}

.of-tr-engine-badge {
  font-size: 11.5px;
  color: var(--tr-text-tertiary);
}

.of-tr-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.of-tr-preview-box {
  min-height: 250px;
  flex: 1;
  overflow-y: auto;
  border-radius: 10px;
  border: 1px solid var(--tr-border);
  background: var(--tr-surface-subtle);
  padding: 12px 14px;
  font-size: 13px;
  line-height: 1.5;
}

.of-tr-md-h1 {
  margin: 0 0 6px;
  font-size: 16px;
  font-weight: 700;
}

.of-tr-md-h2 {
  margin: 10px 0 4px;
  font-size: 13.5px;
  font-weight: 650;
  color: var(--tr-accent);
}

.of-tr-md-p {
  margin: 2px 0;
}

.of-tr-md-li,
.of-tr-md-check {
  margin: 2px 0;
  padding-left: 8px;
  display: flex;
  gap: 6px;
}

.of-tr-md-gap {
  height: 6px;
}

.of-tr-bot-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 11px 13px;
  border-radius: 11px;
  background: var(--tr-surface-subtle);
  border: 1px solid var(--tr-border);
}

.of-tr-bot-target {
  display: flex;
  align-items: center;
  gap: 10px;
}

.of-tr-bot-title {
  font-size: 13px;
  font-weight: 650;
}

.of-tr-bot-sub {
  font-size: 11.5px;
  color: var(--tr-text-muted);
}

.of-tr-config-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 680px) {
  .of-tr-config-grid {
    grid-template-columns: 1fr;
  }
}

.of-tr-checkbox-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--tr-text-muted);
  cursor: pointer;
}

.of-tr-outbox-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.of-tr-search {
  width: 210px;
}

.of-tr-empty {
  padding: 20px;
  text-align: center;
  font-size: 12.5px;
  color: var(--tr-text-tertiary);
  background: var(--tr-surface-subtle);
  border-radius: 10px;
}

.of-tr-notes-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
  gap: 10px;
}

.of-tr-note-item {
  border: 1px solid var(--tr-border);
  border-radius: 11px;
  padding: 12px 14px;
  background: var(--tr-surface-subtle);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.of-tr-note-item.is-active {
  border-color: var(--tr-accent);
}

.of-tr-note-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.of-tr-note-heading {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.of-tr-note-title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 650;
}

.of-tr-status {
  font-size: 10.5px;
  font-weight: 650;
  padding: 2px 7px;
  border-radius: 999px;
}

.of-tr-status--sent {
  background: var(--tr-success-bg);
  color: var(--tr-success);
}

.of-tr-status--saved {
  background: var(--tr-accent-soft);
  color: var(--tr-accent);
}

.of-tr-status--failed {
  background: var(--tr-danger-bg);
  color: var(--tr-danger);
}

.of-tr-note-channel {
  font-size: 11px;
  color: var(--tr-text-tertiary);
}

.of-tr-note-time {
  font-size: 11px;
  color: var(--tr-text-tertiary);
  white-space: nowrap;
}

.of-tr-note-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.of-tr-mini-tag {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--tr-surface);
  border: 1px solid var(--tr-border);
  color: var(--tr-text-muted);
}

.of-tr-note-snippet {
  margin: 0;
  font-size: 12px;
  color: var(--tr-text-muted);
  line-height: 1.4;
}

.of-tr-note-error {
  margin: 0;
  font-size: 11.5px;
  color: var(--tr-danger);
}

.of-tr-note-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: auto;
}

.of-tr-sr-only {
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
`;export{on as TransformView,on as default};