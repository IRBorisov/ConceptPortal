/**
 * MCP tool definitions for the @rsconcept/rstool contract.
 */

import { readFile } from 'node:fs/promises';

import { type AgentConstituentaPatch, CstType, EvalStatus, type RSToolAgent } from "@rsconcept/rstool";
import rstoolPackage from '@rsconcept/rstool/package.json' with { type: 'json' };
import type { PortalItemKind, PortalOssAction } from '@rsconcept/rstool/portal';
import packageInfo from '../package.json' with { type: 'json' };
import type { PortalPublisher } from './portal-publisher';
import type { PortalOwner } from './portal-vault';
import { SessionStorageError, type SessionPolicy } from './session-policy';

/** Trusted HTTP host captures the identity; tools cannot accept a key, subject or publication approval. */
export function portalToolDefinitions(publisher: PortalPublisher, subject: PortalOwner, workspace: string, publicOrigin: string,
  validateSource?: (sessionId: string) => void): ToolDefinition[] {
  return [...portalLibraryTools(publisher, subject), ...portalOssTools(publisher, subject),
    ...portalConstituentTools(publisher, subject), { name: 'portal_publish_schema', description: 'Replace an existing owned Portal schema with the current rstool session and read it back. Writes immediately with the bound key, including schemas with diagnostic errors. Does not certify correctness. Accepts only targetId. Call it only after the user explicitly accepts a summary that names this target, its time_update, the source session, and every added, removed, or changed alias. Immediately before the call, read portal_get_description and confirm that time_update and the current session still match that accepted summary. If either changed, show a new summary and obtain a new acceptance. No approval flag, revision, or key is accepted.',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
    inputSchema: { type: 'object', properties: { targetId: { type: 'integer', minimum: 1 } }, required: ['targetId'], additionalProperties: false },
    invoke: (tool, args) => {
      if (Object.keys(args).length !== 1) throw new Error('Only targetId is accepted');
      return publisher.publishSchema(subject, args.targetId as number, tool, validateSource);
    },
  }, { name: 'portal_prepare_publication', description: 'Prepare a revision-bound summary of replacement for an owned Portal schema. Show this summary and get explicit agreement before calling portal_apply_publication with the returned publicationId and digest.',
    inputSchema: { type: 'object', properties: { targetId: { type: 'integer', minimum: 1 } }, required: ['targetId'], additionalProperties: false },
    invoke: (tool, args) => {
      if (Object.keys(args).length !== 1) throw new Error('Only targetId is accepted');
      return publisher.prepare(subject, workspace, args.targetId as number, tool, validateSource);
    },
  }, { name: 'portal_apply_publication', description: 'Apply a prepared publication after the user accepts its exact summary. The tool checks the source session and Portal uses the approved base revision. Recover a lost response with portal_get_publication_status.',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
    inputSchema: { type: 'object', properties: { publicationId: { type: 'string' }, digest: { type: 'string' } },
      required: ['publicationId', 'digest'], additionalProperties: false },
    invoke: (_tool, args) => {
      if (Object.keys(args).length !== 2 || typeof args.publicationId !== 'string' || typeof args.digest !== 'string')
        throw new Error('publicationId and digest are required');
      return publisher.publishPrepared(subject, workspace, args.publicationId, args.digest);
    },
  }, { name: 'portal_get_publication_status', sessionActivity: 'none', description: 'Read the Portal receipt and target revision for a previous publication ID in the current project connection.',
    annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: { type: 'object', properties: { publicationId: { type: 'string' } }, required: ['publicationId'], additionalProperties: false },
    invoke: (_tool, args) => {
      if (Object.keys(args).length !== 1) throw new Error('Only publicationId is accepted');
      return publisher.publicationStatus(subject, args.publicationId as string);
    },
  }, { name: 'portal_preflight', sessionActivity: 'none', description: 'Check item revision, flags and permissions (can_write for text, can_manage for owner/flags). Use read for inspection, public for anonymous access.',
    annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: { type: 'object', properties: { operation: { type: 'string', enum: ['read', 'write', 'publish'] },
      audience: { type: 'string', enum: ['public', 'protected'] }, kind: { type: 'string', enum: ['schema', 'model', 'oss'] },
      targetId: { type: 'integer', minimum: 1 } }, required: ['operation', 'audience', 'kind', 'targetId'], additionalProperties: false },
    invoke: async (_tool, args) => {
      const { operation, audience, kind, targetId } = args;
      if (Object.keys(args).length !== 4 || !['read', 'write', 'publish'].includes(operation as string) ||
          !['public', 'protected'].includes(audience as string)) throw new Error('Invalid Portal preflight arguments');
      const status = await publisher.preflight(subject, operation as 'read' | 'write' | 'publish', kind as PortalItemKind,
        targetId as number, audience as 'public' | 'protected');
      return { ...status, adapterVersion: packageInfo.version, depth: 'target_metadata_and_permissions',
        ...(status.nextAction === 'connect_portal' ? { connectionPage: `${publicOrigin}/portal/account${
          typeof subject === 'string' ? '' : `?project=${encodeURIComponent(subject[1])}`}` } : {}) };
    },
  }, { name: 'portal_connection_status', sessionActivity: 'none', description: 'Check the current Portal binding without exposing credentials.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    invoke: async (_tool, args) => {
      if (Object.keys(args).length) throw new Error('This tool accepts no arguments');
      const status = await publisher.verifyConnection(subject);
      if (typeof subject === 'string') return status;
      if ('authentication' in status && status.authentication === 'oauth') return status;
      return { ...status, connectionPage: `${publicOrigin}/portal/account?project=${encodeURIComponent(subject[1])}` };
    } }, { name: 'portal_get_description', sessionActivity: 'none',
    description: 'Read schema description and time_update for portal_update_description. Public schemas need no key.',
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
    inputSchema: { type: 'object', properties: { targetId: { type: 'integer', minimum: 1 } },
      required: ['targetId'], additionalProperties: false },
    invoke: (_tool, args) => {
      if (Object.keys(args).some(key => key !== 'targetId')) throw new Error('Only targetId is accepted');
      return publisher.getDescription(subject, args.targetId as number);
    } }, { name: 'portal_update_description', sessionActivity: 'none',
    description: 'Update only a schema comment with independent readback. Use time_update from portal_get_description. No session or automatic retry.',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
    inputSchema: { type: 'object', properties: { targetId: { type: 'integer', minimum: 1 },
      expectedTimeUpdate: { type: 'string' }, description: { type: 'string', maxLength: 100000 } },
      required: ['targetId', 'expectedTimeUpdate', 'description'], additionalProperties: false },
    invoke: (_tool, args) => {
      if (Object.keys(args).some(key => !['targetId', 'expectedTimeUpdate', 'description'].includes(key)))
        throw new Error('Only targetId, expectedTimeUpdate and description are accepted');
      return publisher.updateDescription(subject, args.targetId as number, args.expectedTimeUpdate as string, args.description as string);
    } }];
}

