'use client';

import { createContext, use } from 'react';

import { type Constituenta, type CstType, type RSForm } from '@rsconcept/domain/library';

import { type UnsavedSaveHandler } from '@/app';

import {
  type ConstituentaCreatedResponse,
  type CreateConstituentaDTO,
  type CreateConstituentsBatchDTO,
  type RSFormDTO,
  type UpdateConstituentaDTO
} from '../../backend/types';

interface ISchemaEditContext {
  schema: RSForm;
  selectedCst: number[];
  selectedEdges: string[];
  focusCst: Constituenta | null;
  activeCst: Constituenta | null;
  pendingActiveID: number | null;
  activeVersion?: number;

  isOwned: boolean;
  isArchive: boolean;
  isMutable: boolean;
  isContentEditable: boolean;
  canDeleteSelected: boolean;
  isProcessing: boolean;

  setFocus: (newValue: Constituenta | null) => void;
  clearPendingActiveID: () => void;
  setSelectedCst: React.Dispatch<React.SetStateAction<number[]>>;
  setSelectedEdges: React.Dispatch<React.SetStateAction<string[]>>;
  selectCst: (target: number) => void;
  deselectCst: (target: number) => void;
  toggleSelectCst: (target: number) => void;
  deselectAll: () => void;

  deleteSchema: () => void;

  moveUp: () => void;
  moveDown: () => void;
  moveAfter: (afterID: number | null, selected?: number[]) => void;
  toggleCrucial: () => void;
  toggleValueClass: () => void;
  createCst: (type?: CstType, definition?: string) => Promise<number>;
  createCstFromData: (data: CreateConstituentaDTO) => Promise<ConstituentaCreatedResponse>;
  cloneCst: (options?: { insertAfter?: number | null; cstIDs?: number[] }) => Promise<number>;
  patchConstituenta: (data: UpdateConstituentaDTO) => Promise<RSFormDTO>;
  addAttribution: (containerID: number, attributeID: number) => void;
  removeAttribution: (attribute: Constituenta) => void;
  clearAttributions: () => void;

  openTermEditor: (onSave?: UnsavedSaveHandler) => void;
  promptCreateCst: (type?: CstType, definition?: string) => Promise<number | null>;
  promptRename: () => void;
  gotoPredecessor: (target: number, newTab?: boolean) => void;
  promptDeleteSelected: () => void;
  createRelation: (data: CreateConstituentsBatchDTO) => Promise<void>;
  promptTemplate: () => void;
}

export const SchemaEditContext = createContext<ISchemaEditContext | null>(null);
export const useSchemaEdit = () => {
  const context = use(SchemaEditContext);
  if (context === null) {
    throw new Error('useSchemaEdit has to be used within <SchemaEditState>');
  }
  return context;
};
