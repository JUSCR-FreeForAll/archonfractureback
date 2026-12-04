import {draftAdapter,materialize,type State} from "./crdt.js";
import {validateBatch} from "./validation.js";
import type {SyncDelta,SyncResult,ProjectId,SyncCheckpoint} from "./types.js";
/** Trusted caller supplies policy; this is not an authenticated network endpoint. */
export class PilotSync {
  private state:State=draftAdapter.empty();
  private journal:SyncDelta[]=[];
  constructor(private readonly scope:string,private readonly tenantId:string,private readonly projectId:ProjectId,private readonly authorize:(delta:SyncDelta)=>boolean){}
  submit(input:unknown):SyncResult{
    const batch=validateBatch(input);
    this.check(batch.checkpoint);
    let next=this.state;
    const accepted:SyncDelta[]=[];
    const outcomes:SyncResult["outcomes"]=[];
    for(const d of batch.operations){
      if(d.record.tenantId!==this.tenantId||d.record.projectId!==this.projectId||this.authorize(structuredClone(d))!==true) throw new Error("Denied");
      const duplicate=next.has(d.operationId);
      next=draftAdapter.apply(next,d);
      if(!duplicate) accepted.push(d);
      outcomes.push({operationId:d.operationId,status:duplicate?"duplicate":"accepted"});
    }
    this.state=next; this.journal.push(...accepted);
    // Return the input checkpoint; callers must pull before advancing, or unseen changes could be skipped.
    return {checkpoint:{...batch.checkpoint},outcomes};
  }
  pull(checkpoint:SyncCheckpoint,authorizeRead:(delta:SyncDelta)=>boolean){
    this.check(checkpoint);
    const page=this.journal.slice(checkpoint.cursor,checkpoint.cursor+100);
    if(page.some(d=>authorizeRead(structuredClone(d))!==true)) throw new Error("Denied");
    return {operations:structuredClone(page),checkpoint:{scope:this.scope,cursor:checkpoint.cursor+page.length}};
  }
  private check(c:SyncCheckpoint){
    if(c.scope!==this.scope||!Number.isSafeInteger(c.cursor)||c.cursor<0||c.cursor>this.journal.length) throw new Error("Invalid checkpoint");
  }
}
