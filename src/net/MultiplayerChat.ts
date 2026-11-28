import { getRequiredElement } from '../ui/domUtils';

const MAX_CHAT_LINES = 6;
const CHAT_FADE_MS = 12000;

export interface MultiplayerChatHooks {
  onSend: (text: string) => void;
  onOpenChange: (open: boolean) => void;
}

/**
 * Lightweight 80s neon multiplayer chat overlay ([T] to open, [Enter] to send, [Esc] to close).
 * Owns its DOM listeners with clean teardown via `dispose()`.
 */
export class MultiplayerChat {
  private readonly rootEl: HTMLElement;
  private readonly logEl: HTMLElement;
  private readonly inputWrapEl: HTMLElement;
  private readonly inputEl: HTMLInputElement;
  private readonly abortController = new AbortController();

  private openState = false;
  private fadeTimer: number | null = null;

  constructor(private readonly hooks: MultiplayerChatHooks) {
    this.rootEl = getRequiredElement('hud-chat');
    this.logEl = getRequiredElement('hud-chat-log');
    this.inputWrapEl = getRequiredElement('hud-chat-input-wrap');
    this.inputEl = getRequiredElement('hud-chat-input') as HTMLInputElement;

    const { signal } = this.abortController;
    this.inputEl.addEventListener(
      'keydown',
      (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
          e.preventDefault();
          const text = this.inputEl.value.trim();
          this.inputEl.value = '';
          this.close();
          if (text.length > 0) {
            this.hooks.onSend(text);
          }
        } else if (e.key === 'Escape') {
          e.preventDefault();
          this.inputEl.value = '';
          this.close();
        }
      },
      { signal }
    );
  }

  public isOpen(): boolean {
    return this.openState;
  }

  public setVisible(visible: boolean): void {
    this.rootEl.classList.toggle('hidden', !visible);
  }

  public open(): void {
    if (this.openState) return;
    this.openState = true;
    this.rootEl.classList.remove('hidden', 'is-faded');
    this.inputWrapEl.classList.remove('hidden');
    if (this.fadeTimer !== null) {
      window.clearTimeout(this.fadeTimer);
      this.fadeTimer = null;
    }
    this.hooks.onOpenChange(true);
    window.setTimeout(() => {
      if (this.openState) {
        this.inputEl.focus();
      }
    }, 0);
  }

  public close(): void {
    if (!this.openState) return;
    this.openState = false;
    this.inputEl.blur();
    this.inputWrapEl.classList.add('hidden');
    this.hooks.onOpenChange(false);
    this.scheduleFade();
  }

  public appendMessage(sender: string, text: string, isSelf = false): void {
    this.rootEl.classList.remove('hidden', 'is-faded');
    const row = document.createElement('div');
    row.className = isSelf ? 'mp-chat-line is-self' : 'mp-chat-line';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'mp-chat-sender';
    nameSpan.textContent = `${sender}: `;

    const textSpan = document.createElement('span');
    textSpan.className = 'mp-chat-text';
    textSpan.textContent = text;

    row.appendChild(nameSpan);
    row.appendChild(textSpan);
    this.logEl.appendChild(row);

    while (this.logEl.children.length > MAX_CHAT_LINES) {
      this.logEl.firstElementChild?.remove();
    }

    if (!this.openState) {
      this.scheduleFade();
    }
  }

  public dispose(): void {
    this.abortController.abort();
    if (this.fadeTimer !== null) {
      window.clearTimeout(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  private scheduleFade(): void {
    if (this.fadeTimer !== null) {
      window.clearTimeout(this.fadeTimer);
    }
    this.fadeTimer = window.setTimeout(() => {
      this.fadeTimer = null;
      if (!this.openState) {
        this.rootEl.classList.add('is-faded');
      }
    }, CHAT_FADE_MS);
  }
}
