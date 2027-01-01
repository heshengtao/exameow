import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BANK_FILE, parseBanks, readBankFile, writeBankFile, type BankFiles } from '../src/utils/bankFileStore.ts'

function memoryFiles() {
  const contents = new Map<string, string>()
  const files: BankFiles = {
    async read(path) { return contents.get(path) ?? null },
    async write(path, value) { contents.set(path, value) },
    async rename(from, to) {
      const value = contents.get(from)
      if (value === undefined) throw new Error('Missing source')
      contents.set(to, value)
      contents.delete(from)
    },
  }
  return { files, contents }
}

test('first write and subsequent writes retain the last valid snapshot', async () => {
  const { files, contents } = memoryFiles()
  assert.equal(await readBankFile(files), null)
  await writeBankFile(files, [{ id: 'one', questions: [] }])
  await writeBankFile(files, [{ id: 'two', questions: [] }])
  assert.deepEqual(await readBankFile(files), [{ id: 'two', questions: [] }])
  assert.deepEqual(parseBanks(contents.get(BANK_FILE + '.previous')!), [{ id: 'one', questions: [] }])
})

test('failed verification never replaces the live file', async () => {
  const { files, contents } = memoryFiles()
  await writeBankFile(files, ['old'])
  const write = files.write
  files.write = async (path, value) => write(path, path.endsWith('.tmp') ? 'broken' : value)
  await assert.rejects(writeBankFile(files, ['new']), /verification/)
  assert.deepEqual(parseBanks(contents.get(BANK_FILE)!), ['old'])
})

test('failed rename preserves the live file and backup', async () => {
  const { files, contents } = memoryFiles()
  await writeBankFile(files, ['old'])
  files.rename = async () => { throw new Error('disk error') }
  await assert.rejects(writeBankFile(files, ['new']), /disk error/)
  assert.deepEqual(parseBanks(contents.get(BANK_FILE)!), ['old'])
  assert.deepEqual(parseBanks(contents.get(BANK_FILE + '.previous')!), ['old'])
})

test('corrupt live data is never overwritten', async () => {
  const { files, contents } = memoryFiles()
  contents.set(BANK_FILE, '{broken')
  await assert.rejects(readBankFile(files))
  await assert.rejects(writeBankFile(files, ['new']))
  assert.equal(contents.get(BANK_FILE), '{broken')
})
