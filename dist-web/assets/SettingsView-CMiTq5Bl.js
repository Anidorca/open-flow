import{c as e,s as t,t as n}from"./index-DMm15UJ0.js";var r=e(t(),1),i=n(),a=`open-flow:settings:v1`,o={provider:`groq`,openaiApiKey:``,groqApiKey:``,anthropicApiKey:``,deepgramApiKey:``,customEndpointUrl:``,t3NoteBotEnabled:!1,t3NoteBotWebhookUrl:``,t3NoteBotToken:``,t3NoteBotProject:``,t3NoteBotKind:`note`,t3NoteBotTags:``,t3NoteBotSendMode:`always`,t3NoteBotTriggerPrefix:`note:`,t3NoteBotIncludeMetadata:!0,hotkey:`RightOption`,toggleHotkey:``,cancelHotkey:`Escape`,quickT3NoteHotkey:``,callRecordingHotkey:``,transformSelectionHotkey:``,commandModeHotkey:``,hotkeyMode:`hold`,autoPaste:!0,restoreClipboard:!0,tone:`natural`,customTonePrompt:``},s=[{id:`groq`,name:`Groq`,badge:`Ultra-fast`,description:`Low-latency Whisper large-v3 transcription and Llama formatting.`,placeholder:`gsk_••••••••••••••••••••••••••••••••`,prefixHint:`gsk_`,modelsEndpoint:`https://api.groq.com/openai/v1/models`},{id:`openai`,name:`OpenAI`,badge:`High accuracy`,description:`Whisper / gpt-4o-transcribe with GPT post-processing and tone control.`,placeholder:`sk-••••••••••••••••••••••••••••••••`,prefixHint:`sk-`,modelsEndpoint:`https://api.openai.com/v1/models`}],c=[{id:`anthropic`,field:`anthropicApiKey`,kind:`llm`,name:`Anthropic`,badge:`LLM cleanup`,description:`Optional Claude key for nuanced transcript formatting and tone rewrite.`,placeholder:`sk-ant-••••••••••••••••••••••••••••`,prefixHint:`sk-ant-`,verifyAriaLabel:`Verify Anthropic API key`},{id:`deepgram`,field:`deepgramApiKey`,kind:`stt`,name:`Deepgram`,badge:`Nova STT`,description:`Optional Deepgram key for Nova-2 / Nova-3 cloud speech recognition.`,placeholder:`dg_••••••••••••••••••••••••••••••••`,verifyAriaLabel:`Verify Deepgram API key`}],l=[{value:`RightOption`,label:`Right Option (⌥)`,hint:`Single thumb key on Mac`},{value:`RightCommand`,label:`Right Command (⌘)`,hint:`Quick right-hand tap/hold`},{value:`Fn`,label:`Fn / Globe`,hint:`Standard dictation key`},{value:`Alt+Space`,label:`Option + Space`,hint:`Cross-app chord`},{value:`CommandOrControl+Shift+Space`,label:`⌘/Ctrl + Shift + Space`,hint:`Global shortcut`},{value:`Control+Space`,label:`Ctrl + Space`,hint:`Classic trigger`}],u=[{value:`Escape`,label:`Esc`},{value:`CommandOrControl+.`,label:`⌘/Ctrl + .`},{value:`CommandOrControl+Escape`,label:`⌘/Ctrl + Esc`}],d=[{value:`note`,label:`Note`},{value:`task`,label:`Task`},{value:`idea`,label:`Idea`},{value:`bug`,label:`Bug`},{value:`meeting-note`,label:`Meeting Note`},{value:`command`,label:`Command`}],f=new Set(d.map(e=>e.value)),ee=[{target:`toggle`,field:`toggleHotkey`,label:`Hands-Free Toggle Hotkey`,description:`Start/stop long-form dictation with a single tap without holding a key.`,buttonLabel:`Set Toggle Key`,recommendedHint:`CommandOrControl+Shift+Space`},{target:`quickT3Note`,field:`quickT3NoteHotkey`,label:`Quick T3 Note Bot Hotkey`,description:`Capture a voice note and dispatch it directly to your T3 Note Bot webhook.`,buttonLabel:`Set Quick Note Key`,recommendedHint:`CommandOrControl+Shift+N`},{target:`transformSelection`,field:`transformSelectionHotkey`,label:`Transform Selection Hotkey`,description:`Rewrite or transform currently selected text using AI presets.`,buttonLabel:`Set Transform Key`,recommendedHint:`CommandOrControl+Shift+T`},{target:`callRecording`,field:`callRecordingHotkey`,label:`Call Recording Hotkey`,description:`Start or stop recording and summarizing an active meeting or call.`,buttonLabel:`Set Call Key`,recommendedHint:`CommandOrControl+Shift+M`},{target:`commandMode`,field:`commandModeHotkey`,label:`Command Mode Hotkey`,description:`Issue a spoken instruction instead of inserting literal dictation.`,buttonLabel:`Set Command Key`,recommendedHint:`CommandOrControl+Shift+K`}],p=[{id:`natural`,label:`Natural`,summary:`Removes filler words and fixes punctuation while keeping your exact voice.`,sampleOutput:`Hey team, let’s ship the settings update after lunch once tests pass.`},{id:`casual`,label:`Casual`,summary:`Warm, conversational phrasing suited for Slack, Discord, and quick DMs.`,sampleOutput:`Hey folks! Let’s push the settings update right after lunch once tests look good.`},{id:`formal`,label:`Formal`,summary:`Polished, structured prose tailored for client emails and executive docs.`,sampleOutput:`Hi team, we will release the settings update this afternoon following final test verification.`},{id:`concise`,label:`Concise`,summary:`Distills speech into crisp, direct sentences without extra fluff.`,sampleOutput:`Shipping settings update after lunch pending passing tests.`},{id:`technical`,label:`Technical`,summary:`Preserves identifiers, CLI flags, API names, and precise engineering terms.`,sampleOutput:"Let’s deploy `SettingsView.tsx` post-lunch once `typecheck` and unit tests pass."},{id:`email`,label:`Email`,summary:`Formats spoken thoughts with clear greeting, paragraph flow, and sign-off.`,sampleOutput:`Hi team,

Let’s ship the settings update after lunch once tests pass.

Best,`},{id:`code`,label:`Code`,summary:`Biased toward inline symbols, camelCase/snake_case, and developer comments.`,sampleOutput:`// Ship SettingsView update after lunch once CI tests pass`},{id:`custom`,label:`Custom`,summary:`Apply your own system prompt instructions to every formatted transcript.`,sampleOutput:`Formatted strictly according to your custom style instructions below.`}],m=`uh hey team so um let us ship the settings update after lunch once the tests pass`,h=new Set(p.map(e=>e.id)),g={AltRight:`RightOption`,AltLeft:`LeftOption`,MetaRight:`RightCommand`,MetaLeft:`LeftCommand`,ControlRight:`RightControl`,ControlLeft:`LeftControl`,ShiftRight:`RightShift`,ShiftLeft:`LeftShift`};function _(e){return typeof e==`object`&&!!e&&!Array.isArray(e)}function v(){if(typeof window>`u`)return;let e=window;return e.openflow??e.openFlow??e.electronAPI??e.electron??e.api}function y(e){if(typeof e==`string`)return e===`professional`?`formal`:h.has(e)?e:void 0}function b(e){if(typeof e==`string`)return f.has(e)?e:void 0}function x(e){return e.split(`,`).map(e=>e.trim()).filter(Boolean)}function S(e){let t=e.trim();if(!t)return{valid:!0};try{let e=new URL(t);return e.protocol!==`http:`&&e.protocol!==`https:`?{valid:!1,error:`URL must start with http:// or https://`}:{valid:!0}}catch{return{valid:!1,error:`Enter a valid http:// or https:// URL.`}}}function C(e,t){if(!_(e))return{};let n=_(e.transcription)?e.transcription:void 0,r=_(e.formatting)?e.formatting:void 0,i=_(e.hotkeys)?e.hotkeys:void 0,a=_(e.apiKeys)?e.apiKeys:void 0,o=_(e.t3)?e.t3:void 0,s=_(e.t3NoteBot)?e.t3NoteBot:void 0,c=e.provider??n?.sttProvider??e.transcriptionProvider,l=c===`openai`||c===`groq`?c:void 0,u=typeof e.openaiApiKey==`string`?e.openaiApiKey:typeof n?.openaiApiKey==`string`?n.openaiApiKey:typeof a?.openai==`string`?a.openai:void 0,d=typeof e.groqApiKey==`string`?e.groqApiKey:typeof n?.groqApiKey==`string`?n.groqApiKey:typeof a?.groq==`string`?a.groq:void 0,f=typeof e.anthropicApiKey==`string`?e.anthropicApiKey:typeof r?.anthropicApiKey==`string`?r.anthropicApiKey:typeof a?.anthropic==`string`?a.anthropic:void 0,ee=typeof e.deepgramApiKey==`string`?e.deepgramApiKey:typeof n?.deepgramApiKey==`string`?n.deepgramApiKey:typeof a?.deepgram==`string`?a.deepgram:void 0,p=typeof e.customEndpointUrl==`string`?e.customEndpointUrl:typeof n?.customEndpointUrl==`string`?n.customEndpointUrl:typeof r?.customLlmEndpointUrl==`string`?r.customLlmEndpointUrl:void 0,m=typeof e.t3NoteBotEnabled==`boolean`?e.t3NoteBotEnabled:typeof o?.enabled==`boolean`?o.enabled:typeof s?.enabled==`boolean`?s.enabled:void 0,h=typeof e.t3NoteBotWebhookUrl==`string`?e.t3NoteBotWebhookUrl:typeof o?.endpointUrl==`string`?o.endpointUrl:typeof s?.webhookUrl==`string`?s.webhookUrl:typeof s?.url==`string`?s.url:void 0,g=typeof e.t3NoteBotToken==`string`?e.t3NoteBotToken:typeof o?.apiKey==`string`?o.apiKey:typeof s?.token==`string`?s.token:typeof s?.secret==`string`?s.secret:void 0,v=typeof e.t3NoteBotProject==`string`?e.t3NoteBotProject:typeof o?.defaultProject==`string`?o.defaultProject:typeof s?.defaultProject==`string`?s.defaultProject:void 0,x=b(e.t3NoteBotKind??o?.defaultKind??s?.defaultKind),S=e.t3NoteBotTags??o?.defaultTags??s?.defaultTags,C=typeof S==`string`?S:Array.isArray(S)?S.filter(e=>typeof e==`string`).join(`, `):void 0,w=e.t3NoteBotSendMode??s?.sendMode,T=w===`always`||w===`trigger`?w:void 0,E=typeof e.t3NoteBotTriggerPrefix==`string`?e.t3NoteBotTriggerPrefix:typeof s?.triggerPrefix==`string`?s.triggerPrefix:void 0,D=typeof e.t3NoteBotIncludeMetadata==`boolean`?e.t3NoteBotIncludeMetadata:typeof o?.autoAttachContext==`boolean`?o.autoAttachContext:typeof s?.includeMetadata==`boolean`?s.includeMetadata:void 0,O=e.hotkeyMode??e.activationMode,k=O===`toggle`||O===`hands-free`?`toggle`:O===`hold`||O===`push-to-talk`?`hold`:void 0,A=e.hotkey||(k===`toggle`?t?.toggleDictation||i?.toggleDictation||e.handsFreeHotkey||t?.pushToTalk||i?.pushToTalk||e.pushToTalkHotkey:t?.pushToTalk||i?.pushToTalk||e.pushToTalkHotkey||t?.toggleDictation||i?.toggleDictation||e.handsFreeHotkey),j=typeof A==`string`&&A.trim()?A.trim():void 0,M=typeof e.toggleHotkey==`string`?e.toggleHotkey:typeof t?.toggleDictation==`string`?t.toggleDictation:typeof i?.toggleDictation==`string`?i.toggleDictation:typeof e.handsFreeHotkey==`string`?e.handsFreeHotkey:void 0,N=M===void 0?void 0:M.trim(),P=typeof e.cancelHotkey==`string`?e.cancelHotkey:typeof t?.cancelKey==`string`?t.cancelKey:typeof i?.cancelKey==`string`?i.cancelKey:void 0,F=P!==void 0&&P.trim()?P.trim():void 0,te=typeof e.quickT3NoteHotkey==`string`?e.quickT3NoteHotkey.trim():typeof t?.quickT3Note==`string`?t.quickT3Note.trim():typeof i?.quickT3Note==`string`?i.quickT3Note.trim():void 0,ne=typeof e.callRecordingHotkey==`string`?e.callRecordingHotkey.trim():typeof t?.callRecording==`string`?t.callRecording.trim():typeof i?.callRecording==`string`?i.callRecording.trim():void 0,I=typeof e.transformSelectionHotkey==`string`?e.transformSelectionHotkey.trim():typeof t?.transformSelection==`string`?t.transformSelection.trim():typeof i?.transformSelection==`string`?i.transformSelection.trim():void 0,L=typeof e.commandModeHotkey==`string`?e.commandModeHotkey.trim():typeof t?.commandMode==`string`?t.commandMode.trim():typeof i?.commandMode==`string`?i.commandMode.trim():void 0,R=typeof e.autoPaste==`boolean`?e.autoPaste:void 0,z=typeof e.restoreClipboard==`boolean`?e.restoreClipboard:typeof e.restoreClipboardAfterPaste==`boolean`?e.restoreClipboardAfterPaste:void 0,B=typeof e.customTonePrompt==`string`?e.customTonePrompt:typeof r?.customPrompt==`string`?r.customPrompt:typeof e.customPrompt==`string`?e.customPrompt:void 0,re=y(e.tone??r?.defaultStyle),V=e.tone===void 0&&re===`natural`&&typeof B==`string`&&B.trim().length>0?`custom`:re;return{...l===void 0?{}:{provider:l},...u===void 0?{}:{openaiApiKey:u},...d===void 0?{}:{groqApiKey:d},...f===void 0?{}:{anthropicApiKey:f},...ee===void 0?{}:{deepgramApiKey:ee},...p===void 0?{}:{customEndpointUrl:p},...m===void 0?{}:{t3NoteBotEnabled:m},...h===void 0?{}:{t3NoteBotWebhookUrl:h},...g===void 0?{}:{t3NoteBotToken:g},...v===void 0?{}:{t3NoteBotProject:v},...x===void 0?{}:{t3NoteBotKind:x},...C===void 0?{}:{t3NoteBotTags:C},...T===void 0?{}:{t3NoteBotSendMode:T},...E===void 0?{}:{t3NoteBotTriggerPrefix:E},...D===void 0?{}:{t3NoteBotIncludeMetadata:D},...j===void 0?{}:{hotkey:j},...N===void 0?{}:{toggleHotkey:N},...F===void 0?{}:{cancelHotkey:F},...te===void 0?{}:{quickT3NoteHotkey:te},...ne===void 0?{}:{callRecordingHotkey:ne},...I===void 0?{}:{transformSelectionHotkey:I},...L===void 0?{}:{commandModeHotkey:L},...k===void 0?{}:{hotkeyMode:k},...R===void 0?{}:{autoPaste:R},...z===void 0?{}:{restoreClipboard:z},...V===void 0?{}:{tone:V},...B===void 0?{}:{customTonePrompt:B}}}function w(e,t){return t?{provider:t.provider===`openai`||t.provider===`groq`?t.provider:e.provider,openaiApiKey:typeof t.openaiApiKey==`string`?t.openaiApiKey:e.openaiApiKey,groqApiKey:typeof t.groqApiKey==`string`?t.groqApiKey:e.groqApiKey,anthropicApiKey:typeof t.anthropicApiKey==`string`?t.anthropicApiKey:e.anthropicApiKey,deepgramApiKey:typeof t.deepgramApiKey==`string`?t.deepgramApiKey:e.deepgramApiKey,customEndpointUrl:typeof t.customEndpointUrl==`string`?t.customEndpointUrl:e.customEndpointUrl,t3NoteBotEnabled:typeof t.t3NoteBotEnabled==`boolean`?t.t3NoteBotEnabled:e.t3NoteBotEnabled,t3NoteBotWebhookUrl:typeof t.t3NoteBotWebhookUrl==`string`?t.t3NoteBotWebhookUrl:e.t3NoteBotWebhookUrl,t3NoteBotToken:typeof t.t3NoteBotToken==`string`?t.t3NoteBotToken:e.t3NoteBotToken,t3NoteBotProject:typeof t.t3NoteBotProject==`string`?t.t3NoteBotProject:e.t3NoteBotProject,t3NoteBotKind:b(t.t3NoteBotKind)??e.t3NoteBotKind,t3NoteBotTags:typeof t.t3NoteBotTags==`string`?t.t3NoteBotTags:e.t3NoteBotTags,t3NoteBotSendMode:t.t3NoteBotSendMode===`always`||t.t3NoteBotSendMode===`trigger`?t.t3NoteBotSendMode:e.t3NoteBotSendMode,t3NoteBotTriggerPrefix:typeof t.t3NoteBotTriggerPrefix==`string`?t.t3NoteBotTriggerPrefix:e.t3NoteBotTriggerPrefix,t3NoteBotIncludeMetadata:typeof t.t3NoteBotIncludeMetadata==`boolean`?t.t3NoteBotIncludeMetadata:e.t3NoteBotIncludeMetadata,hotkey:typeof t.hotkey==`string`&&t.hotkey.trim()?t.hotkey:e.hotkey,toggleHotkey:typeof t.toggleHotkey==`string`?t.toggleHotkey:e.toggleHotkey,cancelHotkey:typeof t.cancelHotkey==`string`&&t.cancelHotkey.trim()?t.cancelHotkey:e.cancelHotkey,quickT3NoteHotkey:typeof t.quickT3NoteHotkey==`string`?t.quickT3NoteHotkey:e.quickT3NoteHotkey,callRecordingHotkey:typeof t.callRecordingHotkey==`string`?t.callRecordingHotkey:e.callRecordingHotkey,transformSelectionHotkey:typeof t.transformSelectionHotkey==`string`?t.transformSelectionHotkey:e.transformSelectionHotkey,commandModeHotkey:typeof t.commandModeHotkey==`string`?t.commandModeHotkey:e.commandModeHotkey,hotkeyMode:t.hotkeyMode===`toggle`||t.hotkeyMode===`hold`?t.hotkeyMode:e.hotkeyMode,autoPaste:typeof t.autoPaste==`boolean`?t.autoPaste:e.autoPaste,restoreClipboard:typeof t.restoreClipboard==`boolean`?t.restoreClipboard:e.restoreClipboard,tone:y(t.tone)??e.tone,customTonePrompt:typeof t.customTonePrompt==`string`?t.customTonePrompt:e.customTonePrompt}:e}function T(e){let t=e.tone===`custom`?`natural`:e.tone,n=e.hotkeyMode===`hold`?e.hotkey:void 0,r=e.hotkeyMode===`toggle`?e.hotkey:e.toggleHotkey,i=x(e.t3NoteBotTags);return{...e,autoPaste:e.autoPaste,restoreClipboardAfterPaste:e.restoreClipboard,transcriptionProvider:e.provider,...n===void 0?{}:{pushToTalkHotkey:n},handsFreeHotkey:r,activationMode:e.hotkeyMode===`toggle`?`hands-free`:`push-to-talk`,customPrompt:e.customTonePrompt,apiKeys:{openai:e.openaiApiKey,groq:e.groqApiKey,anthropic:e.anthropicApiKey,deepgram:e.deepgramApiKey},hotkeys:{...n===void 0?{}:{pushToTalk:n},toggleDictation:r,cancelKey:e.cancelHotkey,commandMode:e.commandModeHotkey,callRecording:e.callRecordingHotkey,transformSelection:e.transformSelectionHotkey,quickT3Note:e.quickT3NoteHotkey},transcription:{sttProvider:e.provider,openaiApiKey:e.openaiApiKey,groqApiKey:e.groqApiKey,deepgramApiKey:e.deepgramApiKey,customEndpointUrl:e.customEndpointUrl},formatting:{llmProvider:e.provider,anthropicApiKey:e.anthropicApiKey,customLlmEndpointUrl:e.customEndpointUrl,defaultStyle:t,customPrompt:e.tone===`custom`?e.customTonePrompt:``},t3:{enabled:e.t3NoteBotEnabled,endpointUrl:e.t3NoteBotWebhookUrl,apiKey:e.t3NoteBotToken||void 0,defaultProject:e.t3NoteBotProject||void 0,defaultKind:e.t3NoteBotKind,defaultTags:i,autoAttachContext:e.t3NoteBotIncludeMetadata},t3NoteBot:{enabled:e.t3NoteBotEnabled,webhookUrl:e.t3NoteBotWebhookUrl,token:e.t3NoteBotToken,defaultProject:e.t3NoteBotProject,defaultKind:e.t3NoteBotKind,defaultTags:i,sendMode:e.t3NoteBotSendMode,triggerPrefix:e.t3NoteBotTriggerPrefix,includeMetadata:e.t3NoteBotIncludeMetadata}}}function E(){try{if(typeof window>`u`||!window.localStorage)return null;let e=window.localStorage.getItem(a);return e?JSON.parse(e):null}catch{return null}}function D(e){try{if(typeof window>`u`||!window.localStorage)return;window.localStorage.setItem(a,JSON.stringify(e))}catch{}}function O(e){let t=l.find(t=>t.value===e);return t?t.label:e.replace(/\bCommandOrControl\b/g,`⌘/Ctrl`).replace(/\bRightOption\b/g,`Right ⌥`).replace(/\bLeftOption\b/g,`Left ⌥`).replace(/\bRightCommand\b/g,`Right ⌘`).replace(/\bLeftCommand\b/g,`Left ⌘`).replace(/\bRightControl\b/g,`Right ⌃`).replace(/\bLeftControl\b/g,`Left ⌃`).replace(/\bRightShift\b/g,`Right ⇧`).replace(/\bLeftShift\b/g,`Left ⇧`).replace(/\bOption\b/g,`⌥`).replace(/\bAlt\b/g,`⌥`).replace(/\bControl\b/g,`⌃`).replace(/\+/g,` + `)}var k={Space:`Space`,Enter:`Return`,NumpadEnter:`Return`,Backspace:`Backspace`,Delete:`Delete`,Tab:`Tab`,Minus:`Minus`,Equal:`Plus`,NumpadAdd:`Plus`,NumpadSubtract:`Minus`,Home:`Home`,End:`End`,PageUp:`PageUp`,PageDown:`PageDown`,Insert:`Insert`,Period:`.`,Comma:`,`,Slash:`/`,Backslash:`\\`,BracketLeft:`[`,BracketRight:`]`,Semicolon:`;`,Quote:`'`,Backquote:"`"};function A(e){let{code:t,key:n}=e;return k[t]?k[t]:t.startsWith(`Key`)&&t.length===4?t.slice(3):t.startsWith(`Digit`)&&t.length===6?t.slice(5):/^F([1-9]|1[0-9]|2[0-4])$/.test(t)?t:t.startsWith(`Arrow`)?t.slice(5):n===`+`?`Plus`:n===`-`?`Minus`:n===` `?`Space`:n.length===1?n.toUpperCase():n}function j(e){if(e.key===`Escape`)return null;if(e.key===`Fn`||e.code===`Fn`)return`Fn`;if(e.key===`Meta`||e.key===`Alt`||e.key===`Control`||e.key===`Shift`)return g[e.code]??null;let t=[];e.metaKey&&t.push(`CommandOrControl`),e.ctrlKey&&t.push(`Control`),e.altKey&&t.push(`Alt`),e.shiftKey&&t.push(`Shift`);let n=A(e);return t.length===0&&!/^F([1-9]|1[0-9]|2[0-4])$/.test(n)?null:(t.push(n),t.join(`+`))}function M(e,t){return e.provider===t.provider&&e.openaiApiKey===t.openaiApiKey&&e.groqApiKey===t.groqApiKey&&e.anthropicApiKey===t.anthropicApiKey&&e.deepgramApiKey===t.deepgramApiKey&&e.customEndpointUrl===t.customEndpointUrl&&e.t3NoteBotEnabled===t.t3NoteBotEnabled&&e.t3NoteBotWebhookUrl===t.t3NoteBotWebhookUrl&&e.t3NoteBotToken===t.t3NoteBotToken&&e.t3NoteBotProject===t.t3NoteBotProject&&e.t3NoteBotKind===t.t3NoteBotKind&&e.t3NoteBotTags===t.t3NoteBotTags&&e.t3NoteBotSendMode===t.t3NoteBotSendMode&&e.t3NoteBotTriggerPrefix===t.t3NoteBotTriggerPrefix&&e.t3NoteBotIncludeMetadata===t.t3NoteBotIncludeMetadata&&e.hotkey===t.hotkey&&e.toggleHotkey===t.toggleHotkey&&e.cancelHotkey===t.cancelHotkey&&e.quickT3NoteHotkey===t.quickT3NoteHotkey&&e.callRecordingHotkey===t.callRecordingHotkey&&e.transformSelectionHotkey===t.transformSelectionHotkey&&e.commandModeHotkey===t.commandModeHotkey&&e.hotkeyMode===t.hotkeyMode&&e.autoPaste===t.autoPaste&&e.restoreClipboard===t.restoreClipboard&&e.tone===t.tone&&e.customTonePrompt===t.customTonePrompt}var N=()=>i.jsx(`svg`,{width:`16`,height:`16`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:i.jsx(`path`,{d:`M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4`})}),P=()=>i.jsxs(`svg`,{width:`16`,height:`16`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[i.jsx(`path`,{d:`M18 16.98h-5.99c-1.1 0-1.95.94-2.48 1.9A4 4 0 0 1 2 17c.01-.7.2-1.4.57-2`}),i.jsx(`path`,{d:`m6 17 3.13-5.78c.53-.97.1-2.18-.5-3.1a4 4 0 1 1 6.89-4.06`}),i.jsx(`path`,{d:`m12 6 3.13 5.73C15.66 12.7 16.9 13 18 13a4 4 0 0 1 0 8`})]}),F=({open:e})=>e?i.jsxs(`svg`,{width:`15`,height:`15`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[i.jsx(`path`,{d:`M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z`}),i.jsx(`circle`,{cx:`12`,cy:`12`,r:`3`})]}):i.jsxs(`svg`,{width:`15`,height:`15`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[i.jsx(`path`,{d:`M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24`}),i.jsx(`line`,{x1:`1`,y1:`1`,x2:`23`,y2:`23`})]}),te=()=>i.jsxs(`svg`,{width:`16`,height:`16`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[i.jsx(`rect`,{x:`2`,y:`4`,width:`20`,height:`16`,rx:`2`}),i.jsx(`path`,{d:`M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10`})]}),ne=()=>i.jsxs(`svg`,{width:`16`,height:`16`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[i.jsx(`rect`,{x:`9`,y:`2`,width:`6`,height:`4`,rx:`1`}),i.jsx(`path`,{d:`M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2`}),i.jsx(`path`,{d:`M9 14l2 2 4-4`})]}),I=()=>i.jsxs(`svg`,{width:`16`,height:`16`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[i.jsx(`path`,{d:`M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z`}),i.jsx(`path`,{d:`M19 16l.9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9L19 16z`})]}),L=()=>i.jsx(`svg`,{width:`14`,height:`14`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2.5`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:i.jsx(`polyline`,{points:`20 6 9 17 4 12`})});function R({id:e,checked:t,disabled:n,label:r,description:a,onChange:o}){return i.jsxs(`div`,{className:`of-toggle-row ${n?`is-disabled`:``}`,children:[i.jsxs(`div`,{className:`of-toggle-copy`,children:[i.jsx(`label`,{htmlFor:e,className:`of-toggle-label`,children:r}),i.jsx(`p`,{className:`of-toggle-desc`,children:a})]}),i.jsx(`button`,{id:e,type:`button`,role:`switch`,"aria-checked":t,disabled:n,className:`of-switch ${t?`is-checked`:``}`,onClick:()=>o(!t),children:i.jsx(`span`,{className:`of-switch-thumb`})})]})}var z={openai:{status:`idle`},groq:{status:`idle`},anthropic:{status:`idle`},deepgram:{status:`idle`}};function B({settings:e,onSave:t,onChange:n,onTestConnection:a,onTestWebhook:f,className:h=``}){let g=r.useId(),_=r.useMemo(()=>w(o,e??E()),[]),[y,b]=r.useState(_),[k,A]=r.useState(_),[B,V]=r.useState({openai:!1,groq:!1,anthropic:!1,deepgram:!1,t3NoteBotToken:!1}),[ie,H]=r.useState(z),[U,W]=r.useState({status:`idle`}),[G,K]=r.useState(null),[q,ae]=r.useState(!1),[J,Y]=r.useState(null),oe=r.useRef(y);oe.current=y;let X=r.useRef(!0),Z=r.useRef({openai:0,groq:0,anthropic:0,deepgram:0}),se=r.useRef(0),ce=r.useRef(e?JSON.stringify(e):null);r.useEffect(()=>(X.current=!0,()=>{X.current=!1}),[]),r.useEffect(()=>{if(!e)return;let t=JSON.stringify(e);if(t===ce.current)return;ce.current=t;let n=w(o,e);b(n),A(n)},[e]),r.useEffect(()=>{if(e)return;let t=!1,n=v();return n?((async()=>{try{let[e,r]=await Promise.all([n.settings?.getAll?n.settings.getAll():n.settings?.get?n.settings.get():n.getSettings?n.getSettings():n.invoke?n.invoke(`settings:get`):Promise.resolve(null),n.shortcuts?.getAll?n.shortcuts.getAll():Promise.resolve(null)]);if(t||!e&&!r)return;let i=w(w(o,E()),C(e,r));b(i),A(i)}catch{}})(),()=>{t=!0}):void 0},[e]);let Q=r.useMemo(()=>!M(y,k),[y,k]),$=r.useCallback(e=>{Y(null),b(t=>{let r={...t,...e};return n?.(r),r})},[n]);r.useEffect(()=>{if(!G)return;let e=e=>{if(e.preventDefault(),e.stopPropagation(),e.key===`Escape`){K(null);return}let t=j(e);if(t){switch(G){case`primary`:$({hotkey:t});break;case`toggle`:$({toggleHotkey:t});break;case`cancel`:$({cancelHotkey:t});break;case`quickT3Note`:$({quickT3NoteHotkey:t});break;case`callRecording`:$({callRecordingHotkey:t});break;case`transformSelection`:$({transformSelectionHotkey:t});break;case`commandMode`:$({commandModeHotkey:t})}K(null)}},t=()=>K(null);return window.addEventListener(`keydown`,e,!0),window.addEventListener(`blur`,t),()=>{window.removeEventListener(`keydown`,e,!0),window.removeEventListener(`blur`,t)}},[G,$]);let le=r.useMemo(()=>S(y.customEndpointUrl),[y.customEndpointUrl]),ue=r.useMemo(()=>S(y.t3NoteBotWebhookUrl),[y.t3NoteBotWebhookUrl]),de=r.useMemo(()=>{let e=[{label:`Primary dictation`,value:y.hotkey.trim()},{label:`Hands-free toggle`,value:y.toggleHotkey.trim()},{label:`Cancel dictation`,value:y.cancelHotkey.trim()},{label:`Quick T3 Note`,value:y.quickT3NoteHotkey.trim()},{label:`Call recording`,value:y.callRecordingHotkey.trim()},{label:`Transform selection`,value:y.transformSelectionHotkey.trim()},{label:`Command mode`,value:y.commandModeHotkey.trim()}].filter(e=>e.value.length>0),t=new Map;for(let n of e){let e=t.get(n.value)??[];e.push(n.label),t.set(n.value,e)}let n=[];for(let[e,r]of t.entries())r.length>1&&n.push(`${r.join(` and `)} share the same shortcut (${O(e)}).`);return n},[y.callRecordingHotkey,y.cancelHotkey,y.commandModeHotkey,y.hotkey,y.quickT3NoteHotkey,y.toggleHotkey,y.transformSelectionHotkey]),et=r.useCallback(async()=>{let e=oe.current,r={...e,openaiApiKey:e.openaiApiKey.trim(),groqApiKey:e.groqApiKey.trim(),anthropicApiKey:e.anthropicApiKey.trim(),deepgramApiKey:e.deepgramApiKey.trim(),customEndpointUrl:e.customEndpointUrl.trim(),t3NoteBotWebhookUrl:e.t3NoteBotWebhookUrl.trim(),t3NoteBotToken:e.t3NoteBotToken.trim(),t3NoteBotProject:e.t3NoteBotProject.trim(),t3NoteBotTags:x(e.t3NoteBotTags).join(`, `),t3NoteBotTriggerPrefix:e.t3NoteBotTriggerPrefix.trim()||`note:`,hotkey:e.hotkey.trim()||o.hotkey,toggleHotkey:e.toggleHotkey.trim(),cancelHotkey:e.cancelHotkey.trim()||o.cancelHotkey,quickT3NoteHotkey:e.quickT3NoteHotkey.trim(),callRecordingHotkey:e.callRecordingHotkey.trim(),transformSelectionHotkey:e.transformSelectionHotkey.trim(),commandModeHotkey:e.commandModeHotkey.trim(),customTonePrompt:e.customTonePrompt.trim()},i=S(r.customEndpointUrl);if(!i.valid){Y({kind:`error`,text:`Custom endpoint URL invalid: ${i.error}`});return}let a=S(r.t3NoteBotWebhookUrl);if(!a.valid)Y({kind:`error`,text:`T3 Note Bot URL invalid: ${a.error}`});else if(r.t3NoteBotEnabled&&!r.t3NoteBotWebhookUrl)Y({kind:`error`,text:`Enter a T3 Note Bot webhook URL before enabling the integration.`});else{ae(!0),Y(null);try{let i=v(),a=T(r);if(t)await t(r);else if(i?.settings?.update){if(await i.settings.update(a),i.shortcuts?.set){let e=r.hotkeyMode===`toggle`?`toggleDictation`:`pushToTalk`;await i.shortcuts.set(e,r.hotkey),r.hotkeyMode===`hold`&&r.toggleHotkey&&await i.shortcuts.set(`toggleDictation`,r.toggleHotkey),r.quickT3NoteHotkey&&await i.shortcuts.set(`quickT3Note`,r.quickT3NoteHotkey),r.callRecordingHotkey&&await i.shortcuts.set(`callRecording`,r.callRecordingHotkey),r.transformSelectionHotkey&&await i.shortcuts.set(`transformSelection`,r.transformSelectionHotkey),r.commandModeHotkey&&await i.shortcuts.set(`commandMode`,r.commandModeHotkey)}}else i?.saveSettings?await i.saveSettings(r):i?.updateSettings?await i.updateSettings(a):i?.invoke&&await i.invoke(`settings:update`,a);if(D(r),!X.current)return;M(r,e)||n?.(r),b(r),A(r),Y({kind:`success`,text:`Settings saved`})}catch(e){if(!X.current)return;let t=e instanceof Error?e.message:`Unable to save settings`;Y({kind:`error`,text:t})}finally{X.current&&ae(!1)}}},[n,t]);r.useEffect(()=>{let e=e=>{(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()===`s`&&(e.preventDefault(),!q&&Q&&et())};return window.addEventListener(`keydown`,e),()=>window.removeEventListener(`keydown`,e)},[et,Q,q]);let tt=r.useCallback(async e=>{let t=e.id===`openai`?y.openaiApiKey.trim():y.groqApiKey.trim(),n=Z.current[e.id]+=1;if(!t){H(t=>({...t,[e.id]:{status:`error`,message:`Enter an API key first.`}}));return}H(t=>({...t,[e.id]:{status:`testing`,message:`Verifying key…`}}));let r=()=>!X.current||Z.current[e.id]!==n;try{let n=v();if(a){let n=await a(e.id,t);if(r())return;H(t=>({...t,[e.id]:{status:n.ok?`ok`:`error`,message:n.message}}));return}if(n?.testApiKey){let i=await n.testApiKey(e.id,t);if(r())return;H(t=>({...t,[e.id]:{status:i.ok?`ok`:`error`,message:i.message}}));return}if(n?.invoke){let i=await n.invoke(`provider:test`,{kind:`stt`,provider:e.id,apiKey:t});if(r())return;if(i&&typeof i.ok==`boolean`){H(t=>({...t,[e.id]:{status:i.ok?`ok`:`error`,message:i.ok?`${e.name} key verified${i.latencyMs?` (${i.latencyMs}ms)`:``}.`:i.error??`Key verification failed.`}}));return}}let i=await fetch(e.modelsEndpoint,{method:`GET`,headers:{Authorization:`Bearer ${t}`}});if(r())return;i.ok?H(t=>({...t,[e.id]:{status:`ok`,message:`${e.name} key verified.`}})):i.status===401||i.status===403?H(t=>({...t,[e.id]:{status:`error`,message:`Authentication rejected (invalid key).`}})):H(t=>({...t,[e.id]:{status:`error`,message:`Verification returned HTTP ${i.status}.`}}))}catch{if(r())return;H(t=>({...t,[e.id]:{status:`error`,message:`Network check failed. Verify connectivity or save to test on dictation.`}}))}},[y.groqApiKey,y.openaiApiKey,a]),nt=r.useCallback(async e=>{let t=y[e.field].trim(),n=Z.current[e.id]+=1;if(!t){H(t=>({...t,[e.id]:{status:`error`,message:`Enter an API key first.`}}));return}H(t=>({...t,[e.id]:{status:`testing`,message:`Verifying key…`}}));let r=()=>!X.current||Z.current[e.id]!==n;try{let n=v();if(n?.invoke){let i=await n.invoke(`provider:test`,{kind:e.kind,provider:e.id,apiKey:t});if(r())return;if(i&&typeof i.ok==`boolean`){H(t=>({...t,[e.id]:{status:i.ok?`ok`:`error`,message:i.ok?`${e.name} key verified${i.latencyMs?` (${i.latencyMs}ms)`:``}.`:i.error??`Key verification failed.`}}));return}}let i=e.id===`anthropic`?`https://api.anthropic.com/v1/models`:`https://api.deepgram.com/v1/projects`,a=e.id===`anthropic`?{"x-api-key":t,"anthropic-version":`2023-06-01`}:{Authorization:`Token ${t}`},o=await fetch(i,{method:`GET`,headers:a});if(r())return;o.ok?H(t=>({...t,[e.id]:{status:`ok`,message:`${e.name} key verified.`}})):o.status===401||o.status===403?H(t=>({...t,[e.id]:{status:`error`,message:`Authentication rejected (invalid key).`}})):H(t=>({...t,[e.id]:{status:`error`,message:`Verification returned HTTP ${o.status}.`}}))}catch{if(r())return;H(t=>({...t,[e.id]:{status:`error`,message:`Network check failed. Save settings and test directly during dictation.`}}))}},[y]),rt=r.useCallback(async()=>{let e=y.t3NoteBotWebhookUrl.trim(),t=y.t3NoteBotToken.trim(),n=se.current+=1,r=()=>!X.current||se.current!==n;if(!e){W({status:`error`,message:`Enter a T3 Note Bot webhook URL first.`});return}let i=S(e);if(!i.valid)W({status:`error`,message:i.error??`Invalid webhook URL.`});else{W({status:`testing`,message:`Sending test ping…`});try{let n=v();if(f){let n=await f(e,t||void 0);if(r())return;W({status:n.ok?`ok`:`error`,message:n.message});return}if(n?.testWebhook){let i=await n.testWebhook(e,t||void 0);if(r())return;W({status:i.ok?`ok`:`error`,message:i.message});return}let i={"Content-Type":`application/json`};t&&(i.Authorization=`Bearer ${t}`,i[`X-Webhook-Secret`]=t);let a=await fetch(e,{method:`POST`,headers:i,body:JSON.stringify({id:`test-${Date.now()}`,event:`openflow.t3-note.test`,source:`open-flow`,kind:y.t3NoteBotKind,project:y.t3NoteBotProject.trim()||null,tags:x(y.t3NoteBotTags),body:`Test note ping from Open Flow Settings.`,createdAt:Date.now()})});if(r())return;a.ok?W({status:`ok`,message:`Webhook reachable (HTTP ${a.status}).`}):W({status:`error`,message:`Webhook returned HTTP ${a.status}.`})}catch{if(r())return;W({status:`error`,message:`Could not reach webhook URL. Check host availability or network rules.`})}}},[y.t3NoteBotKind,y.t3NoteBotProject,y.t3NoteBotTags,y.t3NoteBotToken,y.t3NoteBotWebhookUrl,f]),it=r.useMemo(()=>p.find(e=>e.id===y.tone)??p[0],[y.tone]),at=y.provider===`openai`?!y.openaiApiKey.trim():!y.groqApiKey.trim();return i.jsxs(`div`,{className:`of-settings-root ${h}`,children:[i.jsx(`style`,{children:re}),i.jsxs(`header`,{className:`of-settings-header`,children:[i.jsxs(`div`,{children:[i.jsx(`h2`,{className:`of-settings-title`,children:`Dictation & Engine Settings`}),i.jsx(`p`,{className:`of-settings-subtitle`,children:`Configure API keys, T3 Note Bot webhook forwarding, dictation hotkeys, auto-paste behavior, and writing tone.`})]}),i.jsxs(`div`,{className:`of-header-status`,children:[J&&i.jsx(`span`,{role:`status`,className:`of-status-pill ${J.kind===`error`?`is-error`:`is-success`}`,children:J.text}),!J&&Q&&i.jsx(`span`,{className:`of-status-pill is-dirty`,children:`Unsaved changes`})]})]}),i.jsxs(`div`,{className:`of-settings-sections`,children:[i.jsxs(`section`,{className:`of-card`,"aria-labelledby":`${g}-api-heading`,children:[i.jsxs(`div`,{className:`of-card-header`,children:[i.jsx(`div`,{className:`of-card-icon`,children:i.jsx(N,{})}),i.jsxs(`div`,{children:[i.jsx(`h3`,{id:`${g}-api-heading`,className:`of-card-title`,children:`AI Providers & API Keys`}),i.jsx(`p`,{className:`of-card-subtitle`,children:`Select your active transcription & formatting engine and manage local API keys.`})]})]}),i.jsx(`div`,{className:`of-provider-grid`,role:`radiogroup`,"aria-label":`Active AI provider`,children:s.map(e=>{let t=y.provider===e.id,n=e.id===`openai`?y.openaiApiKey:y.groqApiKey,r=B[e.id],a=ie[e.id],o=n.trim().length>0&&!n.trim().startsWith(e.prefixHint),s=`${g}-key-${e.id}`;return i.jsxs(`div`,{className:`of-provider-card ${t?`is-selected`:``}`,children:[i.jsxs(`div`,{className:`of-provider-top`,children:[i.jsxs(`button`,{type:`button`,role:`radio`,"aria-checked":t,className:`of-provider-select`,onClick:()=>$({provider:e.id}),children:[i.jsx(`span`,{className:`of-radio-dot ${t?`is-selected`:``}`}),i.jsx(`span`,{className:`of-provider-name`,children:e.name}),i.jsx(`span`,{className:`of-badge`,children:e.badge})]}),t&&i.jsx(`span`,{className:`of-active-tag`,children:`Active`})]}),i.jsx(`p`,{className:`of-provider-desc`,children:e.description}),i.jsxs(`label`,{htmlFor:s,className:`of-field-label`,children:[e.name,` API Key`]}),i.jsxs(`div`,{className:`of-input-group`,children:[i.jsx(`input`,{id:s,type:r?`text`:`password`,value:n,placeholder:e.placeholder,autoComplete:`off`,spellCheck:!1,className:`of-input`,onChange:t=>{let n=t.target.value;H(t=>({...t,[e.id]:{status:`idle`}})),$(e.id===`openai`?{openaiApiKey:n}:{groqApiKey:n})}}),i.jsx(`button`,{type:`button`,className:`of-icon-btn`,"aria-label":r?`Hide ${e.name} API key`:`Show ${e.name} API key`,"aria-pressed":r,onClick:()=>V(t=>({...t,[e.id]:!t[e.id]})),children:i.jsx(F,{open:r})}),i.jsx(`button`,{type:`button`,className:`of-btn-secondary`,disabled:a.status===`testing`||!n.trim(),onClick:()=>void tt(e),children:a.status===`testing`?`Testing…`:`Verify`})]}),o&&i.jsxs(`p`,{className:`of-hint of-hint-warn`,children:[`Typical `,e.name,` keys begin with `,i.jsx(`code`,{children:e.prefixHint}),`.`]}),a.message&&i.jsx(`p`,{className:`of-hint ${a.status===`ok`?`of-hint-ok`:a.status===`error`?`of-hint-error`:``}`,children:a.message})]},e.id)})}),at&&i.jsxs(`div`,{className:`of-callout-warn`,role:`alert`,children:[`Add an API key for`,` `,i.jsx(`strong`,{children:y.provider===`openai`?`OpenAI`:`Groq`}),` to enable dictation.`]}),i.jsxs(`div`,{className:`of-subsection`,children:[i.jsxs(`div`,{className:`of-subsection-header`,children:[i.jsx(`span`,{className:`of-toggle-label`,children:`Optional Provider Keys & Custom Endpoint`}),i.jsx(`p`,{className:`of-toggle-desc`,children:`Configure secondary LLM/STT credentials or route requests through a self-hosted Open Flow proxy server.`})]}),i.jsx(`div`,{className:`of-provider-grid`,children:c.map(e=>{let t=y[e.field],n=B[e.id],r=ie[e.id],a=!!e.prefixHint&&t.trim().length>0&&!t.trim().startsWith(e.prefixHint),o=`${g}-key-${e.id}`;return i.jsxs(`div`,{className:`of-provider-card`,children:[i.jsx(`div`,{className:`of-provider-top`,children:i.jsxs(`div`,{className:`of-provider-select`,children:[i.jsx(`span`,{className:`of-provider-name`,children:e.name}),i.jsx(`span`,{className:`of-badge`,children:e.badge})]})}),i.jsx(`p`,{className:`of-provider-desc`,children:e.description}),i.jsxs(`label`,{htmlFor:o,className:`of-field-label`,children:[e.name,` API Key`]}),i.jsxs(`div`,{className:`of-input-group`,children:[i.jsx(`input`,{id:o,type:n?`text`:`password`,value:t,placeholder:e.placeholder,autoComplete:`off`,spellCheck:!1,className:`of-input`,onChange:t=>{let n=t.target.value;H(t=>({...t,[e.id]:{status:`idle`}})),$({[e.field]:n})}}),i.jsx(`button`,{type:`button`,className:`of-icon-btn`,"aria-label":n?`Hide ${e.name} API key`:`Show ${e.name} API key`,"aria-pressed":n,onClick:()=>V(t=>({...t,[e.id]:!t[e.id]})),children:i.jsx(F,{open:n})}),i.jsx(`button`,{type:`button`,className:`of-btn-secondary`,"aria-label":e.verifyAriaLabel,disabled:r.status===`testing`||!t.trim(),onClick:()=>void nt(e),children:r.status===`testing`?`Testing…`:`Test Key`})]}),a&&i.jsxs(`p`,{className:`of-hint of-hint-warn`,children:[`Typical `,e.name,` keys begin with `,i.jsx(`code`,{children:e.prefixHint}),`.`]}),r.message&&i.jsx(`p`,{className:`of-hint ${r.status===`ok`?`of-hint-ok`:r.status===`error`?`of-hint-error`:``}`,children:r.message})]},e.id)})}),i.jsxs(`div`,{className:`of-field-block`,children:[i.jsx(`label`,{htmlFor:`${g}-custom-endpoint`,className:`of-field-label`,children:`Custom Proxy / Server Endpoint URL (Optional)`}),i.jsx(`input`,{id:`${g}-custom-endpoint`,type:`url`,value:y.customEndpointUrl,placeholder:`https://open-flow-server.example.com or http://127.0.0.1:3001`,autoComplete:`off`,spellCheck:!1,className:`of-input`,onChange:e=>$({customEndpointUrl:e.target.value})}),le.valid?i.jsx(`p`,{className:`of-hint`,children:`Leave empty to connect directly to Groq or OpenAI APIs.`}):i.jsx(`p`,{className:`of-hint of-hint-error`,children:le.error})]})]})]}),i.jsxs(`section`,{className:`of-card`,"aria-labelledby":`${g}-t3bot-heading`,children:[i.jsxs(`div`,{className:`of-card-header`,children:[i.jsx(`div`,{className:`of-card-icon`,children:i.jsx(P,{})}),i.jsxs(`div`,{children:[i.jsx(`h3`,{id:`${g}-t3bot-heading`,className:`of-card-title`,children:`T3 Note Bot Webhook & URL`}),i.jsx(`p`,{className:`of-card-subtitle`,children:`Forward dictated notes, tasks, and meeting summaries directly to your T3 Note Bot endpoint.`})]})]}),i.jsx(`div`,{className:`of-toggle-stack`,children:i.jsx(R,{id:`${g}-t3bot-enabled`,checked:y.t3NoteBotEnabled,label:`Enable T3 Note Bot integration`,description:`Dispatch voice notes and triggered transcripts to your T3 Note Bot webhook URL.`,onChange:e=>{W({status:`idle`}),$({t3NoteBotEnabled:e})}})}),i.jsxs(`div`,{className:`of-field-grid`,children:[i.jsxs(`div`,{className:`of-field-block`,children:[i.jsx(`label`,{htmlFor:`${g}-t3bot-url`,className:`of-field-label`,children:`T3 Note Bot Webhook URL`}),i.jsxs(`div`,{className:`of-input-group`,children:[i.jsx(`input`,{id:`${g}-t3bot-url`,type:`url`,value:y.t3NoteBotWebhookUrl,placeholder:`https://your-t3-note-bot.example.com/webhook/notes`,autoComplete:`off`,spellCheck:!1,className:`of-input`,onChange:e=>{W({status:`idle`}),$({t3NoteBotWebhookUrl:e.target.value})}}),i.jsx(`button`,{type:`button`,className:`of-btn-secondary`,disabled:U.status===`testing`||!y.t3NoteBotWebhookUrl.trim(),onClick:()=>void rt(),children:U.status===`testing`?`Testing…`:`Test Webhook`})]}),!ue.valid&&i.jsx(`p`,{className:`of-hint of-hint-error`,children:ue.error}),U.message&&i.jsx(`p`,{className:`of-hint ${U.status===`ok`?`of-hint-ok`:U.status===`error`?`of-hint-error`:``}`,children:U.message})]}),i.jsxs(`div`,{className:`of-field-block`,children:[i.jsx(`label`,{htmlFor:`${g}-t3bot-token`,className:`of-field-label`,children:`Webhook Secret / API Key (Optional)`}),i.jsxs(`div`,{className:`of-input-group`,children:[i.jsx(`input`,{id:`${g}-t3bot-token`,type:B.t3NoteBotToken?`text`:`password`,value:y.t3NoteBotToken,placeholder:`Optional Bearer token or webhook secret`,autoComplete:`off`,spellCheck:!1,className:`of-input`,onChange:e=>{W({status:`idle`}),$({t3NoteBotToken:e.target.value})}}),i.jsx(`button`,{type:`button`,className:`of-icon-btn`,"aria-label":B.t3NoteBotToken?`Hide T3 Note Bot token`:`Show T3 Note Bot token`,"aria-pressed":B.t3NoteBotToken,onClick:()=>V(e=>({...e,t3NoteBotToken:!e.t3NoteBotToken})),children:i.jsx(F,{open:B.t3NoteBotToken})})]}),i.jsxs(`p`,{className:`of-hint`,children:[`Sent in `,i.jsx(`code`,{children:`Authorization: Bearer`}),` and `,i.jsx(`code`,{children:`X-Webhook-Secret`}),` headers.`]})]}),i.jsxs(`div`,{className:`of-field-block`,children:[i.jsx(`label`,{htmlFor:`${g}-t3bot-project`,className:`of-field-label`,children:`Default Project / Workspace (Optional)`}),i.jsx(`input`,{id:`${g}-t3bot-project`,type:`text`,value:y.t3NoteBotProject,placeholder:`e.g. inbox, engineering, personal`,autoComplete:`off`,spellCheck:!1,className:`of-input`,onChange:e=>$({t3NoteBotProject:e.target.value})})]}),i.jsxs(`div`,{className:`of-field-block`,children:[i.jsx(`label`,{htmlFor:`${g}-t3bot-tags`,className:`of-field-label`,children:`Default Tags (Comma-separated)`}),i.jsx(`input`,{id:`${g}-t3bot-tags`,type:`text`,value:y.t3NoteBotTags,placeholder:`e.g. voice, inbox, open-flow`,autoComplete:`off`,spellCheck:!1,className:`of-input`,onChange:e=>$({t3NoteBotTags:e.target.value})})]})]}),i.jsxs(`div`,{className:`of-subsection`,children:[i.jsx(`span`,{className:`of-field-label`,children:`Default Note Classification`}),i.jsx(`div`,{className:`of-chip-row`,role:`radiogroup`,"aria-label":`Default T3 note kind`,children:d.map(e=>{let t=y.t3NoteBotKind===e.value;return i.jsx(`button`,{type:`button`,role:`radio`,"aria-checked":t,className:`of-mini-chip ${t?`is-selected`:``}`,onClick:()=>$({t3NoteBotKind:e.value}),children:e.label},e.value)})})]}),i.jsxs(`div`,{className:`of-segmented-row of-subsection`,children:[i.jsxs(`div`,{children:[i.jsx(`span`,{className:`of-toggle-label`,children:`Note Dispatch Rule`}),i.jsx(`p`,{className:`of-toggle-desc`,children:`Send every dictation or only utterances beginning with a spoken note trigger.`})]}),i.jsxs(`div`,{className:`of-segmented`,role:`radiogroup`,"aria-label":`T3 Note Bot dispatch rule`,children:[i.jsx(`button`,{type:`button`,role:`radio`,"aria-checked":y.t3NoteBotSendMode===`always`,className:`of-seg-btn ${y.t3NoteBotSendMode===`always`?`is-selected`:``}`,onClick:()=>$({t3NoteBotSendMode:`always`}),children:`Every Dictation`}),i.jsx(`button`,{type:`button`,role:`radio`,"aria-checked":y.t3NoteBotSendMode===`trigger`,className:`of-seg-btn ${y.t3NoteBotSendMode===`trigger`?`is-selected`:``}`,onClick:()=>$({t3NoteBotSendMode:`trigger`}),children:`Trigger Prefix`})]})]}),y.t3NoteBotSendMode===`trigger`&&i.jsxs(`div`,{className:`of-field-block`,children:[i.jsx(`label`,{htmlFor:`${g}-t3bot-prefix`,className:`of-field-label`,children:`Note Trigger Prefix`}),i.jsx(`input`,{id:`${g}-t3bot-prefix`,type:`text`,value:y.t3NoteBotTriggerPrefix,placeholder:`note:`,autoComplete:`off`,spellCheck:!1,className:`of-input`,onChange:e=>$({t3NoteBotTriggerPrefix:e.target.value})}),i.jsxs(`p`,{className:`of-hint`,children:[`Only dictations starting with `,i.jsx(`code`,{children:y.t3NoteBotTriggerPrefix.trim()||`note:`}),` will be forwarded to T3 Note Bot.`]})]}),i.jsx(`div`,{className:`of-subsection`,children:i.jsx(R,{id:`${g}-t3bot-metadata`,checked:y.t3NoteBotIncludeMetadata,disabled:!y.t3NoteBotEnabled,label:`Auto-attach active app & context metadata`,description:`Includes source app name, window title, raw transcript, and timestamp in the T3 payload.`,onChange:e=>$({t3NoteBotIncludeMetadata:e})})}),y.t3NoteBotEnabled&&!y.t3NoteBotWebhookUrl.trim()&&i.jsx(`div`,{className:`of-callout-warn`,role:`alert`,children:`T3 Note Bot is enabled, but no webhook URL is configured yet.`})]}),i.jsxs(`section`,{className:`of-card`,"aria-labelledby":`${g}-hotkey-heading`,children:[i.jsxs(`div`,{className:`of-card-header`,children:[i.jsx(`div`,{className:`of-card-icon`,children:i.jsx(te,{})}),i.jsxs(`div`,{children:[i.jsx(`h3`,{id:`${g}-hotkey-heading`,className:`of-card-title`,children:`Dictation Hotkeys`}),i.jsx(`p`,{className:`of-card-subtitle`,children:`Configure your primary dictation trigger, quick T3 note shortcut, call recording, and cancel key.`})]})]}),i.jsxs(`div`,{className:`of-hotkey-bar`,children:[i.jsxs(`div`,{className:`of-hotkey-current`,children:[i.jsx(`span`,{className:`of-field-label`,children:`Current Shortcut`}),i.jsx(`kbd`,{className:`of-kbd`,children:O(y.hotkey)})]}),i.jsxs(`div`,{className:`of-hotkey-actions`,children:[i.jsx(`button`,{type:`button`,className:`of-btn-secondary ${G===`primary`?`is-recording`:``}`,onClick:()=>K(e=>e===`primary`?null:`primary`),children:G===`primary`?`Press shortcut (Esc to cancel)…`:`Record Custom Shortcut`}),y.hotkey!==o.hotkey&&i.jsx(`button`,{type:`button`,className:`of-btn-ghost`,onClick:()=>$({hotkey:o.hotkey}),children:`Reset`})]})]}),i.jsx(`div`,{className:`of-preset-grid`,role:`radiogroup`,"aria-label":`Hotkey presets`,children:l.map(e=>{let t=y.hotkey===e.value;return i.jsxs(`button`,{type:`button`,role:`radio`,"aria-checked":t,className:`of-preset-chip ${t?`is-selected`:``}`,onClick:()=>{K(null),$({hotkey:e.value})},children:[i.jsx(`span`,{className:`of-preset-label`,children:e.label}),i.jsx(`span`,{className:`of-preset-hint`,children:e.hint})]},e.value)})}),i.jsxs(`div`,{className:`of-segmented-row`,children:[i.jsxs(`div`,{children:[i.jsx(`span`,{className:`of-toggle-label`,children:`Activation Mode`}),i.jsx(`p`,{className:`of-toggle-desc`,children:`Hold for quick phrases, or tap once to start and tap again to finish.`})]}),i.jsxs(`div`,{className:`of-segmented`,role:`radiogroup`,"aria-label":`Hotkey activation mode`,children:[i.jsx(`button`,{type:`button`,role:`radio`,"aria-checked":y.hotkeyMode===`hold`,className:`of-seg-btn ${y.hotkeyMode===`hold`?`is-selected`:``}`,onClick:()=>$({hotkeyMode:`hold`}),children:`Push-to-Talk`}),i.jsx(`button`,{type:`button`,role:`radio`,"aria-checked":y.hotkeyMode===`toggle`,className:`of-seg-btn ${y.hotkeyMode===`toggle`?`is-selected`:``}`,onClick:()=>$({hotkeyMode:`toggle`}),children:`Tap to Toggle`})]})]}),i.jsxs(`div`,{className:`of-subsection of-secondary-hotkeys`,children:[ee.map(e=>{let t=y[e.field],n=G===e.target;return i.jsxs(`div`,{className:`of-hotkey-subrow`,children:[i.jsxs(`div`,{className:`of-hotkey-subcopy`,children:[i.jsx(`span`,{className:`of-toggle-label`,children:e.label}),i.jsx(`p`,{className:`of-toggle-desc`,children:e.description})]}),i.jsxs(`div`,{className:`of-hotkey-actions`,children:[i.jsx(`kbd`,{className:`of-kbd`,children:t?O(t):`Not set`}),i.jsx(`button`,{type:`button`,className:`of-btn-secondary ${n?`is-recording`:``}`,onClick:()=>K(t=>t===e.target?null:e.target),children:n?`Press keys (Esc to cancel)…`:e.buttonLabel}),t?i.jsx(`button`,{type:`button`,className:`of-btn-ghost`,onClick:()=>$({[e.field]:``}),children:`Clear`}):i.jsxs(`button`,{type:`button`,className:`of-mini-chip`,onClick:()=>{K(null),$({[e.field]:e.recommendedHint})},children:[`Use `,O(e.recommendedHint)]})]})]},e.target)}),i.jsxs(`div`,{className:`of-hotkey-subrow`,children:[i.jsxs(`div`,{className:`of-hotkey-subcopy`,children:[i.jsx(`span`,{className:`of-toggle-label`,children:`Cancel Dictation Key`}),i.jsx(`p`,{className:`of-toggle-desc`,children:`Immediately discard the active recording without pasting or saving.`})]}),i.jsxs(`div`,{className:`of-hotkey-actions`,children:[i.jsx(`kbd`,{className:`of-kbd`,children:O(y.cancelHotkey)}),u.map(e=>i.jsx(`button`,{type:`button`,className:`of-mini-chip ${y.cancelHotkey===e.value?`is-selected`:``}`,onClick:()=>{K(null),$({cancelHotkey:e.value})},children:e.label},e.value)),i.jsx(`button`,{type:`button`,className:`of-btn-secondary ${G===`cancel`?`is-recording`:``}`,onClick:()=>K(e=>e===`cancel`?null:`cancel`),children:G===`cancel`?`Press key (Esc to cancel)…`:`Set Cancel Key`})]})]}),de.length>0&&i.jsx(`div`,{className:`of-callout-warn`,role:`alert`,children:de.map(e=>i.jsx(`div`,{children:e},e))})]})]}),i.jsxs(`section`,{className:`of-card`,"aria-labelledby":`${g}-paste-heading`,children:[i.jsxs(`div`,{className:`of-card-header`,children:[i.jsx(`div`,{className:`of-card-icon`,children:i.jsx(ne,{})}),i.jsxs(`div`,{children:[i.jsx(`h3`,{id:`${g}-paste-heading`,className:`of-card-title`,children:`Output & Auto-Paste`}),i.jsx(`p`,{className:`of-card-subtitle`,children:`Control how completed transcriptions are inserted into your active application.`})]})]}),i.jsxs(`div`,{className:`of-toggle-stack`,children:[i.jsx(R,{id:`${g}-autopaste`,checked:y.autoPaste,label:`Auto-paste into active app`,description:`Automatically inserts transcribed text at your cursor. When disabled, text is copied to your clipboard instead.`,onChange:e=>$({autoPaste:e})}),i.jsx(R,{id:`${g}-restore-clip`,checked:y.restoreClipboard,disabled:!y.autoPaste,label:`Restore previous clipboard contents`,description:`Restores whatever was on your clipboard before dictation right after auto-pasting.`,onChange:e=>$({restoreClipboard:e})})]})]}),i.jsxs(`section`,{className:`of-card`,"aria-labelledby":`${g}-tone-heading`,children:[i.jsxs(`div`,{className:`of-card-header`,children:[i.jsx(`div`,{className:`of-card-icon`,children:i.jsx(I,{})}),i.jsxs(`div`,{children:[i.jsx(`h3`,{id:`${g}-tone-heading`,className:`of-card-title`,children:`Tone & Writing Style`}),i.jsx(`p`,{className:`of-card-subtitle`,children:`Choose how Open Flow cleans up filler words, grammar, and phrasing.`})]})]}),i.jsx(`div`,{className:`of-tone-grid`,role:`radiogroup`,"aria-label":`Tone and writing style`,children:p.map(e=>{let t=y.tone===e.id;return i.jsxs(`button`,{type:`button`,role:`radio`,"aria-checked":t,className:`of-tone-card ${t?`is-selected`:``}`,onClick:()=>$({tone:e.id}),children:[i.jsxs(`div`,{className:`of-tone-card-top`,children:[i.jsx(`span`,{className:`of-tone-name`,children:e.label}),t&&i.jsx(`span`,{className:`of-tone-check`,children:i.jsx(L,{})})]}),i.jsx(`p`,{className:`of-tone-desc`,children:e.summary})]},e.id)})}),y.tone===`custom`&&i.jsxs(`div`,{className:`of-custom-tone`,children:[i.jsx(`label`,{htmlFor:`${g}-custom-tone`,className:`of-field-label`,children:`Custom Style Instructions`}),i.jsx(`textarea`,{id:`${g}-custom-tone`,rows:3,maxLength:600,value:y.customTonePrompt,placeholder:`Example: Format as concise bullet points in British English with no emojis.`,className:`of-textarea`,onChange:e=>$({customTonePrompt:e.target.value})}),i.jsxs(`div`,{className:`of-textarea-meta`,children:[i.jsx(`span`,{children:`Applied as formatting instructions after speech transcription.`}),i.jsxs(`span`,{children:[y.customTonePrompt.length,`/600`]})]})]}),i.jsxs(`div`,{className:`of-preview-box`,children:[i.jsxs(`div`,{className:`of-preview-col`,children:[i.jsx(`span`,{className:`of-preview-label`,children:`Spoken`}),i.jsxs(`p`,{className:`of-preview-text is-raw`,children:[`“`,m,`”`]})]}),i.jsxs(`div`,{className:`of-preview-col`,children:[i.jsxs(`span`,{className:`of-preview-label`,children:[it.label,` Output`]}),i.jsxs(`p`,{className:`of-preview-text`,children:[`“`,it.sampleOutput,`”`]})]})]})]})]}),i.jsxs(`footer`,{className:`of-settings-footer`,children:[i.jsx(`button`,{type:`button`,className:`of-btn-ghost`,disabled:q||M(y,o),onClick:()=>{H(z),W({status:`idle`}),K(null),$(o)},children:`Reset to Defaults`}),i.jsxs(`div`,{className:`of-footer-right`,children:[Q&&i.jsx(`button`,{type:`button`,className:`of-btn-secondary`,disabled:q,onClick:()=>{Y(null),K(null),b(k),n?.(k)},children:`Discard`}),i.jsx(`button`,{type:`button`,className:`of-btn-primary`,disabled:q||!Q,onClick:()=>void et(),children:q?`Saving…`:`Save Settings`})]})]})]})}var re=`
.of-settings-root {
  --of-bg: var(--hub-bg-surface-subtle, #f7f7fa);
  --of-surface: var(--hub-bg-surface, #ffffff);
  --of-surface-elevated: var(--hub-bg-surface-subtle, #f4f4f7);
  --of-border: var(--hub-border-subtle, rgba(0, 0, 0, 0.085));
  --of-border-strong: var(--hub-border-strong, rgba(0, 0, 0, 0.16));
  --of-text: var(--hub-text-primary, #141418);
  --of-text-muted: var(--hub-text-secondary, #5c5c66);
  --of-accent: var(--hub-accent, #007aff);
  --of-accent-hover: var(--hub-accent-hover, #0066dc);
  --of-accent-soft: var(--hub-accent-soft, rgba(0, 122, 255, 0.11));
  --of-accent-fg: var(--hub-accent-fg, #ffffff);
  --of-success: #15803d;
  --of-success-bg: rgba(21, 128, 61, 0.11);
  --of-warn: #b45309;
  --of-warn-bg: rgba(217, 119, 6, 0.12);
  --of-danger: #b91c1c;
  --of-danger-bg: rgba(220, 38, 38, 0.11);

  color: var(--of-text);
  font-family: var(--hub-font-sans, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif);
  width: 100%;
  box-sizing: border-box;
}

@media (prefers-color-scheme: dark) {
  .of-settings-root {
    --of-bg: var(--hub-bg-canvas, #131316);
    --of-surface: var(--hub-bg-surface, #1b1b1f);
    --of-surface-elevated: var(--hub-bg-surface-subtle, #222227);
    --of-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.09));
    --of-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.18));
    --of-text: var(--hub-text-primary, #f5f5f7);
    --of-text-muted: var(--hub-text-secondary, #a1a1aa);
    --of-accent: var(--hub-accent, #0a84ff);
    --of-accent-hover: var(--hub-accent-hover, #3399ff);
    --of-accent-soft: var(--hub-accent-soft, rgba(10, 132, 255, 0.18));
    --of-success: #4ade80;
    --of-success-bg: rgba(34, 197, 94, 0.14);
    --of-warn: #fbbf24;
    --of-warn-bg: rgba(245, 158, 11, 0.14);
    --of-danger: #f87171;
    --of-danger-bg: rgba(239, 68, 68, 0.15);
  }
}

[data-theme="light"] .of-settings-root {
  --of-bg: var(--hub-bg-surface-subtle, #f7f7fa);
  --of-surface: var(--hub-bg-surface, #ffffff);
  --of-surface-elevated: var(--hub-bg-surface-subtle, #f4f4f7);
  --of-border: var(--hub-border-subtle, rgba(0, 0, 0, 0.085));
  --of-border-strong: var(--hub-border-strong, rgba(0, 0, 0, 0.16));
  --of-text: var(--hub-text-primary, #141418);
  --of-text-muted: var(--hub-text-secondary, #5c5c66);
  --of-accent: var(--hub-accent, #007aff);
  --of-accent-hover: var(--hub-accent-hover, #0066dc);
  --of-accent-soft: var(--hub-accent-soft, rgba(0, 122, 255, 0.11));
  --of-success: #15803d;
  --of-success-bg: rgba(21, 128, 61, 0.11);
  --of-warn: #b45309;
  --of-warn-bg: rgba(217, 119, 6, 0.12);
  --of-danger: #b91c1c;
  --of-danger-bg: rgba(220, 38, 38, 0.11);
}

[data-theme="dark"] .of-settings-root {
  --of-bg: var(--hub-bg-canvas, #131316);
  --of-surface: var(--hub-bg-surface, #1b1b1f);
  --of-surface-elevated: var(--hub-bg-surface-subtle, #222227);
  --of-border: var(--hub-border-subtle, rgba(255, 255, 255, 0.09));
  --of-border-strong: var(--hub-border-strong, rgba(255, 255, 255, 0.18));
  --of-text: var(--hub-text-primary, #f5f5f7);
  --of-text-muted: var(--hub-text-secondary, #a1a1aa);
  --of-accent: var(--hub-accent, #0a84ff);
  --of-accent-hover: var(--hub-accent-hover, #3399ff);
  --of-accent-soft: var(--hub-accent-soft, rgba(10, 132, 255, 0.18));
  --of-success: #4ade80;
  --of-success-bg: rgba(34, 197, 94, 0.14);
  --of-warn: #fbbf24;
  --of-warn-bg: rgba(245, 158, 11, 0.14);
  --of-danger: #f87171;
  --of-danger-bg: rgba(239, 68, 68, 0.15);
}

.of-settings-root *,
.of-settings-root *::before,
.of-settings-root *::after {
  box-sizing: border-box;
}

.of-settings-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 18px;
}

.of-settings-title {
  margin: 0;
  font-size: 19px;
  font-weight: 650;
  letter-spacing: -0.02em;
}

.of-settings-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--of-text-muted);
  line-height: 1.45;
}

.of-header-status {
  flex-shrink: 0;
}

.of-status-pill {
  display: inline-flex;
  align-items: center;
  padding: 5px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 550;
  border: 1px solid var(--of-border);
}

.of-status-pill.is-dirty {
  background: var(--of-warn-bg);
  border-color: rgba(245, 158, 11, 0.35);
  color: var(--of-warn);
}

.of-status-pill.is-success {
  background: var(--of-success-bg);
  border-color: rgba(34, 197, 94, 0.35);
  color: var(--of-success);
}

.of-status-pill.is-error {
  background: var(--of-danger-bg);
  border-color: rgba(239, 68, 68, 0.35);
  color: var(--of-danger);
}

.of-settings-sections {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.of-card {
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  border-radius: 14px;
  padding: 20px;
  box-shadow: var(--hub-shadow-xs, 0 1px 2px rgba(0, 0, 0, 0.04));
}

.of-card-header {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 16px;
}

.of-card-icon {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  background: var(--of-accent-soft);
  color: var(--of-accent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.of-card-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.of-card-subtitle {
  margin: 3px 0 0;
  font-size: 12.5px;
  color: var(--of-text-muted);
}

.of-subsection {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--of-border);
}

.of-subsection-header {
  margin-bottom: 12px;
}

.of-field-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 14px;
  margin-top: 14px;
}

.of-field-block {
  margin-top: 12px;
}

.of-field-grid .of-field-block {
  margin-top: 0;
}

.of-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.of-provider-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
  gap: 12px;
}

.of-provider-card {
  background: var(--of-surface-elevated);
  border: 1px solid var(--of-border);
  border-radius: 11px;
  padding: 15px;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.of-provider-card.is-selected {
  border-color: var(--of-accent);
  background: var(--of-accent-soft);
}

.of-provider-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.of-provider-select {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: none;
  border: none;
  padding: 0;
  color: inherit;
  cursor: pointer;
  font: inherit;
}

.of-radio-dot {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 1.5px solid var(--of-border-strong);
  position: relative;
}

.of-radio-dot.is-selected {
  border-color: var(--of-accent);
}

.of-radio-dot.is-selected::after {
  content: '';
  position: absolute;
  inset: 3px;
  border-radius: 50%;
  background: var(--of-accent);
}

.of-provider-name {
  font-weight: 600;
  font-size: 14px;
}

.of-badge {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--of-border);
  color: var(--of-text-muted);
}

.of-active-tag {
  font-size: 11px;
  font-weight: 600;
  color: var(--of-accent);
}

.of-provider-desc {
  margin: 0 0 12px;
  font-size: 12.5px;
  color: var(--of-text-muted);
  line-height: 1.4;
}

.of-field-label {
  display: block;
  font-size: 12px;
  font-weight: 550;
  color: var(--of-text-muted);
  margin-bottom: 6px;
}

.of-input-group {
  display: flex;
  align-items: center;
  gap: 6px;
}

.of-input,
.of-textarea {
  width: 100%;
  background: var(--of-surface);
  color: var(--of-text);
  border: 1px solid var(--of-border-strong);
  border-radius: 8px;
  padding: 8px 10px;
  font-size: 13px;
  font-family: var(--hub-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  outline: none;
  transition: border-color 0.15s ease;
}

.of-textarea {
  font-family: inherit;
  resize: vertical;
  line-height: 1.45;
}

.of-input:focus,
.of-textarea:focus {
  border-color: var(--of-accent);
}

.of-icon-btn,
.of-btn-secondary,
.of-btn-primary,
.of-btn-ghost,
.of-mini-chip {
  border-radius: 8px;
  font-size: 12.5px;
  font-weight: 550;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
  font-family: inherit;
}

.of-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  background: var(--of-surface);
  color: var(--of-text-muted);
  border: 1px solid var(--of-border-strong);
}

.of-icon-btn:hover {
  color: var(--of-text);
}

.of-btn-secondary {
  height: 34px;
  padding: 0 12px;
  flex-shrink: 0;
  background: var(--of-surface);
  color: var(--of-text);
  border: 1px solid var(--of-border-strong);
}

.of-btn-secondary:hover:not(:disabled) {
  background: var(--of-surface-elevated);
}

.of-btn-secondary.is-recording {
  border-color: var(--of-warn);
  background: var(--of-warn-bg);
  color: var(--of-warn);
}

.of-mini-chip {
  height: 28px;
  padding: 0 9px;
  font-size: 12px;
  background: var(--of-surface-elevated);
  color: var(--of-text-muted);
  border: 1px solid var(--of-border);
}

.of-mini-chip:hover {
  color: var(--of-text);
  border-color: var(--of-border-strong);
}

.of-mini-chip.is-selected {
  border-color: var(--of-accent);
  background: var(--of-accent-soft);
  color: var(--of-accent);
}

.of-btn-primary {
  height: 36px;
  padding: 0 16px;
  background: var(--of-accent);
  color: var(--of-accent-fg);
  border: 1px solid transparent;
}

.of-btn-primary:hover:not(:disabled) {
  background: var(--of-accent-hover);
}

.of-btn-ghost {
  height: 34px;
  padding: 0 10px;
  background: transparent;
  color: var(--of-text-muted);
  border: 1px solid transparent;
}

.of-btn-ghost:hover:not(:disabled) {
  color: var(--of-text);
  background: var(--of-surface-elevated);
}

.of-settings-root button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.of-settings-root button:focus-visible {
  outline: 2px solid var(--of-accent);
  outline-offset: 2px;
}

.of-hint {
  margin: 7px 0 0;
  font-size: 12px;
  color: var(--of-text-muted);
}

.of-hint-warn {
  color: var(--of-warn);
}

.of-hint-ok {
  color: var(--of-success);
}

.of-hint-error {
  color: var(--of-danger);
}

.of-callout-warn {
  margin-top: 14px;
  padding: 10px 12px;
  border-radius: 9px;
  background: var(--of-warn-bg);
  border: 1px solid rgba(245, 158, 11, 0.35);
  color: var(--of-warn);
  font-size: 12.5px;
}

.of-hotkey-bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  background: var(--of-surface-elevated);
  border: 1px solid var(--of-border);
  border-radius: 10px;
  margin-bottom: 14px;
}

.of-hotkey-current {
  display: flex;
  align-items: center;
  gap: 10px;
}

.of-hotkey-current .of-field-label {
  margin: 0;
}

.of-kbd {
  display: inline-block;
  padding: 4px 10px;
  border-radius: 7px;
  background: var(--of-surface);
  border: 1px solid var(--of-border-strong);
  font-family: var(--hub-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 12.5px;
  font-weight: 600;
  color: var(--of-text);
}

.of-hotkey-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.of-secondary-hotkeys {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.of-hotkey-subrow {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.of-hotkey-subcopy {
  min-width: 220px;
  flex: 1 1 240px;
}

.of-preset-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 10px;
  margin-bottom: 16px;
}

.of-preset-chip {
  text-align: left;
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid var(--of-border);
  background: var(--of-surface-elevated);
  color: var(--of-text);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-family: inherit;
}

.of-preset-chip:hover {
  border-color: var(--of-border-strong);
}

.of-preset-chip.is-selected {
  border-color: var(--of-accent);
  background: var(--of-accent-soft);
}

.of-preset-label {
  font-size: 13px;
  font-weight: 600;
}

.of-preset-hint {
  font-size: 11.5px;
  color: var(--of-text-muted);
}

.of-segmented-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding-top: 14px;
  border-top: 1px solid var(--of-border);
}

.of-segmented {
  display: inline-flex;
  padding: 3px;
  border-radius: 9px;
  background: var(--of-surface-elevated);
  border: 1px solid var(--of-border);
}

.of-seg-btn {
  padding: 6px 12px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--of-text-muted);
  font-size: 12.5px;
  font-weight: 550;
  cursor: pointer;
  font-family: inherit;
}

.of-seg-btn.is-selected {
  background: var(--of-surface);
  color: var(--of-text);
  box-shadow: var(--hub-shadow-xs, 0 1px 2px rgba(0, 0, 0, 0.08));
}

.of-toggle-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.of-toggle-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}

.of-toggle-row.is-disabled {
  opacity: 0.55;
}

.of-toggle-label {
  display: block;
  font-size: 13.5px;
  font-weight: 550;
  cursor: pointer;
}

.of-toggle-desc {
  margin: 3px 0 0;
  font-size: 12.5px;
  color: var(--of-text-muted);
  line-height: 1.4;
}

.of-switch {
  width: 42px;
  height: 24px;
  border-radius: 999px;
  border: 1px solid var(--of-border-strong);
  background: var(--of-surface-elevated);
  padding: 2px;
  cursor: pointer;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.of-switch.is-checked {
  background: var(--of-accent);
  border-color: var(--of-accent);
}

.of-switch-thumb {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
  transform: translateX(0);
  transition: transform 0.15s ease;
}

.of-switch.is-checked .of-switch-thumb {
  transform: translateX(18px);
}

.of-tone-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 10px;
}

.of-tone-card {
  text-align: left;
  padding: 12px 13px;
  border-radius: 10px;
  border: 1px solid var(--of-border);
  background: var(--of-surface-elevated);
  color: var(--of-text);
  cursor: pointer;
  font-family: inherit;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.of-tone-card:hover {
  border-color: var(--of-border-strong);
}

.of-tone-card.is-selected {
  border-color: var(--of-accent);
  background: var(--of-accent-soft);
}

.of-tone-card-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 5px;
}

.of-tone-name {
  font-size: 13.5px;
  font-weight: 600;
}

.of-tone-check {
  color: var(--of-accent);
  display: inline-flex;
}

.of-tone-desc {
  margin: 0;
  font-size: 12px;
  color: var(--of-text-muted);
  line-height: 1.4;
}

.of-custom-tone {
  margin-top: 14px;
}

.of-textarea-meta {
  display: flex;
  justify-content: space-between;
  margin-top: 6px;
  font-size: 11.5px;
  color: var(--of-text-muted);
}

.of-preview-box {
  margin-top: 14px;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 12px;
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--of-surface-elevated);
  border: 1px solid var(--of-border);
}

.of-preview-label {
  display: block;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--of-text-muted);
  margin-bottom: 4px;
}

.of-preview-text {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--of-text);
  white-space: pre-line;
}

.of-preview-text.is-raw {
  color: var(--of-text-muted);
}

.of-settings-footer {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--of-border);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.of-footer-right {
  display: flex;
  align-items: center;
  gap: 10px;
}
`;export{B as SettingsView,B as default};