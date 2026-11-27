import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { ANTIGRAVITY_ACP_HOME } from '../../shared/agent-session/lifecycle/provider-handles/antigravity-session-origin'
import { readAntigravityCredentialFile } from './native-file-credentials'
import { writeCredentialFileAtomic } from '../credentials/integration-credential-file'

/** File-backed agy reads from its ACP directory. Keyring-backed agy shares the OS login. */
export async function copyAgyLoginIntoOrcaHome(
  chatHome: string,
  userHome: string,
  verifiedFileLogin: string | null,
  assertCurrent?: () => void
): Promise<void> {
  const file = join(chatHome, ANTIGRAVITY_ACP_HOME, 'antigravity-oauth-token')
  assertCurrent?.()
  if (verifiedFileLogin === null) {
    await rm(file, { force: true })
    return
  }
  const source = join(userHome, '.gemini', 'antigravity-cli', 'antigravity-oauth-token')
  if ((await readAntigravityCredentialFile(source)) !== verifiedFileLogin) {
    throw new Error('The Antigravity login changed before Chat could start. Try again.')
  }
  assertCurrent?.()
  await writeCredentialFileAtomic(
    file,
    Buffer.from(verifiedFileLogin),
    () => {
      assertCurrent?.()
      return true
    },
    true
  )
}
