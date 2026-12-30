import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createRequire} from 'node:module';
import {Client} from '@modelcontextprotocol/client';
import {StdioClientTransport} from '@modelcontextprotocol/client/stdio';
import {Client as LegacyClient} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport as LegacyTransport} from '@modelcontextprotocol/sdk/client/stdio.js';

const local = fileURLToPath(new URL('./server.mjs', import.meta.url));
const root = path.dirname(path.dirname(local)),require = createRequire(import.meta.url);
const {createAgent}=require('../src/agent.cjs');
const equipment='Loaded RC ladder';

async function connect(t, ClientClass, TransportClass, live=false){
  const client=new ClientClass({name:'diyexpress-test',version:'1.0.0'},ClientClass===Client?{versionNegotiation:{mode:{pin:'2026-07-28'}}}:undefined);
  const transport=new TransportClass({command:process.execPath,args:[local,...(live?['--allow-live-search']:[])],cwd:root,stderr:'pipe'});
  t.after(()=>client.close());
  await client.connect(transport);
  if(ClientClass===Client)assert(client.getDiscoverResult(),'modern server/discover handshake');
  return client;
}
async function rejectedCall(client,name,argumentsObject){
  let invalid;try{invalid=await client.callTool({name,arguments:argumentsObject});}catch(e){assert(e instanceof Error);return;}
  assert.equal(invalid.isError,true);
}

test('modern SDK child process has the deterministic read-only tool contract', {timeout:15000}, async t=>{
  const client=await connect(t,Client,StdioClientTransport);
  const {tools}=await client.listTools();
  const expected=createAgent().tools();
  for(const item of expected){
    const actual=tools.find(x=>x.name===item.name);assert(actual,item.name);
    assert.deepEqual(actual.inputSchema.required??[],item.inputSchema.required);
    assert.equal(actual.inputSchema.additionalProperties,false);
    assert.deepEqual(actual.annotations,item.annotations);
  }
  assert.equal(tools.length,expected.length);
  const result=await client.callTool({name:'equipment_bom',arguments:{equipment,assembly:'pcb'}});
  assert.equal(result.isError??false,false);
  assert.equal(result.structuredContent.parts.length,9);
  const quote=await client.callTool({name:'quote_equipment',arguments:{equipment,budgetCents:0}});
  assert.equal(quote.isError??false,false);
  assert.equal(quote.structuredContent.currency,'BRL');
  const csv=await client.callTool({name:'export_quote_csv',arguments:{equipment}});
  assert(csv.structuredContent.noFileWritten);
  assert(!tools.some(x=>x.name==='start_search'));
  await rejectedCall(client,'equipment_bom',{equipment,arbitraryPath:'/etc/passwd'});
  await rejectedCall(client,'quote_equipment',{equipment,budgetCents:-1});
  await rejectedCall(client,'quote_equipment',{equipment,budgetCents:1.5});
  await rejectedCall(client,'quote_equipment',{equipment,country:'BX'});
  await rejectedCall(client,'equipment_bom',{equipment:'not an equipment'});
  await rejectedCall(client,'start_search',{equipment});
});

test('legacy SDK child process negotiates existing MCP lifecycle and returns valid BOM', {timeout:15000}, async t=>{
  const client=await connect(t,LegacyClient,LegacyTransport);
  const {tools}=await client.listTools();
  assert(tools.some(x=>x.name==='equipment_bom'));
  assert(!tools.some(x=>x.name==='start_search'));
  const result=await client.callTool({name:'equipment_bom',arguments:{equipment}});
  assert.equal(result.structuredContent.parts.length,9);
  await rejectedCall(client,'equipment_bom',{equipment,postalCode:'12345-678'});
});

test('live-aware stdio process advertises only existing bounded operator tools', {timeout:15000}, async t=>{
  const client=await connect(t,Client,StdioClientTransport,true);
  const {tools}=await client.listTools();
  assert.deepEqual(tools.map(x=>x.name).sort(),createAgent({allowLive:true}).tools().map(x=>x.name).sort());
  for(const name of ['start_search','resume_search','cancel_search']){
    assert.equal(tools.find(x=>x.name===name).annotations.readOnlyHint,false);
  }
  // No real marketplace calls: invalid inputs must fail before launch.
  await rejectedCall(client,'start_search',{equipment,postalCode:'12345-678'});
  await rejectedCall(client,'cancel_search',{jobId:'ffffffffffffffffffffffff'});
  await rejectedCall(client,'resume_search',{jobId:'bad'});
});

test('async nested evidence results are awaited and untrusted errors are redacted', {timeout:15000}, async t=>{
  const {InMemoryTransport}=await import('@modelcontextprotocol/client');
  const {serverFor}=await import('./server.mjs');
  let received;
  const mock={
    tools:()=>[{name:'inspect_evidence',description:'Mock async bounded evidence',inputSchema:{type:'object',additionalProperties:false,properties:{filters:{type:'object',additionalProperties:false,properties:{ids:{type:'array',items:{type:'string'}}},required:['ids']}},required:['filters']},annotations:{readOnlyHint:true}}],
    call:async(name,args)=>{received=args;await new Promise(resolve=>setTimeout(resolve,10));if(args.filters.ids.includes('failure'))throw Error('private/path');return {name,ids:args.filters.ids};}
  };
  const server=serverFor(mock),client=new Client({name:'diyexpress-mock',version:'1.0.0'});
  const [clientTransport,serverTransport]=InMemoryTransport.createLinkedPair();
  t.after(()=>Promise.allSettled([client.close(),server.close()]));
  await server.connect(serverTransport);await client.connect(clientTransport);
  const args={filters:{ids:['known-variant-id']}};
  const result=await client.callTool({name:'inspect_evidence',arguments:args});
  assert.deepEqual(received,args);assert.deepEqual(result.structuredContent,{name:'inspect_evidence',ids:['known-variant-id']});
  await rejectedCall(client,'inspect_evidence',{filters:{ids:[],arbitraryPath:'/etc/passwd'}});
  const failure=await client.callTool({name:'inspect_evidence',arguments:{filters:{ids:['failure']}}});
  assert.equal(failure.isError,true);assert(!JSON.stringify(failure).includes('private/path'));
});
