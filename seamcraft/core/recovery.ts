import {transition,type Participation,type Policy} from "./lifecycle.js";
/** Recovery verifies externally supplied evidence and current authorization; never retrieves keys or funds. */
export interface RecoveryRequest {tenantId:string;projectId:Participation["projectId"];participantId:string;expectedRevision:number;archivedCheckpoint:string;newCheckpoint:string;epoch:number;evidenceId:string}
export function reactivate(record:Participation, request:RecoveryRequest, verify:(request:Readonly<RecoveryRequest>,record:Readonly<Participation>)=>boolean, authorize:Policy):Participation {
 if(record.phase!=="inactive"||request.tenantId!==record.tenantId||request.projectId!==record.projectId||request.participantId!==record.id||request.archivedCheckpoint!==record.checkpoint||request.expectedRevision!==record.revision||typeof request.evidenceId!=="string"||!request.evidenceId.trim()) throw new Error("Recovery scope or evidence mismatch");
 if(verify(Object.freeze({...request}),Object.freeze({...record}))!==true) throw new Error("Recovery evidence denied");
 return transition(record,"reactivate",request.epoch,request.newCheckpoint,request.expectedRevision,authorize);
}