/** Library tools operate independently of the current rstool session. */
function portalLibraryTools(publisher: PortalPublisher, subject: PortalOwner): ToolDefinition[] {
  const requestId = { type: 'string', minLength: 8, maxLength: 128, pattern: '^[A-Za-z0-9_-]+$',
    description: 'Stable unique ID for this creation. Reuse exactly the same ID after timeout; never switch IDs to retry an uncertain POST.' };
  const itemKinds: PortalItemKind[] = ['schema', 'model', 'oss'];
  const tools: ToolDefinition[] = itemKinds.map(kind => ({
    name: `portal_create_${kind}`, sessionActivity: 'none',
    description: `Create an empty Portal ${kind}. ${kind === 'model' ? 'Requires schemaId of a readable Portal schema. ' : ''}Reuse the same requestId and arguments after an uncertain response.`,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    inputSchema: { type: 'object', properties: {
      requestId, title: { type: 'string', minLength: 1 }, alias: { type: 'string' },
      description: { type: 'string' }, location: { type: 'string', description: 'Virtual path, e.g. /U/Дипломы/DEMO001.' },
      accessPolicy: { type: 'string', enum: ['private', 'protected', 'public'] },
      ...(kind === 'model' ? { schemaId: { type: 'integer', minimum: 1 } } : {}),
    }, required: ['requestId', 'title', 'alias', 'location', 'accessPolicy', ...(kind === 'model' ? ['schemaId'] : [])], additionalProperties: false },
    invoke: (_tool, args) => publisher.createItem(subject, kind, args),
  }));
  const schemaCreation = tools[0];
  tools.push({ ...schemaCreation, name: 'portal_create_schema_from_session', sessionActivity: undefined,
    description: 'Create a schema atomically from this session. If uncertain, call portal_get_creation_status with the original requestId.',
    invoke: (tool, args) => publisher.createItem(subject, 'schema', args, tool),
  });
  tools.push({ name: 'portal_get_creation_status', sessionActivity: 'none',
    description: 'Read the creation receipt and target ID after a lost response.',
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    inputSchema: { type: 'object', properties: { requestId }, required: ['requestId'], additionalProperties: false },
    invoke: (_tool, args) => {
      if (Object.keys(args).some(key => key !== 'requestId')) throw new Error('Only requestId is accepted');
      return publisher.creationStatus(subject, args.requestId as string);
    } }, { name: 'portal_search_library', sessionActivity: 'none',
    description: 'Search accessible IDs, including private items, before creating. Use portal_get_details for content.',
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
    inputSchema: { type: 'object', properties: { query: { type: 'string', minLength: 1, maxLength: 1000 }, location: { type: 'string' } }, required: ['query'], additionalProperties: false },
    invoke: (_tool, args) => {
      if (Object.keys(args).some(key => !['query', 'location'].includes(key))) throw new Error('Only query and location are accepted');
      return publisher.searchLibrary(subject, args.query as string, args.location as string | undefined);
    } }, { name: 'portal_get_details', sessionActivity: 'none',
    description: 'Read a full schema, model or OSS. Use public for anonymous access.',
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
    inputSchema: { type: 'object', properties: { kind: { type: 'string', enum: itemKinds }, targetId: { type: 'integer', minimum: 1 },
      audience: { type: 'string', enum: ['public', 'protected'] } }, required: ['kind', 'targetId'], additionalProperties: false },
    invoke: (_tool, args) => {
      if (Object.keys(args).some(key => !['kind', 'targetId', 'audience'].includes(key)) ||
          (args.audience !== undefined && !['public', 'protected'].includes(args.audience as string))) throw new Error('Invalid read arguments');
      return publisher.getDetails(subject, args.kind as PortalItemKind, args.targetId as number, args.audience === 'public');
    } });
  tools.push({ name: 'portal_update_item', sessionActivity: 'none',
    description: 'Patch approved schema, OSS or model fields with a personal key. Use exact time_update from portal_preflight. Owner ID and read_only cascade to owned OSS schemas. Visibility is local. Unlock separately before editing text.',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
    inputSchema: { type: 'object', properties: {
      targetId: { type: 'integer', minimum: 1 }, expectedTimeUpdate: { type: 'string' },
      alias: { type: 'string', maxLength: 255 }, title: { type: 'string', minLength: 1 },
      description: { type: 'string', maxLength: 100000 }, owner: { type: 'integer', minimum: 1 },
      visible: { type: 'boolean' }, read_only: { type: 'boolean' },
    }, required: ['targetId', 'expectedTimeUpdate'], additionalProperties: false },
    invoke: (_tool, { targetId, expectedTimeUpdate, ...patch }) =>
      publisher.updateItem(subject, targetId as number, expectedTimeUpdate as string, patch),
  });
  tools.push({ name: 'portal_set_location', sessionActivity: 'none',
    description: 'Move a schema, OSS or model as owner or staff. Copy location and time_update from protected portal_preflight (read, can_manage). OSS results with the same owner and folder move too. Only staff may move into /L. Access policy stays unchanged.',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
    inputSchema: { type: 'object', properties: {
      targetId: { type: 'integer', minimum: 1 }, expectedTimeUpdate: { type: 'string' },
      expectedLocation: { type: 'string', maxLength: 500, description: 'Exact current folder from portal_preflight.' },
      location: { type: 'string', maxLength: 500, description: 'Approved destination, e.g. /U/Дипломы/DEMO001.' },
    }, required: ['targetId', 'expectedTimeUpdate', 'expectedLocation', 'location'], additionalProperties: false },
    invoke: (_tool, { targetId, expectedTimeUpdate, expectedLocation, location, ...extra }) => {
      if (Object.keys(extra).length) throw new Error('Unexpected Portal location argument');
      return publisher.setLocation(subject, targetId as number, expectedTimeUpdate as string, expectedLocation as string, location as string);
    },
  });
  tools.push({ name: 'portal_set_model_values', sessionActivity: 'none',
    description: 'Set and verify model values by linked Portal constituent IDs. Use exact time_update from portal_get_details. No automatic retry.',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
    inputSchema: { type: 'object', properties: {
      targetId: { type: 'integer', minimum: 1 }, expectedTimeUpdate: { type: 'string' },
      values: { type: 'array', minItems: 1, items: { type: 'object', properties: {
        target: { type: 'integer', minimum: 1 }, type: { type: 'string', minLength: 1 }, data: {},
      }, required: ['target', 'type', 'data'], additionalProperties: false } },
    }, required: ['targetId', 'expectedTimeUpdate', 'values'], additionalProperties: false },
    invoke: (_tool, args) => {
      if (Object.keys(args).some(key => !['targetId', 'expectedTimeUpdate', 'values'].includes(key)))
        throw new Error('Only targetId, expectedTimeUpdate and values are accepted');
      return publisher.setModelValues(subject, args.targetId as number, args.expectedTimeUpdate as string, args.values);
    },
  });
  return tools;
}

