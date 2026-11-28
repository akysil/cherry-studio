// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { ScrollArea } from '../scroll-area'

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})

afterEach(() => {
  cleanup()
})

describe('ScrollArea', () => {
  // Radix writes an inline `position: relative` on the root, which beats any positioning class (#25772).
  it('lets a positioning class on the root take effect', () => {
    render(
      <ScrollArea data-testid="root" className="absolute top-full">
        content
      </ScrollArea>
    )

    const root = screen.getByTestId('root')

    expect(root.style.position).toBe('')
    expect(root).toHaveClass('absolute')
  })

  it('still honors an explicit inline position', () => {
    render(
      <ScrollArea data-testid="root" style={{ position: 'fixed' }}>
        content
      </ScrollArea>
    )

    expect(screen.getByTestId('root').style.position).toBe('fixed')
  })
})
