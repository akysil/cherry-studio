import { MockUsePreferenceUtils } from '@test-mocks/renderer/usePreference'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n from '@renderer/i18n/resolver'
import { TRANSLATE_PROMPT } from '@shared/ai/prompts'
import { parsePersistedLangCode } from '@shared/data/preference/preferenceTypes'
import type { TranslateLanguage } from '@shared/data/types/translate'

// Keyboard handling depends on the real side panel (Escape dismissal) and Radix popover (portal, focus return).
vi.unmock('@cherrystudio/ui')

const mutations = vi.hoisted(() => ({ add: vi.fn(), update: vi.fn(), remove: vi.fn() }))
let mockLanguages: TranslateLanguage[] = []

vi.mock('@renderer/hooks/translate', () => ({
  useLanguages: () => ({ languages: mockLanguages }),
  useTranslateLanguages: () => mutations
}))

vi.mock('@renderer/hooks/useModel', () => ({ useModelById: () => ({ model: undefined }) }))

vi.mock('../components/LanguagePicker', () => ({ default: () => null }))

import TranslateSettings from '../TranslateSettings'

const klingon: TranslateLanguage = {
  value: 'Klingon',
  langCode: parsePersistedLangCode('xk-la'),
  emoji: '🖖',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z'
}

const onClose = vi.fn()
const nameInput = () => screen.getByRole('textbox', { name: 'Language name' })
const codeInput = () => screen.getByRole('textbox', { name: 'Language code' })
const addLanguageButton = () => screen.getByRole('button', { name: 'Add Language' })
const pickerOption = (emoji: string) => screen.queryByRole('button', { name: emoji })

const renderPanel = () => {
  const user = userEvent.setup()
  render(<TranslateSettings visible onClose={onClose} />)
  return user
}

const openAddForm = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(addLanguageButton())
  await waitFor(() => expect(nameInput()).toHaveFocus())
}

const openEditForm = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'Edit' }))
  await waitFor(() => expect(nameInput()).toHaveFocus())
}

let previousLanguage: string

beforeAll(async () => {
  previousLanguage = i18n.language
  await i18n.changeLanguage('en-US')
})

afterAll(async () => {
  await i18n.changeLanguage(previousLanguage)
})

beforeEach(() => {
  MockUsePreferenceUtils.resetMocks()
  MockUsePreferenceUtils.setPreferenceValue('feature.translate.model_prompt', TRANSLATE_PROMPT)
  mockLanguages = []
  onClose.mockReset()
  mutations.add.mockReset().mockResolvedValue(undefined)
  mutations.update.mockReset().mockResolvedValue(undefined)
})

afterEach(() => cleanup())

describe('Add Language form keyboard handling in the Translate settings panel', () => {
  it('opens the emoji picker with Enter on its trigger instead of submitting the form', async () => {
    const user = renderPanel()
    await openAddForm(user)

    screen.getByRole('button', { name: '🌐' }).focus()
    await user.keyboard('{Enter}')

    expect(await screen.findByRole('button', { name: '🇯🇵' })).toBeInTheDocument()
    expect(screen.queryByText('Language name cannot be empty')).not.toBeInTheDocument()
  })

  it('selects the focused emoji with Enter and closes the picker without adding', async () => {
    const user = renderPanel()
    await openAddForm(user)
    await user.type(nameInput(), 'Klingon')
    await user.type(codeInput(), 'xk-la')

    await user.click(screen.getByRole('button', { name: '🌐' }))
    screen.getByRole('button', { name: '🇯🇵' }).focus()
    await user.keyboard('{Enter}')

    await waitFor(() => expect(pickerOption('🇺🇸')).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: '🇯🇵' })).toBeInTheDocument()
    expect(mutations.add).not.toHaveBeenCalled()
  })

  it('closes only the picker on Escape, keeping the panel, the form and its input', async () => {
    const user = renderPanel()
    await openAddForm(user)
    await user.type(nameInput(), 'Klingon')

    await user.click(screen.getByRole('button', { name: '🌐' }))
    expect(await screen.findByRole('button', { name: '🇯🇵' })).toBeInTheDocument()
    await user.keyboard('{Escape}')

    await waitFor(() => expect(pickerOption('🇯🇵')).not.toBeInTheDocument())
    expect(nameInput()).toHaveValue('Klingon')
    await waitFor(() => expect(screen.getByRole('button', { name: '🌐' })).toHaveFocus())
    expect(onClose).not.toHaveBeenCalled()
  })

  it('still submits with Enter in a text field', async () => {
    const user = renderPanel()
    await openAddForm(user)
    await user.type(nameInput(), 'Klingon')
    await user.type(codeInput(), 'xk-la{Enter}')

    await waitFor(() =>
      expect(mutations.add).toHaveBeenCalledWith({ value: 'Klingon', langCode: 'xk-la', emoji: '🌐' })
    )
  })

  it('cancels with Enter on Cancel and returns focus to Add Language', async () => {
    const user = renderPanel()
    await openAddForm(user)

    screen.getByRole('button', { name: 'Cancel' }).focus()
    await user.keyboard('{Enter}')

    expect(screen.queryByRole('textbox', { name: 'Language name' })).not.toBeInTheDocument()
    expect(screen.queryByText('Language name cannot be empty')).not.toBeInTheDocument()
    expect(addLanguageButton()).toHaveFocus()
  })

  it('cancels on Escape in a text field without closing the panel and returns focus to Add Language', async () => {
    const user = renderPanel()
    await openAddForm(user)

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('textbox', { name: 'Language name' })).not.toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    expect(addLanguageButton()).toHaveFocus()
  })
})

describe('custom language edit form keyboard handling in the Translate settings panel', () => {
  beforeEach(() => {
    mockLanguages = [klingon]
  })

  it('cancels with Enter on Cancel without saving and returns focus to Edit', async () => {
    const user = renderPanel()
    await openEditForm(user)

    screen.getByRole('button', { name: 'Cancel' }).focus()
    await user.keyboard('{Enter}')

    expect(mutations.update).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit' })).toHaveFocus()
  })

  it('cancels on Escape in a text field without saving or closing the panel and returns focus to Edit', async () => {
    const user = renderPanel()
    await openEditForm(user)
    await user.clear(nameInput())
    await user.type(nameInput(), 'Klingon Prime')

    await user.keyboard('{Escape}')

    expect(mutations.update).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByText('Klingon')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit' })).toHaveFocus()
  })

  it('closes only the picker on Escape, keeping the edit form, its draft and the panel', async () => {
    const user = renderPanel()
    await openEditForm(user)
    await user.clear(nameInput())
    await user.type(nameInput(), 'Klingon Prime')

    await user.click(screen.getByRole('button', { name: '🖖' }))
    expect(await screen.findByRole('button', { name: '🇯🇵' })).toBeInTheDocument()
    await user.keyboard('{Escape}')

    await waitFor(() => expect(pickerOption('🇯🇵')).not.toBeInTheDocument())
    expect(nameInput()).toHaveValue('Klingon Prime')
    await waitFor(() => expect(screen.getByRole('button', { name: '🖖' })).toHaveFocus())
    expect(mutations.update).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('still saves with Enter in the name field', async () => {
    const user = renderPanel()
    await openEditForm(user)
    await user.clear(nameInput())
    await user.type(nameInput(), 'Klingon Prime{Enter}')

    await waitFor(() => expect(mutations.update).toHaveBeenCalledWith('xk-la', { value: 'Klingon Prime', emoji: '🖖' }))
  })
})
