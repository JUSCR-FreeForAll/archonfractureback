/** V1 pilot contracts. No authority, consent or settlement fields are mergeable. */
export const PROJECT_IDS = ["juscr","phoenix-flies","timeauction","karenquest","freforall","justusscool"] as const;
export type ProjectId = typeof PROJECT_IDS[number];
export const CONTEXT_V1 = "https://lostlegacies.live/context/v1" as const;
export const LEGACY_PROJECT_IDS = {phoenixflies:"phoenix-flies",freforsall:"freforall",justusschool:"justusscool"} as const;
export function canonicalProjectId(value: string): ProjectId {
  if ((PROJECT_IDS as readonly string[]).includes(value)) return value as ProjectId;
  if (Object.prototype.hasOwnProperty.call(LEGACY_PROJECT_IDS,value)) return LEGACY_PROJECT_IDS[value as keyof typeof LEGACY_PROJECT_IDS];
  throw new TypeError("Unknown project");
}
export type JsonValue = null | boolean | number | string | JsonValue[] | {[key:string]:JsonValue};
export interface SovereignRecord<T = {title:string; text:string}> {
  id:string;
  projectId:ProjectId;
  tenantId:string;
  context:typeof CONTEXT_V1;
  type:["Draft"];
  schemaVersion:1;
  data:T;
  updatedAt:string;
}
export interface SyncDelta {
  operationId:string;
  replicaId:string;
  counter:number;
  record:SovereignRecord;
}
export interface SyncCheckpoint { scope:string; cursor:number }
export interface SyncBatch { checkpoint:SyncCheckpoint; operations:SyncDelta[] }
export interface SyncResult { checkpoint:SyncCheckpoint; outcomes:{operationId:string; status:"accepted"|"duplicate"|"rejected"}[] }
export interface CrdtAdapter<State> {
  empty():State;
  apply(state:State,delta:SyncDelta):State;
  merge(left:State,right:State):State;
}
