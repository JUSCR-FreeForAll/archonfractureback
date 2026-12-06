const {proxyActivities}=require('@temporalio/workflow');
const {phoenix,privateTime}=require('./policy.cjs');
const a=proxyActivities({startToCloseTimeout:'2 minutes',scheduleToCloseTimeout:'6 minutes',retry:{maximumAttempts:3}});
async function phoenixRecovery(){return phoenix(await a.readPhoenixEvidence())}
async function universalPause(){return {...phoenix(await a.readPhoenixEvidence()),enforcement:'external_gate_required'}}
async function timePreview(input){return privateTime(input)}
async function solanaReconciliation(input){return a.inspectPrograms(input)}
async function smoke(){return {phoenix:await phoenixRecovery(),pause:await universalPause(),time:await timePreview({origin:'0_m',operation:'draft'})}}
module.exports={phoenixRecovery,universalPause,timePreview,solanaReconciliation,smoke};
