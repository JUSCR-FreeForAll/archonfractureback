const {programStatus}=require('./policy.cjs');
async function readPhoenixEvidence(){return {gateVerified:false,pauseState:'unknown',recoveryApproved:false,healthVerified:false}}
async function inspectPrograms(input){
 const rpcUrl=process.env.SOLANA_RPC_URL, genesis=process.env.SOLANA_EXPECTED_GENESIS_HASH, cluster=process.env.SOLANA_CLUSTER;
 if(!rpcUrl||!genesis||!['devnet','testnet','mainnet-beta'].includes(cluster)||(cluster==='mainnet-beta'&&process.env.SOLANA_ALLOW_MAINNET!=='true'))throw Error('RPC configuration blocked');
 const url=new URL(rpcUrl);
 if(url.protocol!=='https:'||url.username||url.password)throw Error('RPC HTTPS required');
 const targets=input?.targets;
 const address=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
 const loaders=new Set(['BPFLoaderUpgradeab1e11111111111111111111111','BPFLoader2111111111111111111111111111111111','LoaderV411111111111111111111111111111111111']);
 if(!Array.isArray(targets)||!targets.length||targets.length>10||targets.some(t=>!t||typeof t.programId!=='string'||!address.test(t.programId)||!loaders.has(t.expectedOwner)||!['anchor','pinocchio'].includes(t.framework)))throw Error('Invalid public program inventory');
 async function rpc(method,params){
  if(!['getGenesisHash','getAccountInfo','getSignaturesForAddress'].includes(method))throw Error('RPC method blocked');
  let body;
  try {const response=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(5000),redirect:'error'});if(!response.ok)throw Error();body=await response.json()}catch{throw Error('RPC transport failure')}
  if(body?.error||!Object.hasOwn(body??{},'result'))throw Error('RPC returned error');
  return body.result;
 }
 if(await rpc('getGenesisHash',[])!==genesis)throw Error('RPC genesis mismatch');
 const reports=[];
 for(const target of targets){
  const r=await rpc('getAccountInfo',[target.programId,{encoding:'base64',commitment:'finalized',dataSlice:{offset:0,length:0}}]);
  if(!r||!Object.hasOwn(r,'value')||!Number.isSafeInteger(r.context?.slot))throw Error('Malformed account response');
  const status=programStatus(r.value,target.expectedOwner);
  const sigs=status==='not_found'?[]:await rpc('getSignaturesForAddress',[target.programId,{limit:10,commitment:'finalized'}]);
  if(!Array.isArray(sigs))throw Error('Malformed signature response');
  reports.push({framework:target.framework,programId:target.programId,slot:r.context.slot,status,owner:r.value?.owner??null,signatures:sigs.map(s=>({signature:s.signature,slot:s.slot,failed:s.err!==null}))});
 }
 return {cluster,readOnly:true,ownershipProven:false,assetsRecovered:false,reports};
}
module.exports={readPhoenixEvidence,inspectPrograms};