function portalConstituentTools(publisher: PortalPublisher, subject: PortalOwner): ToolDefinition[] {
  const id = { type: 'integer', minimum: 1 };
  const text = { type: 'string' };
  const flag = { type: 'boolean' };
  const itemFields = {
    alias: { type: 'string', minLength: 1, maxLength: 8 },
    cst_type: { type: 'string', enum: Object.values(CstType) },
    term_raw: text, definition_raw: text, definition_formal: text, convention: text,
    typification_manual: text, crucial: flag, value_is_property: flag,
    term_forms: { type: 'array', items: { type: 'object' } },
  };
  return [false, true].map(update => {
    const properties = {
      targetId: id, expectedTimeUpdate: { type: 'string', description: 'Exact time_update from the schema details.' },
      item_data: { type: 'object', properties: itemFields, additionalProperties: false,
        ...(update ? { minProperties: 1 } : { required: ['alias', 'cst_type'] }) },
      ...(update ? { constituentId: id } : {}),
    };
    const required = ['targetId', 'expectedTimeUpdate', 'item_data', ...(update ? ['constituentId'] : [])];
    return {
      name: update ? 'portal_update_constituent' : 'portal_create_constituent',
      sessionActivity: 'none',
      description: (update
        ? 'Edit the supplied fields of one own constituent by its Portal ID. For an inherited constituent, edit its source in the originating schema.'
        : 'Append one own constituent, such as a term, to an editable Portal schema, including a synthesis result.') +
        ' Requires user consent. If uncertain, reread the schema before retrying.',
      annotations: { readOnlyHint: false, destructiveHint: update, idempotentHint: false, openWorldHint: true },
      inputSchema: { type: 'object', properties, required, additionalProperties: false },
      invoke: (_tool, args) => {
        if (Object.keys(args).some(key => !Object.hasOwn(properties, key)) ||
            required.some(key => !Object.hasOwn(args, key)))
          throw new Error('Invalid Portal constituent tool arguments');
        const item = args.item_data;
        if (!item || typeof item !== 'object' || Array.isArray(item) || Object.keys(item).length === 0 ||
            Object.keys(item).some(key => !Object.hasOwn(itemFields, key)) ||
            (!update && (!Object.hasOwn(item, 'alias') || !Object.hasOwn(item, 'cst_type'))))
          throw new Error('Invalid Portal constituent fields');
        if (update && (typeof args.constituentId !== 'number' ||
            !Number.isSafeInteger(args.constituentId) || args.constituentId <= 0))
          throw new Error('A positive, safe integer constituent ID is required');
        const fields = item as Record<string, unknown>;
        for (const [field, value] of Object.entries(fields)) {
          const kind = itemFields[field as keyof typeof itemFields].type;
          if (kind === 'array' ? !Array.isArray(value) || value.some(entry => !entry || typeof entry !== 'object' || Array.isArray(entry))
            : typeof value !== kind || (typeof value === 'string' && value !== value.trim()))
            throw new Error(`Invalid Portal constituent field: ${field}`);
        }
        return publisher.mutateConstituent(subject, args.targetId as number, args.expectedTimeUpdate as string,
          update ? args.constituentId as number : undefined, fields);
      },
    };
  });
}

