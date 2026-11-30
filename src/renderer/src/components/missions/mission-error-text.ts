import { z } from 'zod'
import { AxiomRpcError } from '@/lib/axiom-rpc-call'

const RefusalDetail = z.object({
  errors: z.array(z.unknown()).catch([]),
  reason: z.string().optional().catch(undefined),
  failure: z
    .string()
    .regex(/^[a-z_]{1,40}$/)
    .optional()
    .catch(undefined)
})
const RefusalMessage = z.object({ message: z.string() })

export function missionErrorText(failure: unknown): string {
  if (!(failure instanceof AxiomRpcError)) {
    return String(failure)
  }
  let detail = failure.message
  const parsed = RefusalDetail.safeParse(failure.data)
  if (detail === failure.code) {
    if (parsed.success) {
      const messages = parsed.data.errors.flatMap((error) => {
        const entry = RefusalMessage.safeParse(error)
        return entry.success ? [entry.data.message] : []
      })
      detail = messages.length ? [...new Set(messages)].join(' ') : (parsed.data.reason ?? detail)
    }
  }
  const word = parsed.success ? parsed.data.failure : undefined
  return `${failure.code}: ${detail}${word ? ` (${word})` : ''}`
}
