import type {CrdtAdapter,SyncDelta,SovereignRecord} from "./types.js";
import {validateDelta} from "./validation.js";
export type State = ReadonlyMap<string,SyncDelta>;
const key = (d:SyncDelta)=>JSON.stringify([d.record.tenantId,d.record.projectId,d.record.id]);
const compare = (a:SyncDelta,b:SyncDelta)=>a.counter-b.counter || (a.replicaId<b.replicaId?-1:a.replicaId>b.replicaId?1:0) || (a.operationId<b.operationId?-1:a.operationId>b.operationId?1:0);
export const draftAdapter:CrdtAdapter<State> = {
  empty:()=>new Map(),
  apply(state,input){
    const d=validateDelta(input);
    const old=state.get(d.operationId);
    if(old){
      if(JSON.stringify(old)!==JSON.stringify(d)) throw new Error("Operation ID collision");
      return state;
    }
    const next=new Map(state); next.set(d.operationId,d); return next;
  },
  merge(left,right){
    let next=left;
    for(const d of right.values()) next=this.apply(next,d);
    return next;
  }
};
export function materialize(state:State):SovereignRecord[]{
  const winners=new Map<string,SyncDelta>();
  for(const d of state.values()){
    const k=key(d), old=winners.get(k);
    if(!old||compare(d,old)>0) winners.set(k,d);
  }
  return [...winners.entries()].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([,d])=>structuredClone(d.record));
}