/** Graph tools accept Portal IDs and forward the corresponding REST payload. */
function portalOssTools(publisher: PortalPublisher, subject: PortalOwner): ToolDefinition[] {
  const id = { type: 'integer', minimum: 1 };
  const item_data = { type: 'object', properties: {
    alias: { type: 'string' }, title: { type: 'string' }, description: { type: 'string' },
    parent: { anyOf: [id, { type: 'null' }] },
  }, additionalProperties: false };
  const argumentsList = { type: 'array', items: id, description: 'Operation IDs in this OSS, in synthesis order.' };
  const substitutions = { type: 'array', items: { type: 'object', properties: { original: id, substitution: id },
    required: ['original', 'substitution'], additionalProperties: false },
    description: 'Portal constituent IDs in the argument schemas. original is replaced by substitution.' };

  function mutation(action: PortalOssAction, description: string, bodyFields: Record<string, unknown>,
    requiredFields: string[], destructiveHint = false): ToolDefinition {
    const properties = { targetId: id, expectedTimeUpdate: { type: 'string',
      description: 'OSS time_update from portal_get_details.' }, ...bodyFields };
    const required = ['targetId', 'expectedTimeUpdate', ...requiredFields];
    return {
      name: `portal_oss_${action.replaceAll('-', '_')}`, sessionActivity: 'none',
      description: `${description} Requires user consent and a personal key. If uncertain, reread the graph before retrying.`,
      annotations: { readOnlyHint: false, destructiveHint, idempotentHint: false, openWorldHint: true },
      inputSchema: { type: 'object', properties, required, additionalProperties: false },
      invoke: (_tool, args) => {
        if (Object.keys(args).some(key => !Object.hasOwn(properties, key)) ||
          required.some(key => !Object.hasOwn(args, key))) throw new Error('Invalid Portal OSS tool arguments');
        const { targetId, expectedTimeUpdate, ...payload } = args;
        return publisher.mutateOss(subject, targetId as number, expectedTimeUpdate as string, action, payload);
      },
    };
  }

  return [
    mutation('create-schema', 'Add an input operation with a new empty conceptual schema to an OSS.',
      { item_data }, ['item_data']),
    mutation('import-schema', 'Add an input operation linked to an existing readable conceptual schema, or copy it with clone_source.',
      { item_data, source: id, clone_source: { type: 'boolean' } }, ['item_data', 'source', 'clone_source']),
    mutation('create-synthesis', 'Add and run a synthesis operation using selected argument operations and constituent substitutions.',
      { item_data, arguments: argumentsList, substitutions }, ['item_data', 'arguments']),
    mutation('update-operation', 'Edit an existing operation and optionally replace its arguments and substitutions.',
      { target: id, item_data, arguments: argumentsList, substitutions }, ['target', 'item_data'], true),
    mutation('execute-operation', 'Rebuild the result of an existing synthesis operation.', { target: id }, ['target'], true),
  ];
}

