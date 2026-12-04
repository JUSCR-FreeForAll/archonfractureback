import type {Participation} from "./lifecycle.js";
export interface EarnedEntitlement { readonly tenantId:string; readonly projectId:Participation["projectId"]; readonly participantId:string; readonly entitlementId:string; readonly earnedEpoch:number; readonly units:number }
export function eligibleForNewActivity(record:Participation):boolean {return record.phase==="active";}
export function eligibleEarned(record:Participation, earned:EarnedEntitlement, throughEpoch:number):boolean {
 return earned.tenantId===record.tenantId&&earned.projectId===record.projectId&&earned.participantId===record.id&&Number.isSafeInteger(throughEpoch)&&throughEpoch>=0&&Number.isSafeInteger(earned.earnedEpoch)&&earned.earnedEpoch>=0&&earned.earnedEpoch<=throughEpoch&&Number.isSafeInteger(earned.units)&&earned.units>0&&typeof earned.entitlementId==="string"&&earned.entitlementId.trim().length>0;
}
/** In-memory accounting acknowledgement only; never transfers money. Trusted issuer supplies earned records. */
export class SettlementJournal {
 private entries=new Map<string,string>();
 acknowledge(record:Participation, earned:EarnedEntitlement, epoch:number, authorize:(entry:Readonly<EarnedEntitlement>)=>boolean):"accepted"|"duplicate" {
 if(!eligibleEarned(record,earned,epoch)||authorize(Object.freeze({...earned}))!==true) throw new Error("Entitlement denied");
 const key=JSON.stringify([earned.tenantId,earned.projectId,earned.entitlementId]);
 const payload=JSON.stringify([earned.participantId,earned.earnedEpoch,earned.units]);
 const previous=this.entries.get(key);
 if(previous!==undefined){if(previous!==payload)throw new Error("Entitlement collision");return "duplicate";}
 this.entries.set(key,payload);return "accepted";
 }
}
