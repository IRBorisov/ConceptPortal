'use client';

import { use, useEffect, useMemo, useState } from 'react';
import { useIntl } from 'react-intl';
import { toast } from 'react-toastify';

import { useTx } from '@/i18n';
import { RSEngine, type RSEngineServices } from '@rsconcept/domain/library/rsengine';
import { type Attribution, type Substitution } from '@rsconcept/domain/library/rsform';
import { labelTypeShape } from '@rsconcept/domain/rslang/labels';

import { type UpdateLibraryItemDTO } from '@/features/library';
import {
  type AttributionTargetDTO,
  type CreateConstituentaDTO,
  type CreateConstituentsBatchDTO,
  type InlineSynthesisDTO,
  type MoveConstituentsDTO,
  type RSFormDTO,
  type UpdateConstituentaDTO,
  type UpdateCrucialDTO
} from '@/features/rsform';
import { loadRSForm } from '@/features/rsform/backend/rsform-loader';

import { type SandboxBundle } from '../models/bundle';
import { createStarterSandboxBundle, resolveStarterLocale } from '../models/bundle-starter';
import { sbApi } from '../stores/sandbox-mutations';
import {
  downloadBundle,
  ensureBundleLoaded,
  getBundleLoadPromise,
  importBundleFromJson,
  saveBundle,
  syncBundleCache
} from '../stores/sandbox-repository';

import { BundleContext } from './bundle-context';

type BundleUpdater = SandboxBundle | ((prev: SandboxBundle) => SandboxBundle);

