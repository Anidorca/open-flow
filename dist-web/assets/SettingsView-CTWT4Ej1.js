import{a as e,n as t,o as n}from"./index-DPzs_J37.js";var r=n(e(),1),i=t(),a=`open-flow:settings:v1`,o={inputDeviceId:``,inputDeviceLabel:``,language:`auto`,sttEngine:`whisper-local`,overlayAlwaysVisible:!0,provider:`groq`,openaiApiKey:``,groqApiKey:``,anthropicApiKey:``,deepgramApiKey:``,customEndpointUrl:``,t3NoteBotEnabled:!1,t3NoteBotWebhookUrl:``,t3NoteBotToken:``,t3NoteBotProject:``,t3NoteBotKind:`note`,t3NoteBotTags:``,t3NoteBotSendMode:`always`,t3NoteBotTriggerPrefix:`note:`,t3NoteBotIncludeMetadata:!0,hotkey:`Control`,toggleHotkey:``,cancelHotkey:`Escape`,mouseButton:``,mouseSendButton:``,keyboardPreset:`custom`,overlayPosition:`bottom`,notchStyle:`pill`,quickT3NoteHotkey:``,callRecordingHotkey:``,transformSelectionHotkey:``,commandModeHotkey:``,hotkeyMode:`hold`,autoPaste:!0,restoreClipboard:!0,tone:`natural`,customTonePrompt:``},s=[{value:`auto`,label:`Auto (Detect language)`},{value:`en`,label:`English`},{value:`de`,label:`Deutsch (German)`},{value:`fr`,label:`Français (French)`},{value:`es`,label:`Español (Spanish)`},{value:`it`,label:`Italiano (Italian)`},{value:`pt`,label:`Português (Portuguese)`},{value:`nl`,label:`Nederlands (Dutch)`},{value:`sq`,label:`Shqip (Albanian)`},{value:`tr`,label:`Türkçe (Turkish)`},{value:`ja`,label:`日本語 (Japanese)`},{value:`zh`,label:`中文 (Chinese)`}],c=[{id:`groq`,name:`Groq`,placeholder:`gsk_••••••••••••••••••••••••••••`,prefixHint:`gsk_`,modelsEndpoint:`https://api.groq.com/openai/v1/models`},{id:`openai`,name:`OpenAI`,placeholder:`sk-••••••••••••••••••••••••••••`,prefixHint:`sk-`,modelsEndpoint:`https://api.openai.com/v1/models`}],l=[{value:`Control`,label:`Control`},{value:`Control+Alt`,label:`Ctrl + Option`},{value:`RightAlt`,label:`Right Option`},{value:`Fn`,label:`Fn`},{value:`Alt+Space`,label:`Option + Space`},{value:`Control+Space`,label:`Ctrl + Space`},{value:`CommandOrControl+Shift+Space`,label:`⌘/Ctrl + Shift + Space`}],u=[{value:``,label:`None`},{value:`Mouse4`,label:`Mouse 4 (Back)`},{value:`Mouse5`,label:`Mouse 5 (Forward)`},{value:`MouseMiddle`,label:`Middle Click`},{value:`Mouse6`,label:`Mouse 6 (Thumb)`}],d=[{value:``,label:`None`},{value:`Mouse4`,label:`Mouse 4 (Back)`},{value:`Mouse5`,label:`Mouse 5 (Forward)`}],f=[{id:`natural`,label:`Natural`},{id:`casual`,label:`Casual`},{id:`formal`,label:`Formal`},{id:`concise`,label:`Concise`},{id:`technical`,label:`Technical`},{id:`email`,label:`Email`},{id:`code`,label:`Code`},{id:`custom`,label:`Custom`}],p=new Set(f.map(e=>e.id)),m=new Set([`note`,`task`,`idea`,`bug`,`meeting-note`,`command`]),ee=new Set([`CommandOrControl`,`RightCommand`,`Control`,`RightControl`,`Alt`,`RightAlt`,`Shift`,`RightShift`,`Fn`]),h=[`CommandOrControl`,`Control`,`Alt`,`RightAlt`,`Shift`,`Fn`],g={Space:`Space`,Enter:`Return`,NumpadEnter:`Return`,Backspace:`Backspace`,Delete:`Delete`,Tab:`Tab`,CapsLock:`CapsLock`,Minus:`Minus`,Equal:`Plus`,NumpadAdd:`Plus`,NumpadSubtract:`Minus`,Home:`Home`,End:`End`,PageUp:`PageUp`,PageDown:`PageDown`,Insert:`Insert`,Period:`.`,Comma:`,`,Slash:`/`,Backslash:`\\`,BracketLeft:`[`,BracketRight:`]`,Semicolon:`;`,Quote:`'`,Backquote:"`"};function _(e){return typeof e==`object`&&!!e&&!Array.isArray(e)}function v(){if(typeof window>`u`)return;let e=window;return e.openflow??e.openFlow??e.electronAPI??e.electron??e.api}function y(e){return e.replace(/^Default\s*-\s*/i,``).replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i,``).trim()}function b(e){if(typeof e==`string`)return e===`professional`?`formal`:p.has(e)?e:void 0}function x(e){if(typeof e==`string`)return m.has(e)?e:void 0}function S(e){if(typeof e==`string`){if(e===`whisper-local`||e===`local-whisper`)return`whisper-local`;if(e===`groq`)return`groq`;if(e===`openai`)return`openai`}}function te(e){return e.split(`,`).map(e=>e.trim()).filter(Boolean)}function ne(e){let t=e.trim();if(!t)return{valid:!0};try{let e=new URL(t);return e.protocol!==`http:`&&e.protocol!==`https:`?{valid:!1,error:`URL must start with http:// or https://`}:{valid:!0}}catch{return{valid:!1,error:`Enter a valid http:// or https:// URL.`}}}function C(e){let t=e.trim();if(!t)return``;let n=t.toLowerCase().replace(/\s+/g,``);return n===`ctrl+alt`||n===`control+alt`||n===`ctrl+option`||n===`control+option`?`Control+Alt`:n===`rightalt`||n===`altright`||n===`rightoption`?`RightAlt`:n===`leftalt`||n===`altleft`||n===`leftoption`?`Alt`:n===`rightctrl`||n===`rightcontrol`||n===`controlright`?`RightControl`:n===`leftctrl`||n===`leftcontrol`||n===`controlleft`||n===`ctrl`||n===`control`?`Control`:n===`rightcmd`||n===`rightcommand`||n===`metaright`?`RightCommand`:n===`rightshift`||n===`shiftright`?`RightShift`:n===`fn`||n===`globe`?`Fn`:n===`capslock`?`CapsLock`:n===`esc`||n===`escape`?`Escape`:n===`alt+space`||n===`option+space`?`Alt+Space`:n===`mouse4`||n===`mouseback`||n===`back`||n===`button4`?`Mouse4`:n===`mouse5`||n===`mouseforward`||n===`forward`||n===`button5`?`Mouse5`:n===`mousemiddle`||n===`middle`||n===`mouse3`||n===`button3`?`MouseMiddle`:n===`mouse6`||n===`button6`?`Mouse6`:t.split(`+`).map(e=>{let t=e.trim(),n=t.toLowerCase();return n===`ctrl`||n===`control`?`Control`:n===`rightctrl`||n===`rightcontrol`||n===`controlright`?`RightControl`:n===`opt`||n===`option`||n===`alt`?`Alt`:n===`rightalt`||n===`altright`||n===`rightoption`?`RightAlt`:n===`cmd`||n===`command`||n===`meta`||n===`commandorcontrol`?`CommandOrControl`:n===`rightcmd`||n===`rightcommand`||n===`metaright`?`RightCommand`:n===`shift`?`Shift`:n===`rightshift`||n===`shiftright`?`RightShift`:n===`fn`||n===`globe`?`Fn`:n===`capslock`?`CapsLock`:n===`esc`||n===`escape`?`Escape`:n===`space`||t===` `?`Space`:t.length===1?t.toUpperCase():t}).join(`+`)}function w(e){let t=new Set;for(let n of e){let e=C(n);e&&t.add(e)}if(t.size===0)return``;if(t.size===1){let[e]=Array.from(t);return e===`RightAlt`?`RightAlt`:e===`RightControl`?`RightControl`:e===`RightCommand`?`RightCommand`:e===`RightShift`?`RightShift`:e===`Fn`?`Fn`:e===`Control`?`Control`:e}let n=new Set;for(let e of t)e===`RightControl`?n.add(`Control`):e===`RightAlt`?n.add(`Alt`):e===`RightShift`?n.add(`Shift`):e===`RightCommand`?n.add(`CommandOrControl`):n.add(e);let r=[];for(let e of h)n.has(e)&&(r.push(e),n.delete(e));for(let e of n)r.push(e);return C(r.join(`+`))}function re(e){return C(e).startsWith(`Mouse`)}function ie(e){let{code:t,key:n}=e;return g[t]?g[t]:t.startsWith(`Key`)&&t.length===4?t.slice(3):t.startsWith(`Digit`)&&t.length===6?t.slice(5):/^F([1-9]|1[0-9]|2[0-4])$/.test(t)?t:t.startsWith(`Arrow`)?t.slice(5):n===`+`?`Plus`:n===`-`?`Minus`:n===` `?`Space`:n.length===1?n.toUpperCase():n}function T(e){let t=e.trim();return t?t===`Control+Space`?`Ctrl + Space`:t===`Control+Alt`?`Ctrl + Option`:t===`Alt+Space`?`Option + Space`:t===`RightAlt`||t===`RightOption`?`Right Option`:t===`LeftAlt`||t===`LeftOption`?`Left Option`:t===`Control`||t===`LeftControl`?`Control`:t===`RightControl`?`Right Control`:t===`RightCommand`?`Right Command`:t===`LeftCommand`?`Left Command`:t===`CapsLock`?`Caps Lock`:t===`Fn`?`Fn`:t===`Mouse4`?`Mouse 4 (Back)`:t===`Mouse5`?`Mouse 5 (Forward)`:t===`MouseMiddle`?`Middle Click`:t===`Mouse6`?`Mouse 6 (Thumb)`:t.replace(/\bCommandOrControl\b/g,`⌘/Ctrl`).replace(/\bRightOption\b/g,`Right Option`).replace(/\bLeftOption\b/g,`Left Option`).replace(/\bRightCommand\b/g,`Right Command`).replace(/\bLeftCommand\b/g,`Left Command`).replace(/\bRightControl\b/g,`Right Control`).replace(/\bLeftControl\b/g,`Left Control`).replace(/\bRightShift\b/g,`Right Shift`).replace(/\bLeftShift\b/g,`Left Shift`).replace(/\bAlt\b/g,`Option`).replace(/\bControl\b/g,`Ctrl`).replace(/\+/g,` + `):`Not set`}function E(e,t){if(!_(e))return{};let n=_(e.general)?e.general:void 0,r=_(e.audio)?e.audio:void 0,i=_(e.transcription)?e.transcription:void 0,a=_(e.formatting)?e.formatting:void 0,o=_(e.hotkeys)?e.hotkeys:void 0,s=_(e.apiKeys)?e.apiKeys:void 0,c=_(e.t3)?e.t3:void 0,l=_(e.t3NoteBot)?e.t3NoteBot:void 0,u=typeof e.inputDeviceId==`string`?e.inputDeviceId:typeof r?.inputDeviceId==`string`?r.inputDeviceId:typeof e.microphoneId==`string`?e.microphoneId:void 0,d=u===void 0?void 0:u==="default"?``:u,f=typeof e.inputDeviceLabel==`string`?e.inputDeviceLabel.trim():typeof r?.inputDeviceLabel==`string`?r.inputDeviceLabel.trim():void 0,p=typeof e.language==`string`&&e.language.trim()?e.language.trim():typeof i?.language==`string`&&i.language.trim()?i.language.trim():void 0,m=e.sttEngine??i?.sttProvider??e.transcriptionProvider??e.provider,ee=S(m),h=m===`openai`||m===`groq`?m:e.provider===`openai`||e.provider===`groq`?e.provider:void 0,g=typeof e.openaiApiKey==`string`?e.openaiApiKey:typeof i?.openaiApiKey==`string`?i.openaiApiKey:typeof s?.openai==`string`?s.openai:void 0,v=typeof e.groqApiKey==`string`?e.groqApiKey:typeof i?.groqApiKey==`string`?i.groqApiKey:typeof s?.groq==`string`?s.groq:void 0,y=typeof e.anthropicApiKey==`string`?e.anthropicApiKey:typeof a?.anthropicApiKey==`string`?a.anthropicApiKey:typeof s?.anthropic==`string`?s.anthropic:void 0,te=typeof e.deepgramApiKey==`string`?e.deepgramApiKey:typeof i?.deepgramApiKey==`string`?i.deepgramApiKey:typeof s?.deepgram==`string`?s.deepgram:void 0,ne=typeof e.customEndpointUrl==`string`?e.customEndpointUrl:typeof i?.customEndpointUrl==`string`?i.customEndpointUrl:typeof a?.customLlmEndpointUrl==`string`?a.customLlmEndpointUrl:void 0,C=typeof e.overlayAlwaysVisible==`boolean`?e.overlayAlwaysVisible:typeof n?.overlayAlwaysVisible==`boolean`?n.overlayAlwaysVisible:void 0,w=e.overlayPosition??n?.overlayPosition,re=w===`top`||w===`bottom`||w===`cursor`?w:void 0,ie=e.notchStyle??n?.notchStyle,T=ie===`notch`||ie===`pill`?ie:void 0,E=e.hotkeyMode??e.activationMode,D=E===`toggle`||E===`hands-free`?`toggle`:E===`hold`||E===`push-to-talk`?`hold`:void 0,ae=e.hotkey||t?.pushToTalk||o?.pushToTalk||e.pushToTalkHotkey||t?.toggleDictation||o?.toggleDictation,oe=typeof ae==`string`&&ae.trim()?ae.trim():void 0,O=typeof e.toggleHotkey==`string`?e.toggleHotkey:typeof t?.toggleDictation==`string`?t.toggleDictation:typeof o?.toggleDictation==`string`?o.toggleDictation:void 0,k=O===void 0?void 0:O.trim(),se=typeof e.cancelHotkey==`string`?e.cancelHotkey:typeof t?.cancelKey==`string`?t.cancelKey:typeof o?.cancelKey==`string`?o.cancelKey:void 0,ce=se!==void 0&&se.trim()?se.trim():void 0,le=typeof e.mouseButton==`string`?e.mouseButton.trim():typeof o?.mouseButton==`string`?o.mouseButton.trim():void 0,ue=typeof e.mouseSendButton==`string`?e.mouseSendButton.trim():typeof o?.mouseSendButton==`string`?o.mouseSendButton.trim():void 0,A=e.keyboardPreset??o?.keyboardPreset,de=A===`mx-keys`||A===`macbook`||A===`custom`?A:void 0,et=typeof e.autoPaste==`boolean`?e.autoPaste:void 0,j=typeof e.restoreClipboard==`boolean`?e.restoreClipboard:typeof e.restoreClipboardAfterPaste==`boolean`?e.restoreClipboardAfterPaste:void 0,M=typeof e.customTonePrompt==`string`?e.customTonePrompt:typeof a?.customPrompt==`string`?a.customPrompt:typeof e.customPrompt==`string`?e.customPrompt:void 0,tt=b(e.tone??a?.defaultStyle),N=e.tone===void 0&&tt===`natural`&&typeof M==`string`&&M.trim().length>0?`custom`:tt,nt=typeof e.t3NoteBotEnabled==`boolean`?e.t3NoteBotEnabled:typeof c?.enabled==`boolean`?c.enabled:typeof l?.enabled==`boolean`?l.enabled:void 0,rt=typeof e.t3NoteBotWebhookUrl==`string`?e.t3NoteBotWebhookUrl:typeof c?.endpointUrl==`string`?c.endpointUrl:typeof l?.webhookUrl==`string`?l.webhookUrl:void 0,it=typeof e.t3NoteBotToken==`string`?e.t3NoteBotToken:typeof c?.apiKey==`string`?c.apiKey:typeof l?.token==`string`?l.token:void 0,P=typeof e.t3NoteBotProject==`string`?e.t3NoteBotProject:typeof c?.defaultProject==`string`?c.defaultProject:void 0,F=x(e.t3NoteBotKind??c?.defaultKind),I=e.t3NoteBotTags??c?.defaultTags,L=typeof I==`string`?I:Array.isArray(I)?I.filter(e=>typeof e==`string`).join(`, `):void 0;return{...d===void 0?{}:{inputDeviceId:d},...f===void 0?{}:{inputDeviceLabel:f},...p===void 0?{}:{language:p},...ee===void 0?{}:{sttEngine:ee},...C===void 0?{}:{overlayAlwaysVisible:C},...h===void 0?{}:{provider:h},...g===void 0?{}:{openaiApiKey:g},...v===void 0?{}:{groqApiKey:v},...y===void 0?{}:{anthropicApiKey:y},...te===void 0?{}:{deepgramApiKey:te},...ne===void 0?{}:{customEndpointUrl:ne},...nt===void 0?{}:{t3NoteBotEnabled:nt},...rt===void 0?{}:{t3NoteBotWebhookUrl:rt},...it===void 0?{}:{t3NoteBotToken:it},...P===void 0?{}:{t3NoteBotProject:P},...F===void 0?{}:{t3NoteBotKind:F},...L===void 0?{}:{t3NoteBotTags:L},...oe===void 0?{}:{hotkey:oe},...k===void 0?{}:{toggleHotkey:k},...ce===void 0?{}:{cancelHotkey:ce},...le===void 0?{}:{mouseButton:le},...ue===void 0?{}:{mouseSendButton:ue},...de===void 0?{}:{keyboardPreset:de},...re===void 0?{}:{overlayPosition:re},...T===void 0?{}:{notchStyle:T},...D===void 0?{}:{hotkeyMode:D},...et===void 0?{}:{autoPaste:et},...j===void 0?{}:{restoreClipboard:j},...N===void 0?{}:{tone:N},...M===void 0?{}:{customTonePrompt:M}}}function D(e,t){if(!t)return e;let n=t.provider===`openai`||t.provider===`groq`?t.provider:e.provider,r=S(t.sttEngine)??(t.provider===`openai`||t.provider===`groq`?t.provider:e.sttEngine);return{inputDeviceId:typeof t.inputDeviceId==`string`?t.inputDeviceId:e.inputDeviceId,inputDeviceLabel:typeof t.inputDeviceLabel==`string`?t.inputDeviceLabel:e.inputDeviceLabel??``,language:typeof t.language==`string`&&t.language.trim()?t.language.trim():e.language,sttEngine:r,overlayAlwaysVisible:typeof t.overlayAlwaysVisible==`boolean`?t.overlayAlwaysVisible:e.overlayAlwaysVisible,provider:n,openaiApiKey:typeof t.openaiApiKey==`string`?t.openaiApiKey:e.openaiApiKey,groqApiKey:typeof t.groqApiKey==`string`?t.groqApiKey:e.groqApiKey,anthropicApiKey:typeof t.anthropicApiKey==`string`?t.anthropicApiKey:e.anthropicApiKey,deepgramApiKey:typeof t.deepgramApiKey==`string`?t.deepgramApiKey:e.deepgramApiKey,customEndpointUrl:typeof t.customEndpointUrl==`string`?t.customEndpointUrl:e.customEndpointUrl,t3NoteBotEnabled:typeof t.t3NoteBotEnabled==`boolean`?t.t3NoteBotEnabled:e.t3NoteBotEnabled,t3NoteBotWebhookUrl:typeof t.t3NoteBotWebhookUrl==`string`?t.t3NoteBotWebhookUrl:e.t3NoteBotWebhookUrl,t3NoteBotToken:typeof t.t3NoteBotToken==`string`?t.t3NoteBotToken:e.t3NoteBotToken,t3NoteBotProject:typeof t.t3NoteBotProject==`string`?t.t3NoteBotProject:e.t3NoteBotProject,t3NoteBotKind:x(t.t3NoteBotKind)??e.t3NoteBotKind,t3NoteBotTags:typeof t.t3NoteBotTags==`string`?t.t3NoteBotTags:e.t3NoteBotTags,t3NoteBotSendMode:t.t3NoteBotSendMode===`always`||t.t3NoteBotSendMode===`trigger`?t.t3NoteBotSendMode:e.t3NoteBotSendMode,t3NoteBotTriggerPrefix:typeof t.t3NoteBotTriggerPrefix==`string`?t.t3NoteBotTriggerPrefix:e.t3NoteBotTriggerPrefix,t3NoteBotIncludeMetadata:typeof t.t3NoteBotIncludeMetadata==`boolean`?t.t3NoteBotIncludeMetadata:e.t3NoteBotIncludeMetadata,hotkey:typeof t.hotkey==`string`&&t.hotkey.trim()?t.hotkey:e.hotkey,toggleHotkey:typeof t.toggleHotkey==`string`?t.toggleHotkey:e.toggleHotkey,cancelHotkey:typeof t.cancelHotkey==`string`&&t.cancelHotkey.trim()?t.cancelHotkey:e.cancelHotkey,mouseButton:typeof t.mouseButton==`string`?t.mouseButton:e.mouseButton,mouseSendButton:typeof t.mouseSendButton==`string`?t.mouseSendButton:e.mouseSendButton,keyboardPreset:t.keyboardPreset===`mx-keys`||t.keyboardPreset===`macbook`||t.keyboardPreset===`custom`?t.keyboardPreset:e.keyboardPreset,overlayPosition:t.overlayPosition===`top`||t.overlayPosition===`bottom`||t.overlayPosition===`cursor`?t.overlayPosition:e.overlayPosition,notchStyle:t.notchStyle===`notch`||t.notchStyle===`pill`?t.notchStyle:e.notchStyle,quickT3NoteHotkey:typeof t.quickT3NoteHotkey==`string`?t.quickT3NoteHotkey:e.quickT3NoteHotkey,callRecordingHotkey:typeof t.callRecordingHotkey==`string`?t.callRecordingHotkey:e.callRecordingHotkey,transformSelectionHotkey:typeof t.transformSelectionHotkey==`string`?t.transformSelectionHotkey:e.transformSelectionHotkey,commandModeHotkey:typeof t.commandModeHotkey==`string`?t.commandModeHotkey:e.commandModeHotkey,hotkeyMode:t.hotkeyMode===`toggle`||t.hotkeyMode===`hold`?t.hotkeyMode:e.hotkeyMode,autoPaste:typeof t.autoPaste==`boolean`?t.autoPaste:e.autoPaste,restoreClipboard:typeof t.restoreClipboard==`boolean`?t.restoreClipboard:e.restoreClipboard,tone:b(t.tone)??e.tone,customTonePrompt:typeof t.customTonePrompt==`string`?t.customTonePrompt:e.customTonePrompt}}function ae(e){let t=e.tone===`custom`?`natural`:e.tone,n=e.hotkeyMode===`hold`?e.hotkey:void 0,r=e.hotkeyMode===`toggle`?e.hotkey:e.toggleHotkey,i=te(e.t3NoteBotTags);return{...e,microphoneId:e.inputDeviceId||null,autoPaste:e.autoPaste,restoreClipboardAfterPaste:e.restoreClipboard,transcriptionProvider:e.sttEngine,...n===void 0?{}:{pushToTalkHotkey:n},handsFreeHotkey:r,activationMode:e.hotkeyMode===`toggle`?`hands-free`:`push-to-talk`,customPrompt:e.customTonePrompt,apiKeys:{openai:e.openaiApiKey,groq:e.groqApiKey,anthropic:e.anthropicApiKey,deepgram:e.deepgramApiKey},audio:{inputDeviceId:e.inputDeviceId,inputDeviceLabel:e.inputDeviceLabel??``},general:{overlayPosition:e.overlayPosition,notchStyle:e.notchStyle,overlayAlwaysVisible:e.overlayAlwaysVisible},hotkeys:{...n===void 0?{}:{pushToTalk:n},toggleDictation:r,cancelKey:e.cancelHotkey,mouseButton:e.mouseButton,mouseSendButton:e.mouseSendButton,keyboardPreset:e.keyboardPreset,commandMode:e.commandModeHotkey,callRecording:e.callRecordingHotkey,transformSelection:e.transformSelectionHotkey,quickT3Note:e.quickT3NoteHotkey},transcription:{sttProvider:e.sttEngine,language:e.language,openaiApiKey:e.openaiApiKey,groqApiKey:e.groqApiKey,deepgramApiKey:e.deepgramApiKey,customEndpointUrl:e.customEndpointUrl},formatting:{llmProvider:e.sttEngine===`whisper-local`?`none`:e.sttEngine,anthropicApiKey:e.anthropicApiKey,customLlmEndpointUrl:e.customEndpointUrl,defaultStyle:t,customPrompt:e.tone===`custom`?e.customTonePrompt:``},t3:{enabled:e.t3NoteBotEnabled,endpointUrl:e.t3NoteBotWebhookUrl,apiKey:e.t3NoteBotToken||void 0,defaultProject:e.t3NoteBotProject||void 0,defaultKind:e.t3NoteBotKind,defaultTags:i,autoAttachContext:e.t3NoteBotIncludeMetadata}}}function oe(){try{if(typeof window>`u`||!window.localStorage)return null;let e=window.localStorage.getItem(a);return e?JSON.parse(e):null}catch{return null}}function O(e){try{if(typeof window>`u`||!window.localStorage)return;window.localStorage.setItem(a,JSON.stringify(e))}catch{}}function k(e,t){return e.inputDeviceId===t.inputDeviceId&&(e.inputDeviceLabel??``)===(t.inputDeviceLabel??``)&&e.language===t.language&&e.sttEngine===t.sttEngine&&e.overlayAlwaysVisible===t.overlayAlwaysVisible&&e.provider===t.provider&&e.openaiApiKey===t.openaiApiKey&&e.groqApiKey===t.groqApiKey&&e.anthropicApiKey===t.anthropicApiKey&&e.deepgramApiKey===t.deepgramApiKey&&e.customEndpointUrl===t.customEndpointUrl&&e.t3NoteBotEnabled===t.t3NoteBotEnabled&&e.t3NoteBotWebhookUrl===t.t3NoteBotWebhookUrl&&e.t3NoteBotToken===t.t3NoteBotToken&&e.t3NoteBotProject===t.t3NoteBotProject&&e.t3NoteBotKind===t.t3NoteBotKind&&e.t3NoteBotTags===t.t3NoteBotTags&&e.t3NoteBotSendMode===t.t3NoteBotSendMode&&e.t3NoteBotTriggerPrefix===t.t3NoteBotTriggerPrefix&&e.t3NoteBotIncludeMetadata===t.t3NoteBotIncludeMetadata&&e.hotkey===t.hotkey&&e.toggleHotkey===t.toggleHotkey&&e.cancelHotkey===t.cancelHotkey&&e.mouseButton===t.mouseButton&&e.mouseSendButton===t.mouseSendButton&&e.keyboardPreset===t.keyboardPreset&&e.overlayPosition===t.overlayPosition&&e.notchStyle===t.notchStyle&&e.quickT3NoteHotkey===t.quickT3NoteHotkey&&e.callRecordingHotkey===t.callRecordingHotkey&&e.transformSelectionHotkey===t.transformSelectionHotkey&&e.commandModeHotkey===t.commandModeHotkey&&e.hotkeyMode===t.hotkeyMode&&e.autoPaste===t.autoPaste&&e.restoreClipboard===t.restoreClipboard&&e.tone===t.tone&&e.customTonePrompt===t.customTonePrompt}async function se(){let e=[],t=new Set,n=`Mac Default Microphone`,r=(r,i)=>{let a=r.trim();if(!a)return;if(a==="default"){let e=y(i);e&&(n=`Mac Default (${e})`);return}if(a===`communications`||t.has(a))return;t.add(a);let o=y(i);e.push({deviceId:a,label:o||`Microphone ${e.length+1}`})};if(typeof navigator<`u`&&navigator.mediaDevices?.enumerateDevices)try{let e=await navigator.mediaDevices.enumerateDevices();for(let t of e)t.kind===`audioinput`&&r(t.deviceId,t.label)}catch{}let i=v();if(e.length===0&&i?.audio?.listDevices)try{let e=await i.audio.listDevices();if(Array.isArray(e))for(let t of e)r(t.deviceId,t.label)}catch{}return{defaultLabel:n,devices:e}}var ce=()=>i.jsxs(`svg`,{width:`16`,height:`16`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[i.jsx(`rect`,{x:`9`,y:`2`,width:`6`,height:`12`,rx:`3`}),i.jsx(`path`,{d:`M5 10a7 7 0 0 0 14 0`}),i.jsx(`line`,{x1:`12`,y1:`17`,x2:`12`,y2:`22`}),i.jsx(`line`,{x1:`8`,y1:`22`,x2:`16`,y2:`22`})]}),le=()=>i.jsxs(`svg`,{width:`14`,height:`14`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[i.jsx(`polyline`,{points:`23 4 23 10 17 10`}),i.jsx(`path`,{d:`M20.49 15a9 9 0 1 1-2.12-9.36L23 10`})]}),ue=()=>i.jsxs(`svg`,{width:`16`,height:`16`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[i.jsx(`rect`,{x:`2`,y:`4`,width:`20`,height:`16`,rx:`2`}),i.jsx(`path`,{d:`M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10`})]}),A=()=>i.jsxs(`svg`,{width:`16`,height:`16`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[i.jsx(`rect`,{x:`3`,y:`8`,width:`18`,height:`8`,rx:`4`}),i.jsx(`line`,{x1:`8`,y1:`12`,x2:`16`,y2:`12`})]}),de=()=>i.jsxs(`svg`,{width:`16`,height:`16`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[i.jsx(`circle`,{cx:`12`,cy:`12`,r:`9`}),i.jsx(`line`,{x1:`3`,y1:`12`,x2:`21`,y2:`12`}),i.jsx(`path`,{d:`M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18`})]}),et=({open:e})=>e?i.jsxs(`svg`,{width:`15`,height:`15`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[i.jsx(`path`,{d:`M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z`}),i.jsx(`circle`,{cx:`12`,cy:`12`,r:`3`})]}):i.jsxs(`svg`,{width:`15`,height:`15`,viewBox:`0 0 24 24`,fill:`none`,stroke:`currentColor`,strokeWidth:`2`,strokeLinecap:`round`,strokeLinejoin:`round`,"aria-hidden":`true`,children:[i.jsx(`path`,{d:`M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24`}),i.jsx(`line`,{x1:`1`,y1:`1`,x2:`23`,y2:`23`})]});function j({id:e,checked:t,disabled:n,label:r,description:a,onChange:o}){return i.jsxs(`div`,{className:`of-toggle-row ${n?`is-disabled`:``}`,children:[i.jsxs(`div`,{className:`of-toggle-copy`,children:[i.jsx(`label`,{htmlFor:e,className:`of-toggle-label`,children:r}),a?i.jsx(`p`,{className:`of-toggle-desc`,children:a}):null]}),i.jsx(`button`,{id:e,type:`button`,role:`switch`,"aria-checked":t,disabled:n,className:`of-switch ${t?`is-checked`:``}`,onClick:()=>o(!t),children:i.jsx(`span`,{className:`of-switch-thumb`})})]})}var M={openai:{status:`idle`},groq:{status:`idle`},anthropic:{status:`idle`},deepgram:{status:`idle`}},tt=24;function N({settings:e,onSave:t,onChange:n,onTestConnection:a,onTestWebhook:p,className:m=``}){let h=r.useId(),g=r.useMemo(()=>D(o,e??oe()),[]),[y,b]=r.useState(g),[x,S]=r.useState(g),[N,rt]=r.useState({openai:!1,groq:!1,t3NoteBotToken:!1}),[it,P]=r.useState(M),[F,I]=r.useState({status:`idle`}),[L,R]=r.useState(null),[at,z]=r.useState(``),[B,ot]=r.useState(!1),[st,V]=r.useState(null),[ct,lt]=r.useState([]),[ut,dt]=r.useState(`Mac Default Microphone`),[en,H]=r.useState(0),[U,W]=r.useState(`idle`),[tn,G]=r.useState(!1),[nn,rn]=r.useState(!1),K=r.useRef(y);K.current=y;let q=r.useRef(!0),J=r.useRef(new Set),Y=r.useRef(new Set),X=r.useRef(null),an=r.useRef({openai:0,groq:0,anthropic:0,deepgram:0}),on=r.useRef(0),sn=r.useRef(e?JSON.stringify(e):null);r.useEffect(()=>(q.current=!0,()=>{q.current=!1,X.current!==null&&window.clearTimeout(X.current)}),[]),r.useEffect(()=>{if(!e)return;let t=JSON.stringify(e);if(t===sn.current)return;sn.current=t;let n=D(o,e);b(n),S(n)},[e]),r.useEffect(()=>{if(e)return;let t=!1,n=v();return n?((async()=>{try{let[e,r]=await Promise.all([n.settings?.getAll?n.settings.getAll():n.settings?.get?n.settings.get():n.getSettings?n.getSettings():n.invoke?n.invoke(`settings:get`):Promise.resolve(null),n.shortcuts?.getAll?n.shortcuts.getAll():Promise.resolve(null)]);if(t||!e&&!r)return;let i=D(D(o,oe()),E(e,r));S(i),b(e=>{if(J.current.size===0)return i;let t={...i};for(let n of J.current)t[n]=e[n];return t})}catch{}})(),()=>{t=!0}):void 0},[e]);let Z=r.useCallback(async()=>{let{defaultLabel:e,devices:t}=await se();q.current&&(dt(e),lt(t))},[]);r.useEffect(()=>{Z();let e=typeof navigator<`u`?navigator.mediaDevices:void 0;if(!e?.addEventListener)return;let t=()=>{Z()};return e.addEventListener(`devicechange`,t),()=>{e.removeEventListener(`devicechange`,t)}},[Z]),r.useEffect(()=>{if(!tn){H(0),W(e=>e===`active`?`idle`:e);return}if(typeof document<`u`&&document.hidden){H(0),W(`idle`),G(!1);return}let e=typeof window<`u`?window:void 0,t=typeof AudioContext<`u`?AudioContext:e?.webkitAudioContext,n=typeof navigator<`u`?navigator.mediaDevices:void 0;if(typeof n?.getUserMedia!=`function`||!t){W(`unsupported`),H(0),G(!1);return}let r=!1,i=null,a=null,o=null,s=()=>{if(o!==null&&(window.cancelAnimationFrame(o),o=null),i){for(let e of i.getTracks())try{e.stop()}catch{}i=null}a&&=(a.close().catch(()=>void 0),null)},c=()=>{r||(r=!0,s(),q.current&&(H(0),W(`idle`),G(!1)))},l=()=>{typeof document<`u`&&document.hidden&&c()},u=()=>{c()};typeof document<`u`&&document.addEventListener(`visibilitychange`,l),typeof window<`u`&&window.addEventListener(`blur`,u);let d=v(),f=[],p=e=>{typeof e==`function`&&f.push(e)};return d?.events?.onRecordingStart?p(d.events.onRecordingStart(()=>c())):d?.on&&p(d.on(`event:recording-start`,()=>c())),d?.events?.onStateChanged&&p(d.events.onStateChanged(e=>{_(e)&&(e.isRecording===!0||e.status===`listening`)&&c()})),(async()=>{try{let e=y.inputDeviceId.trim();try{i=await n.getUserMedia({audio:e?{deviceId:{exact:e},echoCancellation:!1,noiseSuppression:!1}:{echoCancellation:!1,noiseSuppression:!1}})}catch{if(r)return;i=await n.getUserMedia({audio:!e||{deviceId:{ideal:e}}})}if(r){s();return}Z(),a=new t;let c=a.createMediaStreamSource(i),l=a.createAnalyser();l.fftSize=256,l.smoothingTimeConstant=.72,c.connect(l);let u=new Float32Array(l.fftSize);W(`active`);let d=()=>{if(r)return;l.getFloatTimeDomainData(u);let e=0;for(let t=0;t<u.length;t+=1){let n=u[t]??0;Number.isFinite(n)&&(e+=n*n)}let t=Math.sqrt(e/u.length),n=Math.min(1,Math.max(0,t*5.2));H(n),o=window.requestAnimationFrame(d)};o=window.requestAnimationFrame(d)}catch{s(),!r&&q.current&&(W(`denied`),H(0),G(!1))}})(),()=>{r=!0,typeof document<`u`&&document.removeEventListener(`visibilitychange`,l),typeof window<`u`&&window.removeEventListener(`blur`,u);for(let e of f)try{e()}catch{}s()}},[y.inputDeviceId,tn,Z]);let cn=r.useMemo(()=>!k(y,x),[y,x]),ln=r.useCallback(async(e,n)=>{if(O(n),t)return;let r=v();try{r?.settings?.update?await r.settings.update(e):r?.updateSettings?await r.updateSettings(e):r?.invoke&&await r.invoke(`settings:update`,e),q.current&&(S(n),V({kind:`success`,text:`Saved ✓`}))}catch{}},[t]),Q=r.useCallback((e,t)=>{V(null);for(let t of Object.keys(e))J.current.add(t);b(r=>{let i={...r,...e};return n?.(i),t&&ln(t,i),i})},[n,ln]),$=r.useCallback((e,t)=>{let n=e.trim(),r=!!(n&&K.current.mouseSendButton===n),i={mouseButton:n,...r?{mouseSendButton:``}:{}};Q(i,t?{hotkeys:{mouseButton:n,...r?{mouseSendButton:``}:{}}}:void 0)},[Q]),un=r.useCallback((e,t)=>{let n=e.trim(),r=!!(n&&K.current.mouseButton===n),i={mouseSendButton:n,...r?{mouseButton:``}:{}};Q(i,t?{hotkeys:{mouseSendButton:n,...r?{mouseButton:``}:{}}}:void 0)},[Q]);r.useEffect(()=>{if(!L){Y.current.clear(),z(``);return}let e=v();Y.current.clear(),z(``);let t=t=>{e?.input?.setTestMode?e.input.setTestMode(t).catch(()=>void 0):e?.invoke&&e.invoke(`input:set-test-mode`,t).catch(()=>void 0)};t(!0);let n=()=>{Y.current.clear(),z(``),R(null)},r=e=>{let t=C(e);if(!t||t===`Escape`)n();else if(re(t))$(t,!0),n();else if(L!==`mouse`){switch(L){case`primary`:Q({hotkey:t,keyboardPreset:`custom`},{hotkeys:{pushToTalk:t,keyboardPreset:`custom`}});break;case`toggle`:Q({toggleHotkey:t},{hotkeys:{toggleDictation:t}});break;case`cancel`:Q({cancelHotkey:t},{hotkeys:{cancelKey:t}});break;case`quickT3Note`:Q({quickT3NoteHotkey:t},{hotkeys:{quickT3Note:t}});break;case`callRecording`:Q({callRecordingHotkey:t},{hotkeys:{callRecording:t}});break;case`transformSelection`:Q({transformSelectionHotkey:t},{hotkeys:{transformSelection:t}});break;case`commandMode`:Q({commandModeHotkey:t},{hotkeys:{commandMode:t}})}n()}},i=e=>{let t=C(e.trigger||``),i=Array.isArray(e.held)?e.held.map(C).filter(Boolean):[];if(t===`Escape`||i.includes(`Escape`)||e.keyCode===53)n();else if(e.kind===`mouse`||re(t))e.action===`down`&&t&&($(t,!0),n());else if(L!==`mouse`){if(e.action===`down`){let e=i.length>0?i:t?t.split(`+`).map(C).filter(Boolean):[],n=[];for(let t of e)ee.has(t)?Y.current.add(t):t&&n.push(t);if(n.length>0){let e=Y.current.size>0?w(Y.current):``;r(e?`${e}+${n[0]}`:n[0])}else z(T(w(Y.current)))}else Y.current.size>0&&r(w(Y.current))}},a=e=>{if(e.preventDefault(),e.stopPropagation(),e.key===`Escape`||e.code===`Escape`){n();return}if(L===`mouse`)return;if((e.metaKey||e.key===`Meta`)&&Y.current.add(e.code===`MetaRight`?`RightCommand`:`CommandOrControl`),(e.ctrlKey||e.key===`Control`)&&Y.current.add(e.code===`ControlRight`?`RightControl`:`Control`),(e.altKey||e.key===`Alt`)&&Y.current.add(e.code===`AltRight`?`RightAlt`:`Alt`),(e.shiftKey||e.key===`Shift`)&&Y.current.add(e.code===`ShiftRight`?`RightShift`:`Shift`),(e.key===`Fn`||e.code===`Fn`)&&Y.current.add(`Fn`),e.key===`Meta`||e.key===`Control`||e.key===`Alt`||e.key===`Shift`||e.key===`Fn`||e.code===`Fn`){z(T(w(Y.current)));return}let t=ie(e),i=[];if(e.metaKey&&i.push(`CommandOrControl`),e.ctrlKey&&i.push(`Control`),e.altKey&&i.push(`Alt`),e.shiftKey&&i.push(`Shift`),i.length>0)r(`${i.join(`+`)}+${t}`);else if(Y.current.size>0){let e=w(Y.current);r(e?`${e}+${t}`:t)}else(t===`CapsLock`||t==="`"||t===`Tab`||t===`Insert`||t===`Home`||t===`End`||t===`PageUp`||t===`PageDown`||/^F([1-9]|1[0-9]|2[0-4])$/.test(t))&&r(t)},o=e=>{L!==`mouse`&&(e.preventDefault(),e.stopPropagation(),e.key===`Escape`||e.code===`Escape`?n():Y.current.size>0&&r(w(Y.current)))},s=e=>{var t=e.button;let r=t===3?`Mouse4`:t===4?`Mouse5`:t===1?`MouseMiddle`:null;r&&(e.preventDefault(),e.stopPropagation(),$(r,!0),n())},c=e=>{(e.button===1||e.button===3||e.button===4)&&(e.preventDefault(),e.stopPropagation())},l;return e?.events?.onNativeInput?l=e.events.onNativeInput(i):e?.on&&(l=e.on(`event:native-input`,e=>{_(e)&&i(e)})),window.addEventListener(`keydown`,a,!0),window.addEventListener(`keyup`,o,!0),window.addEventListener(`mousedown`,s,!0),window.addEventListener(`auxclick`,c,!0),()=>{window.removeEventListener(`keydown`,a,!0),window.removeEventListener(`keyup`,o,!0),window.removeEventListener(`mousedown`,s,!0),window.removeEventListener(`auxclick`,c,!0),typeof l==`function`&&l(),t(!1)}},[$,L,Q]);let dn=r.useCallback(async()=>{let e=K.current,r={...e,openaiApiKey:e.openaiApiKey.trim(),groqApiKey:e.groqApiKey.trim(),anthropicApiKey:e.anthropicApiKey.trim(),deepgramApiKey:e.deepgramApiKey.trim(),customEndpointUrl:e.customEndpointUrl.trim(),t3NoteBotWebhookUrl:e.t3NoteBotWebhookUrl.trim(),t3NoteBotToken:e.t3NoteBotToken.trim(),t3NoteBotProject:e.t3NoteBotProject.trim(),t3NoteBotTags:te(e.t3NoteBotTags).join(`, `),t3NoteBotTriggerPrefix:e.t3NoteBotTriggerPrefix.trim()||`note:`,hotkey:e.hotkey.trim()||o.hotkey,toggleHotkey:e.toggleHotkey.trim(),cancelHotkey:e.cancelHotkey.trim()||o.cancelHotkey,mouseButton:e.mouseButton.trim(),mouseSendButton:e.mouseSendButton.trim(),customTonePrompt:e.customTonePrompt.trim()},i=ne(r.customEndpointUrl);if(!i.valid){V({kind:`error`,text:i.error??`Invalid endpoint URL`});return}let a=ne(r.t3NoteBotWebhookUrl);if(!a.valid)V({kind:`error`,text:a.error??`Invalid webhook URL`});else{ot(!0),V(null);try{let i=v(),a=ae(r);if(t)await t(r);else if(i?.settings?.update){if(await i.settings.update(a),i.shortcuts?.set){let e=r.hotkeyMode===`toggle`?`toggleDictation`:`pushToTalk`;await i.shortcuts.set(e,r.hotkey)}}else i?.saveSettings?await i.saveSettings(r):i?.updateSettings?await i.updateSettings(a):i?.invoke&&await i.invoke(`settings:update`,a);if(O(r),!q.current)return;J.current.clear(),k(r,e)||n?.(r),b(r),S(r),V({kind:`success`,text:`Settings saved`})}catch(e){if(!q.current)return;let t=e instanceof Error?e.message:`Unable to save settings`;V({kind:`error`,text:t})}finally{q.current&&ot(!1)}}},[n,t]);r.useEffect(()=>{let e=e=>{(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()===`s`&&(e.preventDefault(),!B&&cn&&dn())};return window.addEventListener(`keydown`,e),()=>window.removeEventListener(`keydown`,e)},[dn,cn,B]);let er=r.useCallback(async(e,n)=>{let r=K.current,i=(n===void 0?e===`openai`?r.openaiApiKey:r.groqApiKey:n).trim(),a=r.sttEngine===`openai`||r.sttEngine===`groq`?r.sttEngine:e,o=e===`openai`?`openaiApiKey`:`groqApiKey`,s={sttProvider:a,[o]:i};if(O({...r,sttEngine:a,provider:e,[o]:i}),t)return;let c=v();try{c?.settings?.update?await c.settings.update({transcription:s}):c?.updateSettings?await c.updateSettings({transcription:s}):c?.invoke&&await c.invoke(`settings:update`,{transcription:s}),q.current&&(J.current.delete(o),S(t=>({...t,sttEngine:a,provider:e,[o]:i})),V({kind:`success`,text:`Saved ✓`}))}catch{}},[t]),tr=r.useCallback(async e=>{let t=K.current,n=(e.id===`openai`?t.openaiApiKey:t.groqApiKey).trim(),r=an.current[e.id]+=1;if(!n){P(t=>({...t,[e.id]:{status:`error`,message:`Enter an API key first.`}}));return}er(e.id,n),P(t=>({...t,[e.id]:{status:`testing`,message:`Verifying…`}}));let i=()=>!q.current||an.current[e.id]!==r;try{let t=v();if(a){let t=await a(e.id,n);if(i())return;P(n=>({...n,[e.id]:{status:t.ok?`ok`:`error`,message:t.message}}));return}if(t?.testApiKey){let r=await t.testApiKey(e.id,n);if(i())return;P(t=>({...t,[e.id]:{status:r.ok?`ok`:`error`,message:r.message}}));return}if(t?.invoke){let r=await t.invoke(`provider:test`,{kind:`stt`,provider:e.id,apiKey:n});if(i())return;if(r&&typeof r.ok==`boolean`){P(t=>({...t,[e.id]:{status:r.ok?`ok`:`error`,message:r.ok?`${e.name} key verified${r.latencyMs?` (${r.latencyMs}ms)`:``}.`:r.error??`Key verification failed.`}}));return}}let r=await fetch(e.modelsEndpoint,{method:`GET`,headers:{Authorization:`Bearer ${n}`}});if(i())return;r.ok?P(t=>({...t,[e.id]:{status:`ok`,message:`${e.name} key verified.`}})):r.status===401||r.status===403?P(t=>({...t,[e.id]:{status:`error`,message:`Invalid API key.`}})):P(t=>({...t,[e.id]:{status:`error`,message:`HTTP ${r.status}`}}))}catch{if(i())return;P(t=>({...t,[e.id]:{status:`error`,message:`Network check failed.`}}))}},[a,er]),nr=r.useCallback(async()=>{let e=y.t3NoteBotWebhookUrl.trim(),t=y.t3NoteBotToken.trim(),n=on.current+=1,r=()=>!q.current||on.current!==n;if(!e)I({status:`error`,message:`Enter a webhook URL first.`});else{I({status:`testing`,message:`Testing…`});try{if(p){let n=await p(e,t||void 0);if(r())return;I({status:n.ok?`ok`:`error`,message:n.message});return}let n=await fetch(e,{method:`POST`,headers:{"Content-Type":`application/json`,...t?{Authorization:`Bearer ${t}`}:{}},body:JSON.stringify({event:`openflow.t3-note.test`,createdAt:Date.now()})});if(r())return;I(n.ok?{status:`ok`,message:`Connected (HTTP ${n.status}).`}:{status:`error`,message:`HTTP ${n.status}`})}catch{if(r())return;I({status:`error`,message:`Could not reach webhook URL.`})}}},[y.t3NoteBotToken,y.t3NoteBotWebhookUrl,p]),rr=r.useCallback(e=>{let t=ct.find(t=>t.deviceId===e),n=e?t?.label??``:``;Q({inputDeviceId:e,inputDeviceLabel:n},{audio:{inputDeviceId:e,inputDeviceLabel:n}}),W(`idle`),G(!0),rn(!0),X.current!==null&&window.clearTimeout(X.current),X.current=window.setTimeout(()=>{q.current&&rn(!1)},1500)},[ct,Q]),ir=y.inputDeviceId===``||ct.some(e=>e.deviceId===y.inputDeviceId),ar=Math.round(en*tt),or=U===`active`&&en>.06;return i.jsxs(`div`,{className:`of-settings-root ${m}`,children:[i.jsx(`style`,{children:nt}),i.jsxs(`div`,{className:`of-settings-stack`,children:[i.jsxs(`section`,{className:`of-card`,"aria-labelledby":`${h}-mic-heading`,children:[i.jsxs(`div`,{className:`of-card-head`,children:[i.jsx(`div`,{className:`of-card-icon`,children:i.jsx(ce,{})}),i.jsxs(`div`,{className:`of-card-head-copy`,children:[i.jsx(`h2`,{id:`${h}-mic-heading`,className:`of-card-title`,children:`Microphone`}),i.jsx(`p`,{className:`of-card-subtitle`,children:`Pick which microphone listens to you.`})]}),nn?i.jsx(`span`,{className:`of-pill-ok`,children:`Saved ✓`}):null]}),i.jsxs(`div`,{className:`of-mic-select-row`,children:[i.jsxs(`select`,{id:`${h}-mic-select`,"aria-label":`Microphone`,className:`of-select`,value:y.inputDeviceId,onChange:e=>rr(e.target.value),children:[i.jsx(`option`,{value:``,children:ut}),ir?null:i.jsx(`option`,{value:y.inputDeviceId,children:y.inputDeviceLabel||`Saved Microphone`}),ct.map(e=>i.jsx(`option`,{value:e.deviceId,children:e.label},e.deviceId))]}),i.jsx(`button`,{type:`button`,className:`of-icon-btn`,"aria-label":`Refresh microphones`,title:`Refresh microphones`,onClick:()=>void Z(),children:i.jsx(le,{})})]}),i.jsxs(`div`,{className:`of-meter-box`,"aria-label":`Live microphone level`,children:[i.jsxs(`div`,{className:`of-meter-top`,children:[i.jsxs(`span`,{className:`of-meter-label`,children:[i.jsx(`span`,{className:`of-meter-dot${U===`active`?` is-live`:``}`,"aria-hidden":`true`}),U===`active`?or?`Hearing you clearly ✓`:`Talk now — the green bar jumps when your mic hears you`:U===`denied`?`Allow microphone access to see the live green bar`:`Click Test Mic to check your microphone`]}),i.jsx(`button`,{type:`button`,className:`of-btn-ghost`,onClick:()=>{tn&&U===`active`?G(!1):(W(`idle`),G(!0))},children:tn&&U===`active`?`Pause`:`Test Mic`})]}),i.jsx(`div`,{className:`of-meter-bars`,role:`meter`,"aria-label":`Microphone volume`,"aria-valuemin":0,"aria-valuemax":100,"aria-valuenow":Math.round(en*100),children:Array.from({length:tt},(e,t)=>i.jsx(`span`,{className:`of-meter-seg${t<ar?` is-lit`:``}`},t))})]})]}),i.jsxs(`section`,{className:`of-card`,"aria-labelledby":`${h}-shortcuts-heading`,children:[i.jsxs(`div`,{className:`of-card-head`,children:[i.jsx(`div`,{className:`of-card-icon`,children:i.jsx(ue,{})}),i.jsxs(`div`,{className:`of-card-head-copy`,children:[i.jsx(`h2`,{id:`${h}-shortcuts-heading`,className:`of-card-title`,children:`Your Shortcuts`}),i.jsx(`p`,{className:`of-card-subtitle`,children:`Click a box and press any key or mouse button you want.`})]})]}),i.jsxs(`div`,{className:`of-bind-box${L===`primary`?` is-recording`:``}`,children:[i.jsxs(`div`,{className:`of-bind-info`,children:[i.jsx(`span`,{className:`of-bind-label`,children:`Keyboard Talk Key`}),i.jsx(`kbd`,{className:`of-kbd`,children:L===`primary`&&at?at:T(y.hotkey)})]}),i.jsx(`button`,{type:`button`,"aria-label":L===`primary`?`Listening — press any key (Escape to cancel)`:`Record custom shortcut`,className:`of-btn-mint${L===`primary`?` is-recording`:``}`,onClick:()=>R(e=>e===`primary`?null:`primary`),children:L===`primary`?`Press any key… (Esc to cancel)`:`Press any key you want`})]}),i.jsxs(`div`,{className:`of-bind-box${L===`mouse`?` is-recording`:``}`,children:[i.jsxs(`div`,{className:`of-bind-info`,children:[i.jsx(`span`,{className:`of-bind-label`,children:`Mouse Talk Button`}),i.jsx(`kbd`,{className:`of-kbd`,children:y.mouseButton?T(y.mouseButton):`Not set`})]}),i.jsxs(`div`,{className:`of-bind-actions`,children:[i.jsx(`button`,{type:`button`,className:`of-btn-secondary${L===`mouse`?` is-recording`:``}`,onClick:()=>R(e=>e===`mouse`?null:`mouse`),children:L===`mouse`?`Click any mouse button… (Esc)`:`Click any mouse button`}),y.mouseButton?i.jsx(`button`,{type:`button`,className:`of-btn-ghost`,onClick:()=>$(``,!0),children:`Clear`}):null]})]}),i.jsxs(`div`,{className:`of-row-between`,children:[i.jsxs(`div`,{children:[i.jsx(`span`,{className:`of-toggle-label`,children:`Mouse Send (Press Enter)`}),i.jsx(`p`,{className:`of-toggle-desc`,children:`Optional: tap a mouse button to press Enter after talking.`})]}),i.jsx(`div`,{className:`of-segmented`,role:`radiogroup`,"aria-label":`MX Mouse send button`,children:d.map(e=>{let t=y.mouseSendButton===e.value,n=!!(e.value&&y.mouseButton&&C(y.mouseButton)===C(e.value));return i.jsx(`button`,{type:`button`,role:`radio`,"aria-checked":t,disabled:n,title:n?`${e.label} is already used for Mouse Talk`:void 0,className:`of-seg-btn${t?` is-selected`:``}`,onClick:()=>un(e.value,!0),children:e.label},e.value||`none`)})})]})]}),i.jsxs(`section`,{className:`of-card`,"aria-labelledby":`${h}-pill-heading`,children:[i.jsxs(`div`,{className:`of-card-head`,children:[i.jsx(`div`,{className:`of-card-icon`,children:i.jsx(A,{})}),i.jsxs(`div`,{className:`of-card-head-copy`,children:[i.jsx(`h2`,{id:`${h}-pill-heading`,className:`of-card-title`,children:`Floating Pill`}),i.jsx(`p`,{className:`of-card-subtitle`,children:`Pick where the little talking bar sits on your screen.`})]})]}),i.jsxs(`div`,{className:`of-two-col`,role:`radiogroup`,"aria-label":`Transcription notch position`,children:[i.jsxs(`button`,{type:`button`,role:`radio`,"aria-checked":y.overlayPosition===`bottom`,className:`of-choice-tile${y.overlayPosition===`bottom`?` is-selected`:``}`,onClick:()=>Q({overlayPosition:`bottom`,notchStyle:`pill`},{general:{overlayPosition:`bottom`,notchStyle:`pill`}}),children:[i.jsx(`span`,{className:`of-choice-title`,children:`Bottom Bar`}),i.jsx(`span`,{className:`of-choice-sub`,children:`Sits cleanly above your Dock`})]}),i.jsxs(`button`,{type:`button`,role:`radio`,"aria-checked":y.overlayPosition===`top`,className:`of-choice-tile${y.overlayPosition===`top`?` is-selected`:``}`,onClick:()=>Q({overlayPosition:`top`,notchStyle:`notch`},{general:{overlayPosition:`top`,notchStyle:`notch`}}),children:[i.jsx(`span`,{className:`of-choice-title`,children:`Top Notch`}),i.jsx(`span`,{className:`of-choice-sub`,children:`Tucked cleanly at the top center`})]})]}),i.jsxs(`div`,{className:`of-row-between${y.overlayPosition===`top`?``:` of-sr-hidden`}`,"data-hidden":y.overlayPosition===`top`?void 0:`true`,children:[i.jsxs(`div`,{children:[i.jsx(`span`,{className:`of-toggle-label`,children:`Pill Shape`}),i.jsx(`p`,{className:`of-toggle-desc`,children:`Rounded floating capsule or camera-notch bar.`})]}),i.jsxs(`div`,{className:`of-segmented`,role:`radiogroup`,"aria-label":`Transcription notch style`,children:[i.jsx(`button`,{type:`button`,role:`radio`,tabIndex:y.overlayPosition===`top`?void 0:-1,"aria-checked":y.notchStyle===`pill`,className:`of-seg-btn${y.notchStyle===`pill`?` is-selected`:``}`,onClick:()=>Q({notchStyle:`pill`},{general:{notchStyle:`pill`}}),children:`Floating Pill`}),i.jsx(`button`,{type:`button`,role:`radio`,tabIndex:y.overlayPosition===`top`?void 0:-1,"aria-checked":y.notchStyle===`notch`,className:`of-seg-btn${y.notchStyle===`notch`?` is-selected`:``}`,onClick:()=>Q({notchStyle:`notch`},{general:{notchStyle:`notch`}}),children:`MacBook Notch`})]})]}),i.jsx(`div`,{className:`of-divider-top`,children:i.jsx(j,{id:`${h}-always-show-pill`,checked:y.overlayAlwaysVisible,label:`Always show pill`,description:`Keep the small talking pill ready on screen even when you are not speaking.`,onChange:e=>Q({overlayAlwaysVisible:e},{general:{overlayAlwaysVisible:e}})})})]}),i.jsxs(`section`,{className:`of-card`,"aria-labelledby":`${h}-voice-heading`,children:[i.jsxs(`div`,{className:`of-card-head`,children:[i.jsx(`div`,{className:`of-card-icon`,children:i.jsx(de,{})}),i.jsxs(`div`,{className:`of-card-head-copy`,children:[i.jsx(`h2`,{id:`${h}-voice-heading`,className:`of-card-title`,children:`Voice & Speech Engine`}),i.jsx(`p`,{className:`of-card-subtitle`,children:`Choose your language and how your voice turns into text.`})]})]}),i.jsxs(`div`,{className:`of-row-between of-row-between--top`,children:[i.jsxs(`div`,{children:[i.jsx(`label`,{htmlFor:`${h}-language`,className:`of-toggle-label`,children:`Language`}),i.jsx(`p`,{className:`of-toggle-desc`,children:`Auto detects whatever language you speak.`})]}),i.jsx(`select`,{id:`${h}-language`,"aria-label":`Language`,className:`of-select of-select--compact`,value:y.language,onChange:e=>Q({language:e.target.value},{transcription:{language:e.target.value}}),children:s.map(e=>i.jsx(`option`,{value:e.value,children:e.label},e.value))})]}),i.jsxs(`div`,{className:`of-row-between`,children:[i.jsxs(`div`,{children:[i.jsx(`span`,{className:`of-toggle-label`,children:`Voice Engine`}),i.jsx(`p`,{className:`of-toggle-desc`,children:`Local Whisper is free & stays on your Mac.`})]}),i.jsx(`div`,{className:`of-segmented`,role:`radiogroup`,"aria-label":`Speech engine`,children:[{id:`whisper-local`,label:`Local Whisper`},{id:`groq`,label:`Groq`},{id:`openai`,label:`OpenAI`}].map(e=>{let t=y.sttEngine===e.id;return i.jsx(`button`,{type:`button`,role:`radio`,"aria-checked":t,className:`of-seg-btn${t?` is-selected`:``}`,onClick:()=>{let t=e.id===`openai`||e.id===`groq`?e.id:y.provider;Q({sttEngine:e.id,provider:t},{transcription:{sttProvider:e.id}})},children:e.label},e.id)})})]}),y.sttEngine===`whisper-local`?i.jsxs(`div`,{className:`of-local-pill`,children:[i.jsx(`span`,{className:`of-meter-dot is-live`,"aria-hidden":`true`}),i.jsx(`span`,{children:`Built-in Local Whisper — Free & Private. No API key needed.`})]}):null,y.sttEngine===`whisper-local`?null:i.jsx(`div`,{className:`of-keys-stack`,children:c.map(e=>{let t=e.id===`openai`?y.openaiApiKey:y.groqApiKey,n=e.id===`openai`?x.openaiApiKey:x.groqApiKey,r=N[e.id],a=it[e.id],o=`${h}-key-${e.id}`,s=y.sttEngine===e.id;if(!s&&y.sttEngine===`groq`)return null;let c=!s;return i.jsxs(`div`,{"data-hidden":c?`true`:void 0,className:`of-key-row${s?` is-active`:``}${c?` of-sr-hidden`:``}`,children:[i.jsxs(`label`,{htmlFor:o,className:`of-field-label`,children:[e.name,` API Key`]}),i.jsxs(`div`,{className:`of-input-group`,children:[i.jsx(`input`,{id:o,type:r?`text`:`password`,tabIndex:c?-1:void 0,value:t,placeholder:e.placeholder,autoComplete:`off`,spellCheck:!1,className:`of-input`,onChange:t=>{let n=t.target.value;P(t=>({...t,[e.id]:{status:`idle`}})),Q(e.id===`openai`?{openaiApiKey:n}:{groqApiKey:n})},onBlur:t=>{let r=t.target.value.trim();r!==n.trim()&&er(e.id,r)},onKeyDown:t=>{if(t.key===`Enter`){t.preventDefault();let n=t.currentTarget.value.trim();er(e.id,n),n&&tr(e)}}}),i.jsx(`button`,{type:`button`,className:`of-icon-btn`,tabIndex:c?-1:void 0,"aria-label":r?`Hide ${e.name} API key`:`Show ${e.name} API key`,"aria-pressed":r,onClick:()=>rt(t=>({...t,[e.id]:!t[e.id]})),children:i.jsx(et,{open:r})}),i.jsx(`button`,{type:`button`,className:`of-btn-secondary`,tabIndex:c?-1:void 0,disabled:a.status===`testing`||!t.trim(),onClick:()=>void tr(e),children:a.status===`testing`?`Testing…`:`Verify`})]}),a.message?i.jsx(`p`,{className:`of-hint ${a.status===`ok`?`of-hint-ok`:a.status===`error`?`of-hint-error`:``}`,children:a.message}):null]},e.id)})})]}),i.jsxs(`details`,{className:`of-advanced-details`,open:y.tone===`custom`||void 0,children:[i.jsx(`summary`,{className:`of-advanced-summary`,children:`Advanced`}),i.jsxs(`div`,{className:`of-advanced-body`,children:[i.jsx(j,{id:`${h}-autopaste`,checked:y.autoPaste,label:`Auto-paste into active app`,description:`Inserts text right at your cursor when you finish talking.`,onChange:e=>Q({autoPaste:e})}),i.jsx(j,{id:`${h}-restore-clip`,checked:y.restoreClipboard,disabled:!y.autoPaste,label:`Restore clipboard after pasting`,description:`Puts your previous clipboard text back after auto-pasting.`,onChange:e=>Q({restoreClipboard:e})}),i.jsxs(`div`,{className:`of-adv-block`,children:[i.jsx(`span`,{className:`of-field-label`,children:`Activation Mode`}),i.jsxs(`div`,{className:`of-segmented`,role:`radiogroup`,"aria-label":`Hotkey activation mode`,children:[i.jsx(`button`,{type:`button`,role:`radio`,"aria-checked":y.hotkeyMode===`hold`,className:`of-seg-btn${y.hotkeyMode===`hold`?` is-selected`:``}`,onClick:()=>Q({hotkeyMode:`hold`}),children:`Hold to Talk`}),i.jsx(`button`,{type:`button`,role:`radio`,"aria-checked":y.hotkeyMode===`toggle`,className:`of-seg-btn${y.hotkeyMode===`toggle`?` is-selected`:``}`,onClick:()=>Q({hotkeyMode:`toggle`}),children:`Tap to Toggle`})]})]}),i.jsxs(`div`,{className:`of-adv-block`,children:[i.jsx(`span`,{className:`of-field-label`,children:`Manual Shortcut Selection`}),i.jsx(`div`,{className:`of-chip-row`,role:`radiogroup`,"aria-label":`Manual keyboard shortcut`,children:l.map(e=>{let t=y.hotkey===e.value;return i.jsx(`button`,{type:`button`,role:`radio`,"aria-checked":t,className:`of-mini-chip${t?` is-selected`:``}`,onClick:()=>Q({hotkey:e.value}),children:e.label},e.value)})})]}),i.jsxs(`div`,{className:`of-adv-block`,children:[i.jsx(`span`,{className:`of-field-label`,children:`Manual Mouse Button Selection`}),i.jsx(`div`,{className:`of-chip-row`,role:`radiogroup`,"aria-label":`MX Mouse dictation button`,children:u.map(e=>{let t=y.mouseButton===e.value;return i.jsx(`button`,{type:`button`,role:`radio`,"aria-checked":t,className:`of-mini-chip${t?` is-selected`:``}`,onClick:()=>$(e.value,!1),children:e.label},e.value||`none`)})})]}),i.jsxs(`div`,{className:`of-adv-block`,children:[i.jsx(`span`,{className:`of-field-label`,children:`Writing Style`}),i.jsx(`div`,{className:`of-chip-row`,role:`radiogroup`,"aria-label":`Tone and writing style`,children:f.map(e=>{let t=y.tone===e.id;return i.jsx(`button`,{type:`button`,role:`radio`,"aria-checked":t,className:`of-mini-chip${t?` is-selected`:``}`,onClick:()=>Q({tone:e.id}),children:e.label},e.id)})}),y.tone===`custom`?i.jsxs(`div`,{className:`of-adv-field`,children:[i.jsx(`label`,{htmlFor:`${h}-custom-tone`,className:`of-field-label`,children:`Custom Style Instructions`}),i.jsx(`textarea`,{id:`${h}-custom-tone`,rows:3,maxLength:600,value:y.customTonePrompt,placeholder:`Example: Short bullet points in plain English.`,className:`of-textarea`,onChange:e=>Q({customTonePrompt:e.target.value})})]}):null]}),i.jsxs(`div`,{className:`of-adv-block`,children:[i.jsx(j,{id:`${h}-t3bot-enabled`,checked:y.t3NoteBotEnabled,label:`T3 Note Bot Webhook`,description:`Send voice notes to your T3 webhook URL.`,onChange:e=>Q({t3NoteBotEnabled:e})}),y.t3NoteBotEnabled?i.jsxs(`div`,{className:`of-adv-field`,children:[i.jsx(`label`,{htmlFor:`${h}-t3bot-url`,className:`of-field-label`,children:`Webhook URL`}),i.jsxs(`div`,{className:`of-input-group`,children:[i.jsx(`input`,{id:`${h}-t3bot-url`,type:`url`,value:y.t3NoteBotWebhookUrl,placeholder:`https://your-webhook.example.com/notes`,className:`of-input`,onChange:e=>Q({t3NoteBotWebhookUrl:e.target.value})}),i.jsx(`button`,{type:`button`,className:`of-btn-secondary`,disabled:F.status===`testing`||!y.t3NoteBotWebhookUrl.trim(),onClick:()=>void nr(),children:F.status===`testing`?`Testing…`:`Test`})]}),F.message?i.jsx(`p`,{className:`of-hint ${F.status===`ok`?`of-hint-ok`:F.status===`error`?`of-hint-error`:``}`,children:F.message}):null]}):null]})]})]}),i.jsxs(`footer`,{className:`of-settings-footer`,children:[i.jsxs(`div`,{className:`of-footer-left`,children:[i.jsx(`button`,{type:`button`,className:`of-btn-ghost`,disabled:B||k(y,o),onClick:()=>{P(M),I({status:`idle`}),R(null),Q(o)},children:`Reset`}),st?i.jsx(`span`,{role:`status`,className:`of-status-text${st.kind===`error`?` is-error`:``}`,children:st.text}):null]}),i.jsx(`button`,{type:`button`,className:`of-btn-mint`,disabled:B||!cn,onClick:()=>void dn(),children:B?`Saving…`:`Save Settings`})]})]})]})}var nt=`
.of-settings-root {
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

  color: var(--of-text);
  font-family: var(--hub-font-sans, 'Geist', 'Inter', -apple-system, sans-serif);
  width: 100%;
  box-sizing: border-box;
}

.of-settings-root *,
.of-settings-root *::before,
.of-settings-root *::after {
  box-sizing: border-box;
}

.of-settings-stack {
  width: 100%;
  max-width: 820px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.of-card {
  position: relative;
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  border-radius: 18px;
  padding: 24px 26px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.035);
}

.of-sr-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
  opacity: 0;
  pointer-events: none;
}

.of-card-head {
  display: flex;
  align-items: center;
  gap: 13px;
}

.of-card-icon {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: var(--of-mint-soft);
  border: 1px solid rgba(194, 234, 224, 0.26);
  color: var(--of-mint);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.of-card-head-copy {
  flex: 1;
  min-width: 0;
}

.of-card-title {
  margin: 0;
  font-size: 16.5px;
  font-weight: 540;
  letter-spacing: -0.02em;
  color: var(--of-text);
}

.of-card-subtitle {
  margin: 3px 0 0;
  font-family: var(--hub-font-body, 'Inter', sans-serif);
  font-size: 13px;
  color: var(--of-muted);
}

.of-pill-ok {
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--of-go-soft);
  color: var(--of-go);
  font-size: 12px;
  font-weight: 550;
}

/* Microphone Select + Live Green Level Meter */
.of-mic-select-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.of-select {
  flex: 1;
  min-width: 0;
  height: 42px;
  padding: 0 14px;
  border-radius: 11px;
  border: 1px solid var(--of-border-strong);
  background: var(--hub-bg-input, #0b0b09);
  color: var(--of-text);
  font-family: inherit;
  font-size: 14px;
  font-weight: 500;
  outline: none;
  cursor: pointer;
  transition: border-color 150ms ease, box-shadow 150ms ease;
}

.of-select:focus {
  border-color: var(--of-mint);
  box-shadow: 0 0 0 3px var(--of-mint-soft);
}

.of-select option {
  background: var(--hub-bg-surface, #141413);
  color: var(--hub-text-primary, #f4f4f2);
}

.of-select--compact {
  flex: 0 0 auto;
  min-width: 210px;
  height: 38px;
  font-size: 13.5px;
}

.of-meter-box {
  display: flex;
  flex-direction: column;
  gap: 11px;
  padding: 14px 16px;
  border-radius: 13px;
  background: var(--hub-bg-input, #0b0b09);
  border: 1px solid var(--of-border);
}

.of-meter-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.of-meter-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--of-muted);
}

.of-meter-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.25);
  flex-shrink: 0;
}

.of-meter-dot.is-live {
  background: var(--of-go);
  box-shadow: 0 0 9px rgba(44, 232, 144, 0.65);
}

.of-meter-bars {
  display: grid;
  grid-template-columns: repeat(24, minmax(0, 1fr));
  gap: 4px;
  height: 16px;
  align-items: stretch;
}

.of-meter-seg {
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.07);
  transition: background-color 65ms ease, box-shadow 65ms ease;
}

.of-meter-seg.is-lit {
  background: var(--of-go);
  box-shadow: 0 0 8px rgba(44, 232, 144, 0.45);
}

/* Press-Any-Key / Click-Any-Mouse Boxes */
.of-bind-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding: 15px 18px;
  border-radius: 13px;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
  transition: border-color 160ms ease, box-shadow 160ms ease;
}

.of-bind-box.is-recording {
  border-color: var(--of-mint);
  box-shadow: 0 0 0 3px var(--of-mint-soft);
}

.of-bind-info {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.of-bind-label {
  font-size: 13.5px;
  font-weight: 520;
  color: var(--of-muted);
}

.of-bind-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.of-kbd {
  display: inline-flex;
  align-items: center;
  padding: 5px 12px;
  border-radius: 8px;
  background: var(--hub-bg-input, #0b0b09);
  border: 1px solid var(--of-border-strong);
  font-family: var(--hub-font-mono, 'Geist Mono', monospace);
  font-size: 13px;
  font-weight: 550;
  color: var(--of-text);
}

/* Choice Tiles (Floating Pill) */
.of-two-col {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.of-choice-tile {
  text-align: left;
  padding: 15px 17px;
  border-radius: 13px;
  border: 1px solid var(--of-border);
  background: var(--of-surface-subtle);
  color: var(--of-text);
  display: flex;
  flex-direction: column;
  gap: 4px;
  cursor: pointer;
  font-family: inherit;
  transition: border-color 150ms ease, background-color 150ms ease;
}

.of-choice-tile:hover {
  border-color: var(--of-border-strong);
}

.of-choice-tile.is-selected {
  border-color: var(--of-mint);
  background: var(--of-mint-soft);
}

.of-choice-title {
  font-size: 14.5px;
  font-weight: 560;
  color: var(--of-text);
}

.of-choice-sub {
  font-size: 12.5px;
  color: var(--of-muted);
}

/* Rows & Segmented Controls */
.of-row-between {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding-top: 14px;
  border-top: 1px solid var(--of-border);
}

.of-row-between--top {
  padding-top: 0;
  border-top: none;
}

.of-divider-top {
  padding-top: 14px;
  border-top: 1px solid var(--of-border);
}

.of-segmented {
  display: inline-flex;
  padding: 3px;
  border-radius: 10px;
  background: var(--hub-bg-input, #0b0b09);
  border: 1px solid var(--of-border);
}

.of-seg-btn {
  padding: 7px 13px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--of-muted);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 520;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}

.of-seg-btn:hover {
  color: var(--of-text);
}

.of-seg-btn.is-selected {
  background: var(--of-mint);
  color: var(--of-mint-fg);
  font-weight: 600;
}

/* Voice Engine Status & Keys */
.of-local-pill {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 15px;
  border-radius: 11px;
  background: var(--of-go-soft);
  border: 1px solid rgba(44, 232, 144, 0.28);
  color: var(--of-go);
  font-size: 13px;
  font-weight: 500;
}

.of-keys-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.of-key-row {
  padding: 13px 15px;
  border-radius: 12px;
  background: var(--of-surface-subtle);
  border: 1px solid var(--of-border);
}

.of-key-row.is-active {
  border-color: rgba(194, 234, 224, 0.35);
}

.of-field-label {
  display: block;
  font-size: 12.5px;
  font-weight: 520;
  color: var(--of-muted);
  margin-bottom: 7px;
}

.of-input-group {
  display: flex;
  align-items: center;
  gap: 8px;
}

.of-input,
.of-textarea {
  width: 100%;
  background: var(--hub-bg-input, #0b0b09);
  color: var(--of-text);
  border: 1px solid var(--of-border-strong);
  border-radius: 9px;
  padding: 9px 12px;
  font-size: 13px;
  font-family: var(--hub-font-mono, 'Geist Mono', monospace);
  outline: none;
  transition: border-color 150ms ease, box-shadow 150ms ease;
}

.of-textarea {
  font-family: inherit;
  resize: vertical;
  line-height: 1.48;
}

.of-input:focus,
.of-textarea:focus {
  border-color: var(--of-mint);
  box-shadow: 0 0 0 3px var(--of-mint-soft);
}

/* Buttons */
.of-btn-mint {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 38px;
  padding: 0 16px;
  border-radius: 10px;
  border: 1px solid var(--of-mint);
  background: var(--of-mint);
  color: var(--of-mint-fg);
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: filter 150ms ease, transform 120ms ease;
}

.of-btn-mint:hover:not(:disabled) {
  filter: brightness(1.06);
}

.of-btn-mint:active:not(:disabled) {
  transform: scale(0.985);
}

.of-btn-mint.is-recording {
  background: var(--of-mint-soft);
  color: var(--of-mint);
}

.of-btn-secondary {
  height: 38px;
  padding: 0 14px;
  border-radius: 10px;
  border: 1px solid var(--of-border-strong);
  background: rgba(255, 255, 255, 0.055);
  color: var(--of-text);
  font-family: inherit;
  font-size: 13px;
  font-weight: 520;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background-color 140ms ease, border-color 140ms ease;
}

.of-btn-secondary:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.1);
}

.of-btn-secondary.is-recording {
  border-color: var(--of-mint);
  background: var(--of-mint-soft);
  color: var(--of-mint);
}

.of-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 10px;
  border: 1px solid var(--of-border-strong);
  background: rgba(255, 255, 255, 0.045);
  color: var(--of-muted);
  cursor: pointer;
  flex-shrink: 0;
  transition: color 140ms ease, background-color 140ms ease;
}

.of-icon-btn:hover {
  color: var(--of-text);
  background: rgba(255, 255, 255, 0.09);
}

.of-btn-ghost {
  height: 32px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--of-muted);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: color 140ms ease, background-color 140ms ease;
}

.of-btn-ghost:hover:not(:disabled) {
  color: var(--of-text);
  background: var(--of-surface-hover);
}

.of-settings-root button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* Switches */
.of-toggle-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}

.of-toggle-row.is-disabled {
  opacity: 0.5;
}

.of-toggle-copy {
  flex: 1;
  min-width: 0;
}

.of-toggle-label {
  display: block;
  font-size: 14px;
  font-weight: 520;
  color: var(--of-text);
  cursor: pointer;
}

.of-toggle-desc {
  margin: 3px 0 0;
  font-family: var(--hub-font-body, 'Inter', sans-serif);
  font-size: 12.5px;
  color: var(--of-muted);
}

.of-switch {
  position: relative;
  width: 42px;
  height: 24px;
  border-radius: 999px;
  border: 1px solid var(--of-border-strong);
  background: rgba(255, 255, 255, 0.08);
  padding: 0;
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color 160ms ease, border-color 160ms ease;
}

.of-switch.is-checked {
  background: var(--of-mint);
  border-color: var(--of-mint);
}

.of-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 18px;
  height: 18px;
  border-radius: 999px;
  background: #f4f4f2;
  transition: transform 160ms cubic-bezier(0.22, 1, 0.36, 1), background-color 160ms ease;
}

.of-switch.is-checked .of-switch-thumb {
  transform: translateX(18px);
  background: #090802;
}

/* Collapsed Advanced Section */
.of-advanced-details {
  border-radius: 14px;
  background: var(--of-surface);
  border: 1px solid var(--of-border);
  padding: 14px 20px;
}

.of-advanced-summary {
  font-size: 13.5px;
  font-weight: 520;
  color: var(--of-muted);
  cursor: pointer;
  user-select: none;
  outline: none;
}

.of-advanced-summary:hover {
  color: var(--of-text);
}

.of-advanced-body {
  display: flex;
  flex-direction: column;
  gap: 18px;
  margin-top: 18px;
  padding-top: 16px;
  border-top: 1px solid var(--of-border);
}

.of-adv-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.of-adv-field {
  margin-top: 8px;
}

.of-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.of-mini-chip {
  height: 30px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--of-border);
  background: var(--of-surface-subtle);
  color: var(--of-muted);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.of-mini-chip:hover {
  color: var(--of-text);
  border-color: var(--of-border-strong);
}

.of-mini-chip.is-selected {
  border-color: var(--of-mint);
  background: var(--of-mint-soft);
  color: var(--of-mint);
}

.of-hint {
  margin: 7px 0 0;
  font-size: 12px;
  color: var(--of-muted);
}

.of-hint-ok {
  color: var(--of-go);
}

.of-hint-error {
  color: var(--of-danger);
}

/* Footer */
.of-settings-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 4px;
}

.of-footer-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.of-status-text {
  font-size: 12.5px;
  font-weight: 520;
  color: var(--of-go);
}

.of-status-text.is-error {
  color: var(--of-danger);
}

@media (max-width: 640px) {
  .of-two-col {
    grid-template-columns: 1fr;
  }

  .of-card {
    padding: 20px;
  }
}
`;export{N as SettingsView,N as default};