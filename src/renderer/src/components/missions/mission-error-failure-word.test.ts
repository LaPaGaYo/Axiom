import { expect, it } from 'vitest'
import { AxiomRpcError } from '@/lib/axiom-rpc-call'
import { missionErrorText } from './mission-error-text'

const reason = 'The remote target could not be fetched; check remote access and retry.'

it('a remote fetch refusal ends with its failure word in brackets', () => {
  expect(
    missionErrorText(
      new AxiomRpcError('target_remote_unavailable', 'target_remote_unavailable', {
        reason,
        failure: 'authentication'
      })
    )
  ).toBe(`target_remote_unavailable: ${reason} (authentication)`)
})

it('a failure that is not one plain word leaves the text unchanged', () => {
  for (const failure of [
    undefined,
    null,
    3,
    '',
    'two words',
    'Uppercase',
    'word-join',
    'word1',
    'a'.repeat(41),
    'word\n',
    ['word']
  ]) {
    expect(missionErrorText(new AxiomRpcError('refused', 'refused', { reason, failure }))).toBe(
      `refused: ${reason}`
    )
  }
})

it('the failure word does not depend on the refusal code', () => {
  for (const failure of ['reference_lock', 'unknown', 'a'.repeat(40)]) {
    expect(
      missionErrorText(new AxiomRpcError('another_refusal', 'Explicit detail', { failure }))
    ).toBe(`another_refusal: Explicit detail (${failure})`)
    expect(
      missionErrorText(
        new AxiomRpcError('another_refusal', 'another_refusal', {
          errors: [{ message: 'First' }, { message: 'Second' }],
          failure
        })
      )
    ).toBe(`another_refusal: First Second (${failure})`)
  }
})