/** Account quota and scope-bound storage management. */
export function sessionStorageToolDefinitions(policy: SessionPolicy, subject: string, namespace: string,
  config: { cleanupIntervalMs: number; maxActiveSessions: number; idleTimeoutMs: number; maxPendingRequests: number; maxRequestBodySize: number; computation?: { isolated: boolean; maxWorkers: number; timeoutMs: number; heapMb: number; maxResultBytes: number } },
  projectId?: string): ToolDefinition[] {
  return [{
    name: 'get_session_storage_config', sessionActivity: 'none',
    description: 'Get effective stored-session limits, inactivity retention and your account usage across all workspaces. Read-only; never returns credentials or extends retention.',
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    invoke: (_tool, args) => {
      checkArguments(args, []);
      return { ...policy.configuration(subject, config.cleanupIntervalMs), transport: {
        maxActiveSessionsGlobal: config.maxActiveSessions, idleTimeoutSeconds: config.idleTimeoutMs / 1000,
        maxPendingRequestsPerWorkspace: config.maxPendingRequests, maxRequestBodyBytes: config.maxRequestBodySize
      }, ...(config.computation ? { computation: config.computation } : {}) };
    }
  }, {
    name: 'list_stored_sessions', sessionActivity: 'none',
    description: 'List your stored sessions across workspaces in the current personal or project scope, oldest used first. Returns bounded metadata, exact sessionRef and revision for deletion; does not renew TTL or expose schema contents. Follow nextCursor; restart listing on SESSION_LIST_CHANGED.',
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    inputSchema: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
      cursor: { type: 'string', maxLength: 2048 } }, additionalProperties: false },
    invoke: (_tool, args) => {
      checkArguments(args, ['limit', 'cursor']);
      return policy.list(subject, namespace, args.limit as number | undefined, args.cursor as string | undefined, projectId);
    }
  }, {
    name: 'delete_stored_session', sessionActivity: 'none',
    description: 'Release exactly one completed temporary session after saving and verifying its full export. The agent manages cleanup without asking the user to confirm deletion. Use the exact sessionRef and expectedRevision matching the verified exported state; supply confirm=true as technical call intent. Busy workspaces cannot be deleted; changed sessions require re-export and re-listing. Set allowCurrent=true only to discard your selected temporary session. Clears selection/cache and pending workspace publications; inspect workspacePublicationsInvalidated and cleanupWarnings.',
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    inputSchema: { type: 'object', properties: {
      sessionRef: { type: 'string', maxLength: 2048 }, expectedRevision: { type: 'string', pattern: '^[a-f0-9]{64}$' },
      confirm: { type: 'boolean', const: true }, allowCurrent: { type: 'boolean', default: false }
    }, required: ['sessionRef', 'expectedRevision', 'confirm'], additionalProperties: false },
    invoke: (_tool, args) => {
      checkArguments(args, ['sessionRef', 'expectedRevision', 'confirm', 'allowCurrent']);
      if (args.allowCurrent !== undefined && typeof args.allowCurrent !== 'boolean') {
        throw new SessionStorageError('INVALID_SESSION_ARGUMENTS', 'allowCurrent must be a boolean.');
      }
      return policy.delete(subject, args.sessionRef as string, args.expectedRevision as string,
        args.confirm as boolean, args.allowCurrent as boolean | undefined, projectId);
    }
  }];
}

/** Reject unrecognized fields rather than accepting caller-supplied identities or paths. */
function checkArguments(args: Record<string, unknown>, allowed: string[]): void {
  if (Object.keys(args).some(key => !allowed.includes(key))) {
    throw new SessionStorageError('INVALID_SESSION_ARGUMENTS', 'Only documented tool arguments are accepted.');
  }
}

export interface ToolDefinition {
  name: string;
  description: string;
  /** Defaults to model pinning. Explicitly independent tools cannot keep models busy. */
  sessionActivity?: 'none' | 'model';
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean; openWorldHint?: boolean };
  inputSchema: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
    additionalProperties?: boolean;
  };
  invoke: (
    tool: RSToolAgent,
    args: Record<string, unknown>,
  ) => unknown | Promise<unknown>;
}

const sessionId = {
  type: "string",
  description: "Session id. Omit to use the current active session.",
};

