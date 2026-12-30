/**
 * The host side of an OpenAI Apps SDK widget (text/html+skybridge), for previewing a connected server's own apps in the Studio. Such a
 * widget reads window.openai as it starts: its tool's input and output, the theme and locale, and functions to call tools, send a message,
 * change its display mode and report its height. Here window.openai is written into the page before the widget's own scripts run; its
 * calls, messages and height reach the Studio by postMessage (source 'studio-openai'), and answers to its calls come back from the Studio
 * (source 'studio-host'). Nothing else leaves the frame.
 */
export type ToolResult = { content?: { type: string; text?: string }[]; structuredContent?: unknown; isError?: boolean; _meta?: Record<string, unknown> };

/** A value written into a script: nothing in it can close the script or end the line. */
export const scriptJson = (v: unknown) => JSON.stringify(v ?? null).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

/** What a widget reads as its tool's output: the structured result, or the text when it is JSON (else the text itself). */
export function outputOf(r: ToolResult | null): unknown {
  if (!r) return null;
  if (r.structuredContent !== undefined && r.structuredContent !== null) return r.structuredContent;
  const text = (r.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '').join('\n');
  try { return JSON.parse(text); } catch { return text || null; }
}

/** The widget's page with window.openai set first: right after <head>, or at the very start when it has none. */
export function withOpenAi(html: string, o: { args: Record<string, unknown>; result: ToolResult | null; locale: string }): string {
  const script = `<script>(function(){var waiting={},n=0;function post(m){m.source='studio-openai';parent.postMessage(m,'*');}
addEventListener('message',function(e){var m=e.data;if(!m||m.source!=='studio-host'||!waiting[m.id])return;var w=waiting[m.id];delete waiting[m.id];if(m.error)w[1](new Error(m.error));else w[0](m.result);});
var g={toolInput:${scriptJson(o.args)},toolOutput:${scriptJson(outputOf(o.result))},toolResponseMetadata:${scriptJson(o.result?._meta)},widgetState:null,theme:'light',locale:${scriptJson(o.locale)},displayMode:'inline',maxHeight:900,safeArea:{insets:{top:0,bottom:0,left:0,right:0}},userAgent:{device:{type:'desktop'},capabilities:{hover:true,touch:false}}};
window.openai=Object.assign(g,{
callTool:function(name,args){return new Promise(function(ok,no){var id=++n;waiting[id]=[ok,no];post({type:'call',id:id,name:String(name),args:args||{}});});},
sendFollowUpMessage:function(m){post({type:'message',text:String(m&&m.prompt||'')});return Promise.resolve();},
requestDisplayMode:function(m){g.displayMode=m&&m.mode==='fullscreen'?'fullscreen':'inline';return Promise.resolve({mode:g.displayMode});},
notifyIntrinsicHeight:function(h){if(typeof h==='number')post({type:'height',height:h});},
setWidgetState:function(s){g.widgetState=s;return Promise.resolve();},
openExternal:function(){},requestModal:function(){return Promise.resolve();},requestClose:function(){}
});
function size(){if(document.body)post({type:'height',height:document.body.scrollHeight});}
addEventListener('load',function(){try{dispatchEvent(new CustomEvent('openai:set_globals',{detail:{globals:g}}));}catch(e){}size();if(window.ResizeObserver&&document.body)new ResizeObserver(size).observe(document.body);});
})();</script>`;
  const head = /<head[^>]*>/i.exec(html);
  return head ? html.slice(0, head.index + head[0].length) + script + html.slice(head.index + head[0].length) : script + html;
}
