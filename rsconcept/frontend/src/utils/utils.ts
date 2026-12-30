/**
 * Module: Utility functions.
 */

import { toast } from 'react-toastify';
import { type AxiosError, type AxiosHeaderValue, type AxiosResponse, isAxiosError } from 'axios';
import type z from 'zod';

import { globalTx } from '@/i18n';

import { limits, PARAMETER } from './constants';

/** Check if Axios response is html. */
export function isResponseHtml(response?: AxiosResponse) {
  if (!response) {
    return false;
  }
  const header = response.headers['content-type'] as AxiosHeaderValue;
  if (!header) {
    return false;
  }
  if (typeof header === 'number' || typeof header === 'boolean') {
    return false;
  }
  // eslint-disable-next-line @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call
  return header.includes('text/html');
}

/** Extract error message from error object. */
export function extractErrorMessage(error: Error | AxiosError): string {
  if (isAxiosError(error)) {
    const status = error.response?.status;
    if (status === 400 || status === 409) {
      const data: unknown = error.response?.data;
      if (typeof data === 'string' && data.trim()) {
        return data.trim();
      }
      if (data && typeof data === 'object') {
        const record = data as Record<string, unknown>;
        if (typeof record.detail === 'string' && record.detail.trim()) {
          return record.detail.trim();
        }
        const messages = Object.entries(record).flatMap(([key, value]) => formatApiFieldError(key, value));
        if (messages.length > 0) {
          return messages.join('\n');
        }
      }
    }
  }
  return error.message;
}

function formatApiFieldError(key: string, value: unknown): string[] {
  const prefix = key === 'non_field_errors' || key === 'detail' ? '' : `${key}: `;
  if (typeof value === 'string') {
    return [`${prefix}${value}`];
  }
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string').map(message => `${prefix}${message}`);
  }
  return [];
}

/** Convert array of objects to CSV Blob. */
export function convertToCSV(targetObj: readonly object[]): Blob {
  if (!targetObj?.length) {
    return new Blob([], { type: 'text/csv;charset=utf-8;' });
  }
  const separator = ',';
  const keys = Object.keys(targetObj[0]);

  const csvContent =
    keys.join(separator) +
    '\n' +
    (targetObj as Record<string, string | Date | number>[])
      .map(item => {
        return keys
          .map(k => {
            const raw = item[k];
            let cell = raw === null || raw === undefined ? '' : raw;
            cell = cell instanceof Date ? cell.toLocaleString() : cell.toString().replace(/"/g, '""');
            if (typeof raw === 'string') {
              cell = neutralizeCsvFormula(cell);
            }
            if (cell.search(/("|,|\n|\r)/g) >= 0) {
              cell = `"${cell}"`;
            }
            return cell;
          })
          .join(separator);
      })
      .join('\n');

  return new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
}

const CSV_FORMULA_PREFIX = /^[=+\-@\t\r\n]/;

/**
 * Prevent spreadsheet formula injection: user-controlled text starting with `=`, `+`, `-`, `@`,
 * tab, CR or LF is executed by Excel / LibreOffice when the CSV is opened. Prefix with `'` so it is
 * rendered as text. Numbers and dates are not user-typed strings and bypass this.
 * Callers must still quote cells containing CR / LF so the record cannot be split.
 */
export function neutralizeCsvFormula(cell: string): string {
  return CSV_FORMULA_PREFIX.test(cell) ? `'${cell}` : cell;
}

/**
 * Reject files above the shared import limit before reading them into memory.
 * `accept` on the file input only filters the picker; a huge JSON / TRS body can freeze the tab.
 * @throws Error with localized message when the file is too large.
 */
export function assertImportFileSize(file: File): void {
  if (file.size > limits.max_json_import_file_size_bytes) {
    throw new Error(globalTx('tx.general.file.error.maxSize', { maxMb: limits.max_json_import_file_size_mb }));
  }
}

/** Convert object or array to JSON Blob. */
export function convertToJSON(targetObj: unknown): Blob {
  const jsonString = JSON.stringify(targetObj, null, PARAMETER.indentJSON);
  return new Blob([jsonString], { type: 'application/json;charset=utf-8;' });
}

/** Read JSON file and parse it with Zod schema. */
export async function readJsonFile<T>(file: File, schema: z.ZodType<T>): Promise<T> {
  assertImportFileSize(file);
  const payload = JSON.parse(await file.text()) as unknown;
  return schema.parse(payload);
}

/** Generates a QR code for the current page. */
export function generatePageQR(): string {
  const currentRef = window.location.href;
  return currentRef.includes('?') ? currentRef + '&qr' : currentRef + '?qr';
}

/** Copies sharable link to the current page. */
export function sharePage() {
  const currentRef = window.location.href;
  const url = currentRef.includes('?') ? currentRef + '&share' : currentRef + '?share';
  navigator.clipboard
    .writeText(url)
    .then(() => toast.success(globalTx('tx.general.copy.toClipboard.success')))
    .catch(error => {
      toast.error(error instanceof Error ? error.message : globalTx('tx.general.copy.toClipboard.fail'));
      console.error(error);
    });
}

/** Show error message about not implemented function. */
export function notImplemented() {
  toast.error(globalTx('tx.shell.notImplemented'));
  console.error('Not implemented');
}

/** Wrap event handler to prevent default and stop propagation. */
export function withPreventDefault<T extends React.SyntheticEvent>(handler: (event: T) => void) {
  return (event: T) => {
    event.preventDefault();
    event.stopPropagation();
    handler(event);
  };
}

/** Interface for keyboard event-like objects. */
export interface KeyboardEventLike {
  key: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
}

/** Returns true for plain text input keystrokes that should not trigger parent hotkeys. */
export function isPlainTextKey(event: KeyboardEventLike): boolean {
  if (event.altKey || event.ctrlKey || event.metaKey) {
    return false;
  }
  return event.key.length === 1 || event.key === 'Shift';
}

/** Utility to detect iOS/iPadOS. */
export function isIOS(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  return (
    /iPad|iPhone|iPod/i.test(navigator.userAgent) ||
    (navigator.userAgent.includes('Macintosh') && 'ontouchend' in document)
  );
}

/** Utility to detect Mac device. */
export function isMac(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  return /Macintosh|MacIntel|MacPPC|Mac68K|Mac OS/i.test(navigator.userAgent);
}

/** Convert data URL to Blob. */
export function dataUrlToBlob(dataUrl: string): Blob {
  const arr = dataUrl.split(',');
  const mimeMatch = /:(.*?);/.exec(arr[0]);
  const mime = mimeMatch ? mimeMatch[1] : '';
  const binary = atob(arr[1]);
  let n = binary.length;
  const u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = binary.charCodeAt(n);
  }
  return new Blob([u8arr], { type: mime });
}
