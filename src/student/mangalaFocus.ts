function focusMangalaElement(element: HTMLElement | null) {
  element?.scrollIntoView({ block: 'center' })
  element?.focus({ preventScroll: true })
}

/** Enter tuşu davet düğmelerinden birini kazara çalıştırmasın. */
export function focusGameNotice() {
  focusMangalaElement(document.getElementById('mangala-notice') ?? document.getElementById('mangala-lobby'))
}

export function focusMangalaLobby() {
  focusMangalaElement(document.getElementById('mangala-lobby'))
}

export function restoreMangalaFocus() {
  const button = document.querySelector<HTMLButtonElement>('#mangala-board-trigger:not(:disabled)')
  if (button) focusMangalaElement(button)
  else focusGameNotice()
}
