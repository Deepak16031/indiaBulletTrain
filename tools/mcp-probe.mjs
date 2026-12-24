// Minimal stdio MCP client: node tools/mcp-probe.mjs            -> list tools
//                           node tools/mcp-probe.mjs calls.json -> run [{tool,args},...] in one session
import { spawn } from 'node:child_process'; import fs from 'node:fs';
const p = spawn('npx', ['--no-install','rust-blender-mcp', ...(process.env.BMCP_ARGS||'').split(' ').filter(Boolean)], { stdio: ['pipe','pipe','inherit'] });
let buf='', id=0; const wait=new Map();
p.stdout.on('data', d => { buf+=d; let i; while((i=buf.indexOf('\n'))>=0){ const l=buf.slice(0,i); buf=buf.slice(i+1); if(!l.trim()) continue; const m=JSON.parse(l); if(m.id!==undefined&&wait.has(m.id)){wait.get(m.id)(m);wait.delete(m.id);} } });
const rpc=(method,params)=>new Promise(r=>{const n=++id;wait.set(n,r);p.stdin.write(JSON.stringify({jsonrpc:'2.0',id:n,method,params})+'\n');});
await rpc('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'probe',version:'1'}});
p.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
if(!process.argv[2]){ const t=await rpc('tools/list',{}); for(const x of t.result.tools) console.log(x.name,'-',(x.description||'').slice(0,140).replace(/\n/g,' ')); }
else for(const c of JSON.parse(fs.readFileSync(process.argv[2]))){ const t=performance.now(); const r=await rpc('tools/call',{name:c.tool,arguments:c.args||{}}); const res=r.result||r.error; let n=0;
  console.log(`## ${c.tool} ${(performance.now()-t).toFixed(0)}ms`); for(const k of res.content||[]) if(k.type==='image'){const f=`${process.env.OUT||'.'}/mcp_${c.tool}_${n++}.png`;fs.writeFileSync(f,Buffer.from(k.data,'base64'));console.log('image ->',f);} else console.log((k.text||JSON.stringify(k)).slice(0,3000)); if(!res.content) console.log(JSON.stringify(res).slice(0,1500)); }
p.stdin.end(); p.kill(); process.exit(0);
