const {NativeConnection,Worker}=require('@temporalio/worker');
const {Connection,Client}=require('@temporalio/client');
const {randomUUID}=require('node:crypto');
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const activities=require('./activities.cjs');
async function run(){
 const cloud=process.env.TEMPORAL_MODE==='cloud';
 if(process.env.TEMPORAL_MODE&&!['local','cloud'].includes(process.env.TEMPORAL_MODE))throw Error('Invalid mode');
 const address=cloud?process.env.TEMPORAL_ADDRESS:'127.0.0.1:7233';
 const namespace=cloud?process.env.TEMPORAL_NAMESPACE:'default';
 if(cloud&&(!address||!namespace||!process.env.TEMPORAL_API_KEY))throw Error('Cloud configuration missing');
 const opts=cloud?{address,tls:true,apiKey:process.env.TEMPORAL_API_KEY}:{address};
 const taskQueue='lll-phenix-preview-v1';
 const mode=process.argv[2];
 if(mode==='worker'){
  const connection=await NativeConnection.connect(opts);
  try{const worker=await Worker.create({connection,namespace,taskQueue,workflowsPath:require.resolve('./workflows.cjs'),activities});await worker.run()}finally{await connection.close()}
 }else if(mode==='smoke'||mode==='reconcile'){
  const input=mode==='reconcile'?JSON.parse(readFileSync(process.argv[3],'utf8')):undefined;
  const connection=await Connection.connect(opts);
  try{
   const client=new Client({connection,namespace});
   const result=await client.workflow.execute(mode==='smoke'?'smoke':'solanaReconciliation',{workflowId:'lll-'+randomUUID(),taskQueue,args:input?[input]:[],workflowExecutionTimeout:'8 minutes'});
   if(mode==='smoke'){assert.equal(result.phoenix.state,'blocked');assert.equal(result.pause.state,'blocked');assert.equal(result.time.state,'private_only');assert.equal(result.time.externalActions,false)}
   console.log(JSON.stringify(result,null,2));
  }finally{await connection.close()}
 }else throw Error('Choose worker, smoke or reconcile');
}
run().catch(()=>{console.error('Temporal command failed; inspect sanitized operator diagnostics');process.exitCode=1});