export function SandboxState({ children }: React.PropsWithChildren) {
  const intl = useIntl();
  const tx = useTx();
  const initialBundle = useInitialSandboxBundle();
  const [{ bundle, autosave }, setBundleState] = useState({ bundle: initialBundle, autosave: false });
  const model = bundle.model;

  // Mutations must see preceding writes and return their results before React renders.
  const [{ commitBundle, getBundle }] = useState(() => {
    let current = initialBundle;
    function commitBundle(next: BundleUpdater, mode: 'autosave' | 'manual' = 'autosave') {
      current = typeof next === 'function' ? next(current) : next;
      syncBundleCache(current);
      setBundleState({ bundle: current, autosave: mode === 'autosave' });
    }
    return { commitBundle, getBundle: () => current };
  });

  const schema = loadRSForm(bundle.schema);
  const services = useMemo<RSEngineServices>(
    function createServices() {
      return {
        setCstValue: function setCstValue({ data }) {
          commitBundle(prev => sbApi.applySetCstValue(prev, data));
          return Promise.resolve();
        },
        clearValues: function clearValues({ data }) {
          commitBundle(prev => sbApi.clearModelValues(prev, data.items));
          return Promise.resolve();
        },
        formatStructureType: labelTypeShape
      };
    },
    [commitBundle]
  );

  const [engine] = useState(function createEngine() {
    return new RSEngine(model.id, services, {
      onInvalidSetValue: () => toast.error(tx('tx.rslang.value.edit.fail')),
      onCalculationSuccess: timeSpent => toast.success(tx('tx.rslang.eval.success', { timeSpent }))
    });
  });

  useEffect(
    function syncEngineModelID() {
      // Sandbox imports can replace the backing model id without recreating the editor runtime.
      // eslint-disable-next-line react-hooks/immutability
      engine.modelID = model.id;
      engine.updateServices(services);
      engine.updateNotifications({
        onInvalidSetValue: () => toast.error(tx('tx.rslang.value.edit.fail')),
        onCalculationSuccess: timeSpent => toast.success(tx('tx.rslang.eval.success', { timeSpent }))
      });
    },
    [model.id, engine, services, tx]
  );

  useEffect(
    function syncEngineData() {
      engine.loadData(schema, model);
    },
    [model, engine, schema]
  );

  useEffect(
    function reloadBundleOnMount() {
      let isActive = true;
      const beforeLoad = getBundle();
      void ensureBundleLoaded().then(function applyFreshBundle(fresh) {
        if (!isActive || getBundle() !== beforeLoad) {
          return;
        }
        commitBundle(fresh, 'manual');
      });

      return function cancelReload() {
        isActive = false;
      };
    },
    [commitBundle, getBundle]
  );

  useEffect(
    function persistSandboxBundle() {
      if (!autosave) {
        return;
      }

      let isActive = true;
      void saveBundle(bundle).catch(err => {
        if (!isActive) {
          return;
        }
        console.error(err);
        toast.error(tx('tx.sandbox.bundle.save.local.fail'));
      });

      return function cancelPersist() {
        isActive = false;
      };
    },
    [autosave, bundle, tx]
  );

  async function importBundle(raw: unknown) {
    const next = await importBundleFromJson(raw);
    commitBundle(next, 'manual');
  }

  function updateLibraryItem(data: UpdateLibraryItemDTO) {
    commitBundle(prev => sbApi.updateLibraryItem(prev, data));
  }

  function moveConstituents(data: MoveConstituentsDTO) {
    commitBundle(prev => sbApi.moveConstituents(prev, data));
  }

  function updateCrucial(data: UpdateCrucialDTO) {
    commitBundle(prev => sbApi.updateCrucial(prev, data));
  }

  function patchConstituenta(data: UpdateConstituentaDTO) {
    const next = sbApi.updateConstituenta(getBundle(), data);
    commitBundle(next);
    return Promise.resolve(next.schema);
  }

  function createConstituenta(data: CreateConstituentaDTO) {
    const { bundle, newCst } = sbApi.createConstituenta(getBundle(), data);
    commitBundle(bundle);
    return Promise.resolve({ new_cst: newCst, schema: bundle.schema });
  }

  async function createConstituentsBatch(data: CreateConstituentsBatchDTO, options?: { waitForSave: boolean }) {
    const previous = getBundle();
    const { bundle, newCstList } = sbApi.createConstituentsBatch(previous, data);
    // Keep the update synchronous for subsequent mutations. The relation dialog
    // must await the transaction before it closes and allows a full navigation.
    commitBundle(bundle, options?.waitForSave ? 'manual' : 'autosave');
    if (options?.waitForSave) {
      try {
        await saveBundle(bundle);
      } catch (error) {
        if (getBundle() === bundle) commitBundle(previous);
        throw error;
      }
    }
    return { cst_list: newCstList, schema: bundle.schema };
  }

  function createAttribution(attr: Attribution) {
    commitBundle(prev => sbApi.createAttribution(prev, attr));
  }

  function deleteAttribution(attr: Attribution) {
    commitBundle(prev => sbApi.deleteAttribution(prev, attr));
  }

  function clearAttributions(data: AttributionTargetDTO) {
    commitBundle(prev => sbApi.clearAttributions(prev, data));
  }

  function deleteConstituents(deleted: number[]) {
    commitBundle(prev => sbApi.deleteConstituents(prev, deleted));
  }

  function restoreOrder() {
    commitBundle(prev => sbApi.restoreOrder(prev, schema));
  }

  function resetAliases() {
    commitBundle(prev => sbApi.resetAliases(prev));
  }

  function substituteConstituents(substitutions: Substitution[]) {
    commitBundle(prev => sbApi.substituteConstituents(prev, substitutions));
  }

  function inlineSynthesis(data: InlineSynthesisDTO, source: RSFormDTO) {
    commitBundle(prev => sbApi.inlineSynthesis(prev, data, source));
  }

  return (
    <BundleContext
      value={{
        bundle,
        schema,
        model,
        engine,
        resetBundle: function resetBundle() {
          commitBundle(createStarterSandboxBundle(resolveStarterLocale(intl.locale)));
        },
        importBundle,
        exportBundle: () => downloadBundle(bundle),
        updateLibraryItem,

        moveConstituents,
        updateCrucial,
        patchConstituenta,
        createConstituenta,
        createConstituentsBatch,
        createAttribution,
        deleteAttribution,
        clearAttributions,
        deleteConstituents,
        restoreOrder,
        resetAliases,
        substituteConstituents,
        inlineSynthesis
      }}
    >
      {children}
    </BundleContext>
  );
}

// ======= Internals =======

/** Load the sandbox bundle; always call `use()` so React 19.3 does not see a conditional hook. */
function useInitialSandboxBundle(): SandboxBundle {
  return use(getBundleLoadPromise());
}
