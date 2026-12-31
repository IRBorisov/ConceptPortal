import { globalTx } from '@/i18n';

import { type Property } from './answers';

export function interpretation(property: Property, yes: boolean, a: string, b: string) {
  const values = { a, b };
  switch (property) {
    case 'one':
      return yes ? globalTx('tx.link.oneYes', values) : globalTx('tx.link.oneNo', values);
    case 'full':
      return yes ? globalTx('tx.link.fullYes', values) : globalTx('tx.link.fullNo', values);
    case 'apart':
      return yes ? globalTx('tx.link.apartYes', values) : globalTx('tx.link.apartNo', values);
    case 'equal':
      return yes ? globalTx('tx.link.equalYes', values) : globalTx('tx.link.equalNo', values);
    case 'subset':
      return yes ? globalTx('tx.link.subsetYes', values) : globalTx('tx.link.subsetNo', values);
    case 'overlap':
      return yes ? globalTx('tx.link.overlapYes', values) : globalTx('tx.link.overlapNo', values);
  }
}
