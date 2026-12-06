const {TestWorkflowEnvironment}=require('@temporalio/testing');
const {Worker}=require('@temporalio/worker');
const assert=require('node:assert/strict');
const activities=require('./activities.cjs');
(async()=>{
 const env=await TestWorkflowEnvironment.createLocal();
 try {
  const worker=await Worker.create({connection:env.nativeConnection,taskQueue:'lll-ci',workflowsPath:require.resolve('./workflows.cjs'),activities});
  await worker.runUntil(async()=>{
   const result=await env.client.workflow.execute('smoke',{workflowId:'lll-ci-smoke',taskQueue:'lll-ci',args:[],workflowExecutionTimeout:'1 minute'});
   assert.equal(result.phoenix.state,'blocked');assert.equal(result.pause.state,'blocked');assert.equal(result.time.state,'private_only');assert.equal(result.time.externalActions,false);
   console.log('Temporal smoke passed');
  });
 }finally{await env.teardown()}
})().catch(e=>{console.error(e);process.exitCode=1});
