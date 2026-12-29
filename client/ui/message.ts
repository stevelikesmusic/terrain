/** Shows a message over the game. Returns a function that takes it away. */
export function tell(text: string, ...more: Node[]): () => void {
  const message = document.createElement('div');
  message.className = 'message';
  message.setAttribute('role', 'alert');
  const words = document.createElement('p');
  words.textContent = text;
  message.append(words, ...more);
  document.body.append(message);
  return () => message.remove();
}

/** A button for a message, which opens the game again. */
export function openAgainButton(text: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = text;
  button.addEventListener('click', () => location.reload());
  return button;
}
