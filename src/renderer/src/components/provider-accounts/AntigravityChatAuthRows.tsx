import { AlertCircle } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import type { AntigravityAccountState } from '../../../../shared/agent-accounts/antigravity/antigravity-account-types'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { AntigravityChatAuthForm } from './AntigravityChatAuthForm'

/** Settings rows for how a host's chats sign in: the method and its key or project. agy's Google
 *  login, which a Google method uses, is in the account rows below them. */
export function AntigravityChatAuthRows(props: {
  owner: RuntimeClientTarget
  accounts?: AntigravityAccountState | null
  /** After the sign-in method saves, which moves new chats between agy's home and Orca's. */
  onSaved?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const { accounts } = props
  const changed =
    accounts?.selectedAccountId && accounts.activeAccountId !== accounts.selectedAccountId
  const identity =
    accounts?.currentAccount?.email ??
    (accounts?.activeAccountId
      ? t('accounts.antigravity.shortAccountLabel', 'Account {{id}}', {
          id: accounts.activeAccountId.slice(0, 8)
        })
      : null)
  return (
    <AntigravityChatAuthForm
      owner={props.owner}
      disabled={false}
      onSignIn={() => {}}
      heading={null}
      onSaved={props.onSaved}
      fieldsRow={(fields) => (
        <div data-settings-row="" className="py-3">
          {fields}
        </div>
      )}
    >
      {(auth) => (
        <>
          {(auth.pickedMethod === 'oauth-personal' || auth.pickedMethod === 'oauth-business') &&
          accounts ? (
            <div
              data-settings-row=""
              className="flex items-center justify-between gap-4 py-3 text-sm"
            >
              <span>{t('accounts.antigravity.chatGoogleAccount', 'Google account for Chat')}</span>
              <span className="truncate text-muted-foreground">
                {changed
                  ? t('accounts.antigravity.chatAccountChanged', 'Account changed')
                  : (identity ??
                    (accounts.currentAccount
                      ? t('accounts.antigravity.identityUnavailable', 'Identity unavailable')
                      : t('accounts.antigravity.notSignedIn', 'Not signed in')))}
              </span>
            </div>
          ) : null}
          {auth.alert ? (
            <div data-settings-row="" className="py-3">
              <span role="alert" className="flex items-center gap-1.5 text-xs text-destructive">
                <AlertCircle className="size-3.5 shrink-0" />
                {auth.alert}
              </span>
            </div>
          ) : null}
        </>
      )}
    </AntigravityChatAuthForm>
  )
}