const cstType = {
  type: "string", enum: Object.values(CstType),
  description: "Constituent type: X=basic, C=constant, S=structure, D=term, A=axiom, F=function, P=predicate, T=statement, N=nominal."
};
const evaluationStatuses = Object.entries(EvalStatus).map(([name, value]) => `${value}=${name}`).join(", ");

const agentPatchSchema = {
  type: "object",
  description:
    "Supply alias and only the fields to change. New ids are allocated automatically and types inferred from X/C/S/D/A/F/P/T/N.",
  properties: {
    id: { type: "number" },
    alias: { type: "string" },
    cstType,
    definitionFormal: { type: "string" },
    term: { type: "string", description: "Natural-language term. Supply non-empty text to resolve schemaMissingTerm." },
    crucial: { type: "boolean" },
    termForms: { type: "array", items: { type: "object", properties: {
      text: { type: "string" }, tags: { type: "string" },
    }, required: ["text", "tags"] } },
    typificationManual: { type: "string" },
    valueIsProperty: { type: "boolean" },
    definitionText: { type: "string" },
    convention: { type: "string", description: "Intended meaning of an undefined X/C/S concept. Supply non-empty text to resolve schemaMissingConvention; do not invent a formal definition for X/C." },
  } satisfies Record<keyof AgentConstituentaPatch, unknown>,
  required: ["alias"],
};

// Only public reference material from the installed dependency. Never accept arbitrary file paths.
const guidePaths = [
  ...['rstool', 'rs-scope', 'rs-core', 'rs-explicate', 'rs-interpret', 'rs-review', 'rs-explain',
    'rs-synthesis', 'rs-portal', 'rstool-runtime'].map(name => `skills/${name}/SKILL.md`),
  'skills/rstool-runtime/REFERENCE.md', 'skills/rstool-runtime/EXAMPLES.md',
  ...['README', 'BASE-SELECTION', 'BRIEF', 'CONCEPTUAL-SCHEMA', 'CONSTITUENTA', 'CONSTRUCTIONS',
    'DIAGNOSTICS', 'DOMAIN', 'METHOD', 'MODEL-TESTING', 'PORTAL-API', 'PORTAL-MODELS', 'PORTAL-OSS',
    'PORTAL-PUBLISH', 'PORTAL-READ', 'REQUIREMENTS', 'SYNTAX', 'TYPIFICATION'].map(name => `docs/${name}.md`),
  'examples/README.md', 'examples/subordination/NOTES.md', 'examples/kinship-subordination/NOTES.md',
];

