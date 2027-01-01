import { createContext, use } from 'react';

import {
  type Attribution,
  type RSEngine,
  type RSForm,
  type RSModel,
  type Substitution
} from '@rsconcept/domain/library';

import { type UpdateLibraryItemDTO } from '@/features/library';
import {
  type AttributionTargetDTO,
  type ConstituentaCreatedResponse,
  type ConstituentsCreatedResponse,
  type CreateConstituentaDTO,
  type CreateConstituentsBatchDTO,
  type InlineSynthesisDTO,
  type MoveConstituentsDTO,
  type RSFormDTO,
  type UpdateConstituentaDTO,
  type UpdateCrucialDTO
} from '@/features/rsform';

import { type SandboxBundle } from '../models/bundle';

interface IBundleContext {
  bundle: SandboxBundle;
  schema: RSForm;
  model: RSModel;
  engine: RSEngine;
  resetBundle: () => void;
  importBundle: (raw: unknown) => Promise<void>;
  exportBundle: () => void;

  updateLibraryItem: (data: UpdateLibraryItemDTO) => void;

  moveConstituents: (data: MoveConstituentsDTO) => void;
  updateCrucial: (data: UpdateCrucialDTO) => void;
  patchConstituenta: (data: UpdateConstituentaDTO) => Promise<RSFormDTO>;
  createConstituenta: (data: CreateConstituentaDTO) => Promise<ConstituentaCreatedResponse>;
  createConstituentsBatch: (
    data: CreateConstituentsBatchDTO,
    options?: { waitForSave: boolean }
  ) => Promise<ConstituentsCreatedResponse>;
  createAttribution: (attr: Attribution) => void;
  deleteAttribution: (attr: Attribution) => void;
  clearAttributions: (data: AttributionTargetDTO) => void;
  deleteConstituents: (deleted: number[]) => void;
  restoreOrder: () => void;
  resetAliases: () => void;
  substituteConstituents: (substitutions: Substitution[]) => void;
  inlineSynthesis: (data: InlineSynthesisDTO, source: RSFormDTO) => void;
}

export const BundleContext = createContext<IBundleContext | null>(null);

export function useSandboxBundle(): IBundleContext {
  const context = use(BundleContext);
  if (context === null) {
    throw new Error('useSandboxBundle has to be used within <BundleContext>');
  }
  return context;
}
