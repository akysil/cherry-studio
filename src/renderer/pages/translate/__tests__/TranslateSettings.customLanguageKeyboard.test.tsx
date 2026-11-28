import { MockUsePreferenceUtils } from '@test-mocks/renderer/usePreference'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TRANSLATE_PROMPT } from '@shared/ai/prompts'
import { parsePersistedLangCode } from '@shared/data/preference/preferenceTypes'
import type { TranslateLanguage } from '@shared/data/types/translate'

// Keyboard handling depends on the real Radix popover (portal, Escape dismissal, focus return).
vi.unmock('@cherrystudio/ui')

const mutations = vi.hoisted(() => ({ add: vi.fn(), update: vi.fn(), remove: vi.fn() }))
let mockLanguages: TranslateLanguage[] = []

vi.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: vi.fn() },
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en-us' } })
}))

vi.mock('@renderer/hooks/translate', () => ({
  useLanguages: () => ({ languages: mockLanguages }),
  useTranslateLanguages: () => mutations
}))

vi.mock('@renderer/hooks/useModel', () => ({ useModelById: () => ({ model: undefined }) }))

vi.mock('../components/LanguagePicker', () => ({ default: () => null }))

import { TranslateSettingsPanelContent } from '../TranslateSettings'

const NAME_PLACEHOLDER = 'settings.translate.custom.value.placeholder'

const klingon: TranslateLanguage = {
  value: 'Klingon',
  langCode: parsePersistedLangCode('xk-la'),
  emoji: '🖖',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z'
}

const openAddForm = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'common.add common.language' }))
  return screen.getByPlaceholderText(NAME_PLACEHOLDER)
}

describe('custom language forms keyboard handling', () => {
  beforeEach(() => {
    MockUsePreferenceUtils.resetMocks()
    MockUsePreferenceUtils.setPreferenceValue('feature.translate.model_prompt', TRANSLATE_PROMPT)
    mockLanguages = []
    mutations.add.mockReset().mockResolvedValue(undefined)
    mutations.update.mockReset().mockResolvedValue(undefined)
  })

  afterEach(() => cleanup())

  it('opens the emoji picker with Enter on its trigger instead of submitting the form', async () => {
    const user = userEvent.setup()
    render(<TranslateSettingsPanelContent />)
    await openAddForm(user)

    screen.getByRole('button', { name: '🌐' }).focus()
    await user.keyboard('{Enter}')

    expect(await screen.findByRole('button', { name: '🇯🇵' })).toBeInTheDocument()
    expect(screen.queryByText('settings.translate.custom.error.value.empty')).not.toBeInTheDocument()
  })

  it('selects the focused emoji with Enter and closes the picker', async () => {
    const user = userEvent.setup()
    render(<TranslateSettingsPanelContent />)
    const nameInput = await openAddForm(user)
    await user.type(nameInput, 'Klingon')
    await user.type(screen.getByPlaceholderText('settings.translate.custom.langCode.placeholder'), 'xk-la')

    await user.click(screen.getByRole('button', { name: '🌐' }))
    screen.getByRole('button', { name: '🇯🇵' }).focus()
    await user.keyboard('{Enter}')

    await waitFor(() => expect(screen.queryByRole('button', { name: '🇺🇸' })).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: '🇯🇵' })).toBeInTheDocument()
    expect(mutations.add).not.toHaveBeenCalled()
  })

  it('closes only the picker on Escape, keeping the form and its input', async () => {
    const user = userEvent.setup()
    render(<TranslateSettingsPanelContent />)
    const nameInput = await openAddForm(user)
    await user.type(nameInput, 'Klingon')

    await user.click(screen.getByRole('button', { name: '🌐' }))
    expect(await screen.findByRole('button', { name: '🇯🇵' })).toBeInTheDocument()
    await user.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('button', { name: '🇯🇵' })).not.toBeInTheDocument())
    expect(screen.getByPlaceholderText(NAME_PLACEHOLDER)).toHaveValue('Klingon')
    expect(screen.getByRole('button', { name: '🌐' })).toHaveFocus()
  })

  it('still submits the add form with Enter in a text field', async () => {
    const user = userEvent.setup()
    render(<TranslateSettingsPanelContent />)
    const nameInput = await openAddForm(user)
    await user.type(nameInput, 'Klingon')
    await user.type(screen.getByPlaceholderText('settings.translate.custom.langCode.placeholder'), 'xk-la{Enter}')

    await waitFor(() =>
      expect(mutations.add).toHaveBeenCalledWith({ value: 'Klingon', langCode: 'xk-la', emoji: '🌐' })
    )
  })

  it('cancels the add form with Enter on Cancel and returns focus to Add Language', async () => {
    const user = userEvent.setup()
    render(<TranslateSettingsPanelContent />)
    await openAddForm(user)

    screen.getByRole('button', { name: 'common.cancel' }).focus()
    await user.keyboard('{Enter}')

    expect(screen.queryByPlaceholderText(NAME_PLACEHOLDER)).not.toBeInTheDocument()
    expect(screen.queryByText('settings.translate.custom.error.value.empty')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'common.add common.language' })).toHaveFocus()
  })

  it('returns focus to Add Language when Escape cancels the add form', async () => {
    const user = userEvent.setup()
    render(<TranslateSettingsPanelContent />)
    await openAddForm(user)

    await user.keyboard('{Escape}')

    expect(screen.queryByPlaceholderText(NAME_PLACEHOLDER)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'common.add common.language' })).toHaveFocus()
  })

  it('cancels the edit form with Enter on Cancel without saving and returns focus to Edit', async () => {
    mockLanguages = [klingon]
    const user = userEvent.setup()
    render(<TranslateSettingsPanelContent />)
    await user.click(screen.getByRole('button', { name: 'common.edit' }))

    screen.getByRole('button', { name: 'common.cancel' }).focus()
    await user.keyboard('{Enter}')

    expect(mutations.update).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'common.save' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'common.edit' })).toHaveFocus()
  })

  it('keeps the edit form open when Escape closes its emoji picker', async () => {
    mockLanguages = [klingon]
    const user = userEvent.setup()
    render(<TranslateSettingsPanelContent />)
    await user.click(screen.getByRole('button', { name: 'common.edit' }))

    await user.click(screen.getByRole('button', { name: '🖖' }))
    expect(await screen.findByRole('button', { name: '🇯🇵' })).toBeInTheDocument()
    await user.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('button', { name: '🇯🇵' })).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'common.save' })).toBeInTheDocument()
    expect(mutations.update).not.toHaveBeenCalled()
  })
})
