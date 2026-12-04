import {z} from "zod";
import {PROJECT_IDS, CONTEXT_V1} from "./types.js";
const identifier = z.string().min(1).max(200).refine(s=>s.trim()===s);
export const draftRecordSchema = z.object({
  id:identifier, projectId:z.enum(PROJECT_IDS), tenantId:identifier,
  context:z.literal(CONTEXT_V1), type:z.tuple([z.literal("Draft")]),
  schemaVersion:z.literal(1),
  data:z.object({title:z.string().max(200),text:z.string().max(10000)}).strict(),
  updatedAt:z.string().datetime()
}).strict();
export const deltaSchema = z.object({
  operationId:identifier, replicaId:identifier,
  counter:z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  record:draftRecordSchema
}).strict();
export const batchSchema = z.object({
  checkpoint:z.object({scope:identifier,cursor:z.number().int().min(0).max(Number.MAX_SAFE_INTEGER)}).strict(),
  operations:z.array(deltaSchema).max(100)
}).strict();
export function validateRecord(input:unknown){return draftRecordSchema.parse(input);}
export function validateDelta(input:unknown){return deltaSchema.parse(input);}
export function validateBatch(input:unknown){return batchSchema.parse(input);}
