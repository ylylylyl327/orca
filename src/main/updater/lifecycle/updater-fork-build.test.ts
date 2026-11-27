import { expect, it, vi } from 'vitest'
import { UpdaterSetup } from './updater-setup'

vi.mock('electron', () => ({
  app: { isPackaged: true, getVersion: () => '1.4.299-fork.1' }
}))

vi.mock('../electron-updater-loader', () => ({
  loadElectronAutoUpdater: () => {
    throw new Error('A fork build must never start electron-updater')
  }
}))

it('keeps the official desktop update feed unreachable on packaged Windows fork builds', async () => {
  vi.spyOn(process, 'platform', 'get').mockReturnValue('win32')
  try {
    const updater = new UpdaterSetup()
    updater.setupAutoUpdater(null)
    updater.checkForUpdates()
    updater.checkForUpdatesFromMenu({ channel: 'stable', targetTag: 'v1.4.400' })
    expect(updater.getUpdateStatus()).toEqual({ state: 'not-available', userInitiated: true })
    await expect(updater.listAvailableReleaseBuilds('stable')).resolves.toEqual([])
  } finally {
    vi.restoreAllMocks()
  }
})
