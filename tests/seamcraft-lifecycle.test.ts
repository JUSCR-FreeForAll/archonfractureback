import {describe,it,expect} from "vitest";
import {transition,type Participation} from "../seamcraft/core/lifecycle.js";
import {eligibleForNewActivity,eligibleEarned,SettlementJournal,type EarnedEntitlement} from "../seamcraft/core/eligibility.js";
import {reactivate} from "../seamcraft/core/recovery.js";
const active:Participation={tenantId:"tenant",projectId:"juscr",id:"p",phase:"active",epoch:1,revision:0,checkpoint:"a"};
const earned:EarnedEntitlement={tenantId:"tenant",projectId:"juscr",participantId:"p",entitlementId:"e",earnedEpoch:1,units:5};
const allow=()=>true;
const leaving=()=>transition(active,"deactivate",2,"b",0,allow);
const archived=()=>transition(leaving(),"archive",3,"c",1,allow);
describe("Participation lifecycle",()=>{
 it("excludes deactivating and inactive records from new activity",()=>{expect(eligibleForNewActivity(active)).toBe(true);expect(eligibleForNewActivity(leaving())).toBe(false);expect(eligibleForNewActivity(archived())).toBe(false);});
 it("preserves earned entitlements across epoch transitions",()=>{expect(eligibleEarned(archived(),earned,3)).toBe(true);expect(eligibleEarned(archived(),earned,0)).toBe(false);});
 it("rejects unauthorized, stale and backward transitions",()=>{expect(()=>transition(active,"deactivate",2,"b",0,()=>false)).toThrow();expect(()=>transition(active,"deactivate",2,"b",1,allow)).toThrow();expect(()=>transition(active,"deactivate",0,"b",0,allow)).toThrow();});
 it("deduplicates accounting acknowledgements and rejects changed payloads",()=>{const j=new SettlementJournal();expect(j.acknowledge(archived(),earned,3,allow)).toBe("accepted");expect(j.acknowledge(archived(),earned,3,allow)).toBe("duplicate");expect(()=>j.acknowledge(archived(),{...earned,units:6},3,allow)).toThrow();});
 it("rejects foreign and unauthorized entitlements",()=>{const j=new SettlementJournal();expect(()=>j.acknowledge(archived(),{...earned,tenantId:"other"},3,allow)).toThrow();expect(()=>j.acknowledge(archived(),earned,3,()=>false)).toThrow();});
 it("requires matching recovery evidence and current policy",()=>{const a=archived();const req={tenantId:a.tenantId,projectId:a.projectId,participantId:a.id,expectedRevision:a.revision,archivedCheckpoint:a.checkpoint,newCheckpoint:"d",epoch:4,evidenceId:"proof"};expect(()=>reactivate(a,req,()=>false,allow)).toThrow();expect(()=>reactivate(a,req,allow,()=>false)).toThrow();expect(()=>reactivate(a,{...req,archivedCheckpoint:"wrong"},allow,allow)).toThrow();const restored=reactivate(a,req,allow,allow);expect(restored.phase).toBe("active");expect(restored.revision).toBe(3);expect(a.phase).toBe("inactive");});
});
