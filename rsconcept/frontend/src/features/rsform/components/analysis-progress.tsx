import { useEffect, useState } from 'react';

import { useTx } from '@/i18n';

interface Progress {
  done: number;
  total: number;
  connectivity?: boolean;
}

/** Give the browser time to paint and process cancellation between batches of graph work. */
export function useAnalysis<Input, Result>(
  input: Input | null,
  calculate: (input: Input) => Generator<Progress | void, Result>
) {
  const [state, setState] = useState<{ input: Input; result?: Result; progress?: Progress } | null>(null);
  useEffect(
    function runAnalysis() {
      if (!input) return;
      const source = input;
      const steps = calculate(input);
      let timer: ReturnType<typeof setTimeout>;
      let progress: Progress | undefined;
      function advance() {
        const deadline = performance.now() + 10;
        do {
          const step = steps.next();
          if (step.done) {
            setState({ input: source, result: step.value });
            return;
          }
          if (step.value) progress = step.value;
        } while (performance.now() < deadline);
        setState({ input: source, progress });
        timer = setTimeout(advance, 0);
      }
      timer = setTimeout(advance, 0);
      return () => clearTimeout(timer);
    },
    [input, calculate]
  );
  return state?.input === input ? state : null;
}

export function AnalysisProgress({
  cancelled,
  loading,
  progress,
  onCancel,
  onRestart
}: {
  cancelled: boolean;
  loading?: Progress;
  progress?: Progress;
  onCancel: () => void;
  onRestart: () => void;
}) {
  const tx = useTx();
  return (
    <div className='p-4 text-sm space-y-2'>
      <p role='status'>
        {cancelled
          ? tx('tx.placement.cancelled')
          : loading
            ? tx('tx.placement.progress', { ...loading })
            : progress
              ? tx(progress.connectivity ? 'tx.placement.checkingConnectivity' : 'tx.placement.calculating', {
                  done: progress.done,
                  total: progress.total
                })
              : tx('tx.placement.running')}
      </p>
      <button
        type='button'
        className='focus-outline text-primary hover:underline'
        onClick={cancelled ? onRestart : onCancel}
      >
        {cancelled ? tx('tx.placement.restart') : tx('tx.general.cancel')}
      </button>
    </div>
  );
}
