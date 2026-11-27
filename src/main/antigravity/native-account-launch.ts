import { credentialFileExists } from '../credentials/credential-file-io'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { recognizeAgentProcessFromCommandLine } from '../../shared/agent-status/process/agent-process-recognition'
import { antigravityUsesFileStoreAsync } from './native-file-credentials'
import {
  isAntigravityWindowsFileHost,
  getAntigravityWindowsHome
} from './native-windows-credentials'
import { createEncryptedAntigravityAccountStore } from './native-account-store'
import { getAntigravityAccountService, getAntigravityAccountVaultPath } from './native-account-host'
import { envValue } from './antigravity-chat-credential'
import type { AntigravityNativeCredential } from './native-credential-codec'

type GoogleChatOptions = { hostHome?: boolean; requireSelection?: boolean }

function nativeHome(env: NodeJS.ProcessEnv): string {
  return process.platform === 'win32'
    ? getAntigravityWindowsHome(env)
    : (env.HOME ?? getAppEnvironment().getPath('home'))
}

export async function antigravityLaunchUsesHostAccount(env: NodeJS.ProcessEnv): Promise<boolean> {
  if (process.platform === 'win32') {
    return (
      resolve(nativeHome(env)).toLowerCase() === resolve(nativeHome(process.env)).toLowerCase() &&
      isAntigravityWindowsFileHost(env) === isAntigravityWindowsFileHost(process.env)
    )
  }
  return (
    resolve(nativeHome(env)) === resolve(getAppEnvironment().getPath('home')) &&
    (await antigravityUsesFileStoreAsync(env)) ===
      (await antigravityUsesFileStoreAsync(process.env))
  )
}

function antigravityLaunchHasAccountOverride(env: NodeJS.ProcessEnv): boolean {
  return Object.entries(env).some(
    ([key, value]) =>
      Boolean(value) &&
      /^(?:AGY_ACCOUNT|AGY_ADC_AUTH|AGY_LLM_GATEWAY_.*|AGY_ACP_.*)$/.test(
        process.platform === 'win32' ? key.toUpperCase() : key
      )
  )
}

export async function antigravityGoogleChatAccountOverridden(
  env: NodeJS.ProcessEnv
): Promise<boolean> {
  return antigravityLaunchHasAccountOverride(env) || (await agySettingsOverrideGoogle(env))
}

export async function prepareAntigravityGoogleChat(
  env: Readonly<Record<string, string>>,
  options: GoogleChatOptions = {}
) {
  if (!(await antigravityLaunchUsesHostAccount(env))) {
    throw new Error(
      'This Antigravity Chat uses a different credential store from Settings → Accounts.'
    )
  }
  const gateway = options.hostHome && Boolean(envValue(env, 'AGY_LLM_GATEWAY_URL')?.trim())
  const overrides = options.hostHome
    ? await antigravityGoogleChatAccountOverridden(env)
    : antigravityLaunchHasAccountOverride(env)
  const credential = await (
    await getAntigravityAccountService({ runtime: 'host' })
  ).prepareForLaunch({
    requireLogin: !gateway,
    requireSelection: options.requireSelection,
    externalAuth: overrides,
    resolveIdentity: true
  })
  return overrides ? null : credential
}

async function agySettingsOverrideGoogle(env: NodeJS.ProcessEnv): Promise<boolean> {
  const settings = await readFile(
    join(nativeHome(env), '.gemini', 'antigravity-cli', 'settings.json'),
    'utf8'
  ).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') {
      return '{}'
    }
    throw error
  })
  try {
    const { modelProvider, auth } = JSON.parse(settings) ?? {}
    return (
      modelProvider === 'gemini' ||
      auth?.type === 'gemini-api-key' ||
      auth?.type === 'agent-platform'
    )
  } catch {
    throw new Error(
      'agy sign-in settings could not be read. Check Antigravity CLI settings and try again.'
    )
  }
}

function googleGrant(credential: AntigravityNativeCredential): string {
  return createHash('sha256')
    .update(credential.refreshToken ?? credential.contents)
    .digest('hex')
}

export function verifyAntigravityGoogleChatBeforeTurn(
  env: Readonly<Record<string, string>>,
  options: GoogleChatOptions,
  launched: AntigravityNativeCredential | null
): (() => Promise<void>) | undefined {
  if (!launched) {
    return undefined
  }
  const { authMethod, identity, storage } = launched
  const grant = googleGrant(launched)
  return async () => {
    const current = await prepareAntigravityGoogleChat(env, options)
    const subject = current?.identity?.subject
    if (
      !current ||
      current.authMethod !== authMethod ||
      current.storage !== storage ||
      (subject && identity ? subject !== identity.subject : googleGrant(current) !== grant)
    ) {
      throw new Error(
        'The Google account changed after this chat started. Reselect the account in Settings → Accounts → Antigravity to restart the chat.'
      )
    }
  }
}

export async function prepareAntigravityAccountForLaunch(args: {
  launchAgent?: string
  command?: string
  connectionId?: string | null
  isWsl?: boolean
  env?: NodeJS.ProcessEnv
  envIsComplete?: boolean
  envToDelete?: readonly string[]
}): Promise<void> {
  const agent =
    args.launchAgent ??
    (args.command ? recognizeAgentProcessFromCommandLine(args.command)?.agent : null)
  // Client snapshots never select accounts for a relay or a client-selected distro.
  if (agent !== 'antigravity' || args.connectionId || args.isWsl) {
    return
  }
  const path = getAntigravityAccountVaultPath()
  if (!(await credentialFileExists(path))) {
    return
  }
  if (!(await createEncryptedAntigravityAccountStore(path).read()).selectedAccountId) {
    return
  }
  const env = args.envIsComplete ? { ...args.env } : { ...process.env, ...args.env }
  for (const key of args.envToDelete ?? []) {
    delete env[key]
  }
  if (!(await antigravityLaunchUsesHostAccount(env))) {
    throw new Error(
      'This agy launch uses a different credential authority from the selected Antigravity account.'
    )
  }
  await (
    await getAntigravityAccountService({ runtime: 'host' })
  ).prepareForLaunch({
    externalAuth: await antigravityGoogleChatAccountOverridden(env)
  })
}