function optionalSessionId(args: Record<string, unknown>): string | undefined {
  const value = args.sessionId;
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function omitSessionId(args: Record<string, unknown>): Record<string, unknown> {
  const { sessionId: _sessionId, ...rest } = args;
  return rest;
}

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    name: "ping", sessionActivity: "none",
    description:
      "Liveness check; returns {pong: true} and the active rstool contract version.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    invoke: (tool) => ({ pong: true, contractVersion: tool.contractVersion }),
  },
  {
    name: "list_methods", sessionActivity: "none",
    description: "List all tools exposed by this MCP server, including hosted integrations when configured.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    invoke: () => TOOL_DEFINITIONS.map((definition) => definition.name),
  },
  {
    name: "get_rstool_guide", sessionActivity: "none",
    description: "Read the installed RSTool methodology in Russian. Omit path for the workflow router. Follow a stage or reference by its exact package-relative path from the enum, without a fragment. No session required.",
    annotations: { readOnlyHint: true, openWorldHint: false },
    inputSchema: {
      type: "object",
      properties: { path: { type: "string", enum: guidePaths, default: "skills/rstool/SKILL.md" } },
      additionalProperties: false,
    },
    invoke: async (_tool, { path = "skills/rstool/SKILL.md", ...extra }) => {
      if (Object.keys(extra).length || typeof path !== "string" || !guidePaths.includes(path))
        throw new Error("Choose a guide path listed in get_rstool_guide.");
      const url = new URL(path, import.meta.resolve('@rsconcept/rstool/package.json'));
      const markdown = await readFile(url, 'utf8').catch(() => {
        throw new Error("Guide unavailable in this installation of @rsconcept/rstool.");
      });
      return { path, rstoolVersion: rstoolPackage.version, markdown };
    },
  },
  {
    name: "ensure_session",
    description:
      "Return the current active session, or create one if none exists. Optional initial seed is used only when creating.",
    inputSchema: {
      type: "object",
      properties: {
        initial: {
          type: "object",
          properties: {
            alias: { type: "string" },
            title: { type: "string" },
            comment: { type: "string" },
          },
          additionalProperties: true,
        },
      },
      additionalProperties: false,
    },
    invoke: (tool, args) => tool.ensureSession(args.initial as never),
  },
  {
    name: "create_session",
    description:
      "Create a fresh rstool session and make it current. Hosted HTTP sessions are durable and consume the account quota; inspect get_session_storage_config when available.",
    inputSchema: {
      type: "object",
      properties: {
        initial: {
          type: "object",
          description:
            "Optional partial SessionState seed (alias, title, comment).",
          properties: {
            alias: { type: "string" },
            title: { type: "string" },
            comment: { type: "string" },
          },
          additionalProperties: false,
        },
      },
      additionalProperties: false,
    },
    invoke: (tool, args) => tool.createSession(args.initial as never),
  },
  {
    name: "set_current_session",
    description: "Set the active session by id.",
    inputSchema: {
      type: "object",
      properties: { sessionId },
      required: ["sessionId"],
    },
    invoke: (tool, args) => tool.setCurrentSession(String(args.sessionId)),
  },
  {
    name: "get_current_session",
    description: "Return the current active session, or null if none exists.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    invoke: (tool) => tool.getCurrentSession(),
  },
  {
    name: "apply_schema_patch",
    description:
      "Edit the session schema in dependency order. Default atomic mode rolls back a failed batch. In best_effort inspect failed for rejected drafts. Check summary.diagnostics even on success.",
    inputSchema: {
      type: "object",
      properties: {
        sessionId,
        initial: {
          type: "object",
          properties: {
            alias: { type: "string" },
            title: { type: "string" },
            comment: { type: "string" },
          },
          additionalProperties: true,
        },
        items: { type: "array", items: agentPatchSchema },
        mode: { type: "string", enum: ["atomic", "best_effort"] },
        commitMessage: { type: "string" },
      },
      required: ["items"],
    },
    invoke: (tool, args) =>
      tool.applySchemaPatch(
        omitSessionId(args) as never,
        optionalSessionId(args),
      ),
  },
  {
    name: "get_session_state",
    description:
      "Return session state. detail=summary (default): compact metadata, aliases, diagnostics. detail=full: complete SessionState clone.",
    inputSchema: {
      type: "object",
      properties: {
        sessionId,
        detail: { type: "string", enum: ["summary", "full"] },
      },
    },
    invoke: (tool, args) =>
      tool.getSessionState(
        (args.detail as "summary" | "full" | undefined) ?? "summary",
        optionalSessionId(args),
      ),
  },
  {
    name: "analyze_expression",
    description:
      "Parse and type-check a scratch expression without saving it. Check diagnostics even on success. Records diagnostics only with recordDiagnostics=true.",
    inputSchema: {
      type: "object",
      properties: {
        sessionId,
        expression: { type: "string" },
        cstType,
        recordDiagnostics: { type: "boolean" },
      },
      required: ["expression", "cstType"],
    },
    invoke: (tool, args) =>
      tool.analyzeExpression(
        omitSessionId(args) as never,
        optionalSessionId(args),
      ),
  },
  {
    name: "preview_structure",
    description:
      "Preview Portal's structure tree for a numeric constituentId from get_session_state. Each node reports an existing structural link and matching formal definitions separately. Read-only. Use the current session or pass sessionId.",
    annotations: { readOnlyHint: true, openWorldHint: false },
    inputSchema: {
      type: "object",
      properties: {
        sessionId,
        constituentId: { type: "integer" },
      },
      required: ["constituentId"],
    },
    invoke: (tool, args) =>
      tool.previewStructure({ constituentId: args.constituentId as number }, optionalSessionId(args)),
  },
  {
    name: "list_diagnostics",
    description:
      "List active diagnostics for the session: expression (formula), schema (homonyms, duplicates, metadata), model (interpretation status).",
    inputSchema: {
      type: "object",
      properties: {
        sessionId,
        constituentId: { type: "number" },
        kind: { type: "string", enum: ["expression", "schema", "model"] },
        severity: { type: "string", enum: ["error", "warning"] },
      },
    },
    invoke: (tool, args) => {
      const constituentId = args.constituentId;
      const kind = args.kind;
      const severity = args.severity;
      const filters: {
        constituentId?: number;
        kind?: "expression" | "schema" | "model";
        severity?: "error" | "warning";
      } = {};
      if (typeof constituentId === "number") {
        filters.constituentId = constituentId;
      }
      if (kind === "expression" || kind === "schema" || kind === "model") {
        filters.kind = kind;
      }
      if (severity === "error" || severity === "warning") {
        filters.severity = severity;
      }
      return tool.listDiagnostics(
        Object.keys(filters).length > 0 ? filters : undefined,
        optionalSessionId(args),
      );
    },
  },
  {
    name: "commit_step",
    description:
      "Record a session revision with an optional human-readable message.",
    inputSchema: {
      type: "object",
      properties: {
        sessionId,
        message: { type: "string" },
      },
    },
    invoke: (tool, args) =>
      tool.commitStep(
        args.message as string | undefined,
        optionalSessionId(args),
      ),
  },
  {
    name: "export_session",
    description:
      "Serialize the session to a JSON string suitable for import_data with kind=session.",
    inputSchema: {
      type: "object",
      properties: { sessionId },
    },
    invoke: (tool, args) => tool.exportSession(optionalSessionId(args)),
  },
  {
    name: "export_portal",
    description:
      "Export Portal Load-from-JSON payload. kind=schema|model; format=json (default string) or object.",
    inputSchema: {
      type: "object",
      properties: {
        sessionId,
        kind: { type: "string", enum: ["schema", "model"] },
        format: { type: "string", enum: ["json", "object"] },
      },
      required: ["kind"],
    },
    invoke: (tool, args) =>
      tool.exportPortal(omitSessionId(args) as never, optionalSessionId(args)),
  },
  {
    name: "import_data",
    description:
      "Import and select a session. Use kind=session for export_session, portal-schema for a Portal schema file, portal-details for the schema object from portal_get_details. Empty schemas require explicit kind. Load model values separately.",
    inputSchema: {
      type: "object",
      properties: {
        payload: {
          description:
            "JSON string or parsed object (session export, Portal schema, or rsform details).",
        },
        kind: {
          type: "string",
          enum: ["auto", "session", "portal-schema", "portal-details"],
        },
      },
      required: ["payload"],
    },
    invoke: (tool, args) =>
      tool.importData(args.payload as string | object, args.kind as never),
  },
  {
    name: "set_model_values",
    description:
      "Set and/or clear X/C/S model bindings by numeric constituent ids from get_session_state. For X/C, use an object mapping integer element ids to labels, e.g. {0: \"one\", 1: \"two\"}. For S, use numbers or nested arrays: sets [0,1], tuples [-111,0,1] and sets of tuples [[-111,0,1]]. Derived D/F/P values are computed, never assigned. Pass clear[] for ids to reset.",
    inputSchema: {
      type: "object",
      properties: {
        sessionId,
        set: {
          type: "array",
          items: {
            type: "object",
            properties: {
              target: { type: "number" },
              type: { type: "string" },
              value: {},
            },
            required: ["target", "value"],
          },
        },
        clear: { type: "array", items: { type: "number" } },
      },
    },
    invoke: (tool, args) =>
      tool.setModelValues(
        omitSessionId(args) as never,
        optionalSessionId(args),
      ),
  },
  {
    name: "get_model_state",
    description: "Return the SessionModelState.",
    inputSchema: {
      type: "object",
      properties: { sessionId },
    },
    invoke: (tool, args) => tool.getModelState(optionalSessionId(args)),
  },
  {
    name: "evaluate",
    description:
      `Evaluate exactly one variant: scratch expression + cstType, or stored numeric constituentId from get_session_state. Result.status: ${evaluationStatuses}. Result.statusName names the status. Native values encode sets as arrays, tuples as [-111,...components], sets of tuples as [[-111,0,1]], and booleans as 0/1; success means evaluation completed, not that an axiom is true or input bindings were populated. Check get_model_state before interpreting an empty result.`,
    inputSchema: {
      type: "object",
      properties: {
        sessionId,
        expression: { type: "string" },
        cstType,
        constituentId: { type: "number" },
      },
    },
    invoke: (tool, args) =>
      tool.evaluate(omitSessionId(args) as never, optionalSessionId(args)),
  },
  {
    name: "recalculate_model",
    description: `Recompute every inferrable constituent. Each item returns numeric status: ${evaluationStatuses}. Boolean values use 0/1.`,
    inputSchema: {
      type: "object",
      properties: { sessionId },
    },
    invoke: (tool, args) => tool.recalculateModel(optionalSessionId(args)),
  },
  {
    name: "restore_order",
    description:
      "Restore constituent declaration order: formal topology, semantic clusters when ready, otherwise stable type/kernel ranks.",
    inputSchema: {
      type: "object",
      properties: { sessionId },
    },
    invoke: (tool, args) => tool.restoreOrder(optionalSessionId(args)),
  },
  {
    name: "synthesize",
    description:
      "Merge sourceSessionId into the receiver session by alias. Each original is replaced by substitution. Check aliasMapping and failed after embedding. Use portal_oss_create_synthesis for Portal graph operations when available.",
    inputSchema: {
      type: "object",
      properties: {
        sessionId,
        sourceSessionId: {
          type: "string",
          description: "Session to merge from (must differ from the receiver).",
        },
        items: {
          type: "array",
          items: { type: "string" },
          description:
            "Optional source aliases to import. Omit or empty = import all.",
        },
        substitutions: {
          type: "array",
          items: {
            type: "object",
            properties: {
              original: { type: "string" },
              substitution: { type: "string" },
            },
            required: ["original", "substitution"],
          },
          description:
            "Identification table: each row pairs one source alias with one receiver alias.",
        },
        commitMessage: { type: "string" },
      },
      required: ["sourceSessionId"],
      additionalProperties: true,
    },
    invoke: (tool, args) =>
      tool.synthesize(omitSessionId(args) as never, optionalSessionId(args)),
  },
];
