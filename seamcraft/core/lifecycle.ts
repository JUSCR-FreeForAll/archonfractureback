import type {ProjectId} from "./types.js";
export type Phase = "active"|"deactivating"|"inactive";
export interface Participation { readonly tenantId:string; readonly projectId:ProjectId; readonly id:string; readonly phase:Phase; readonly epoch:number; readonly revision:number; readonly checkpoint:string }
export type Action = "deactivate"|"archive"|"reactivate";
export type Policy = (record:Readonly<Participation>,action:Action)=>boolean;
export function transition(record:Participation, action:Action, epoch:number, checkpoint:string, expectedRevision:number, authorize:Policy, verifyRecovery?: (record:Readonly<Participation>,epoch:number,checkpoint:string)=>boolean):Participation {
 if(!Number.isSafeInteger(epoch)||epoch<record.epoch||!Number.isSafeInteger(record.revision)||record.revision<0||record.revision>=Number.MAX_SAFE_INTEGER||expectedRevision!==record.revision||typeof checkpoint!=="string"||!checkpoint.trim()) throw new Error("Invalid checkpoint or stale revision");
 const next = action==="deactivate"&&record.phase==="active"?"deactivating":action==="archive"&&record.phase==="deactivating"?"inactive":action==="reactivate"&&record.phase==="inactive"?"active":undefined;
 if(action==="reactivate"&&verifyRecovery?.(Object.freeze({...record}),epoch,checkpoint)!==true) throw new Error("Recovery evidence required");
 if(!next||authorize(Object.freeze({...record}),action)!==true) throw new Error("Transition denied");
 return {...record,phase:next,epoch,checkpoint,revision:record.revision+1};
}
