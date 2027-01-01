// File operations are injected so migration and failure paths can be tested
// without a Tauri runtime. Never replace the live file before verifying tmp.
export interface BankFiles {
  read(path: string): Promise<string | null>
  write(path: string, value: string): Promise<void>
  rename(from: string, to: string): Promise<void>
}

export const BANK_FILE = 'question-banks.json'
const TEMP = BANK_FILE + '.tmp'
const PREVIOUS = BANK_FILE + '.previous'

export function parseBanks(raw: string): unknown[] {
  const value: unknown = JSON.parse(raw)
  if (!Array.isArray(value)) throw new Error('Invalid bank collection')
  return value
}

export async function readBankFile(files: BankFiles): Promise<unknown[] | null> {
  const raw = await files.read(BANK_FILE)
  // An unreadable or invalid live file must not be treated as an empty store.
  return raw === null ? null : parseBanks(raw)
}

export async function writeBankFile(files: BankFiles, banks: unknown[]): Promise<void> {
  const raw = JSON.stringify(banks)
  const current = await files.read(BANK_FILE)
  if (current !== null) parseBanks(current)
  await files.write(TEMP, raw)
  if (await files.read(TEMP) !== raw) throw new Error('Bank file verification failed')
  // Keep the last valid file even if replacement fails.
  if (current !== null) await files.write(PREVIOUS, current)
  await files.rename(TEMP, BANK_FILE)
}
