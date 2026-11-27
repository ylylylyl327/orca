import type {
  AntigravityCredentialIdentity,
  AntigravityNativeCredential
} from './native-credential-codec'
import type { StoredAntigravityAccount } from './native-account-store'

type LookupIdentity = (accessToken: string) => Promise<AntigravityCredentialIdentity>

/** Google's userinfo identifies a login agy wrote without an id_token. */
export class AntigravityRewrittenLoginIdentity {
  // One lookup per access token.
  private last: {
    accessToken: string
    identity: Promise<AntigravityCredentialIdentity | null>
  } | null = null

  constructor(private readonly lookup: () => LookupIdentity) {}

  async identify(
    current: AntigravityNativeCredential | null,
    accounts: readonly StoredAntigravityAccount[],
    matches: (account: StoredAntigravityAccount, current: AntigravityNativeCredential) => boolean,
    includeUnsaved = false
  ): Promise<AntigravityNativeCredential | null> {
    if (
      !current ||
      current.identity?.email ||
      (!includeUnsaved && !accounts.some((account) => account.subject)) ||
      accounts.some((account) => (account.email || !includeUnsaved) && matches(account, current))
    ) {
      return current
    }
    if (this.last?.accessToken !== current.accessToken) {
      this.last = {
        accessToken: current.accessToken,
        identity: this.lookup()(current.accessToken).catch(() => null)
      }
    }
    const identity = await this.last.identity
    return identity && (!current.identity || current.identity.subject === identity.subject)
      ? { ...current, identity }
      : current
  }
}
