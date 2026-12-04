import {describe,it,expect} from "vitest";
import {CONTEXT_V1,canonicalProjectId,type SyncDelta} from "../seamcraft/core/types.js";
import {draftAdapter,materialize} from "../seamcraft/core/crdt.js";
import {PilotSync} from "../seamcraft/core/sync.js";
import {validateRecord} from "../seamcraft/core/validation.js";
const delta=(id:string,replicaId="a",counter=1):SyncDelta=>({operationId:id,replicaId,counter,record:{id:"draft",tenantId:"tenant",projectId:"juscr",context:CONTEXT_V1,type:["Draft"],schemaVersion:1,data:{title:id,text:"draft"},updatedAt:"2026-12-04T00:00:00Z"}});
const checkpoint={scope:"pilot",cursor:0};
describe("Seamcraft pilot",()=>{
 it("maps legacy identifiers explicitly",()=>{expect(canonicalProjectId("phoenixflies")).toBe("phoenix-flies");expect(canonicalProjectId("freforsall")).toBe("freforall");expect(canonicalProjectId("justusschool")).toBe("justusscool");expect(()=>canonicalProjectId("unknown")).toThrow();});
 it("rejects invalid records and protected fields",()=>{expect(()=>validateRecord({...delta("a").record,schemaVersion:2})).toThrow();expect(()=>validateRecord({...delta("a").record,data:{title:"a",text:"b",consent:true}})).toThrow();});
 it("deduplicates and rejects changed payload",()=>{const s=new PilotSync("pilot","tenant","juscr",()=>true);expect(s.submit({checkpoint,operations:[delta("a"),delta("a")]}).outcomes.map(x=>x.status)).toEqual(["accepted","duplicate"]);expect(()=>s.submit({checkpoint,operations:[delta("a","b")]})).toThrow();expect(s.pull(checkpoint,()=>true).operations).toHaveLength(1);});
 it("converges in either merge order",()=>{const a=draftAdapter.apply(draftAdapter.empty(),delta("a"));const b=draftAdapter.apply(draftAdapter.empty(),delta("b","b"));expect(materialize(draftAdapter.merge(a,b))).toEqual(materialize(draftAdapter.merge(b,a)));expect(materialize(draftAdapter.merge(a,b))[0].data.title).toBe("b");});
 it("replays queued offline edits after simulated reconnect",()=>{const s=new PilotSync("pilot","tenant","juscr",()=>true);const offline=[delta("a"),delta("b","a",2)];s.submit({checkpoint,operations:offline});s.submit({checkpoint,operations:offline});const page=s.pull(checkpoint,()=>true);expect(page.operations).toHaveLength(2);expect(page.checkpoint.cursor).toBe(2);expect(s.pull(page.checkpoint,()=>true).operations).toEqual([]);});
 it("fails closed on authorization and preserves atomic batch",()=>{const s=new PilotSync("pilot","tenant","juscr",d=>d.operationId!=="b");expect(()=>s.submit({checkpoint,operations:[delta("a"),delta("b")]})).toThrow();expect(s.pull(checkpoint,()=>true).operations).toEqual([]);expect(()=>s.submit({checkpoint,operations:[{...delta("a"),record:{...delta("a").record,tenantId:"other"}}]})).toThrow();});
});
