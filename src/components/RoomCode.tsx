import { useRef, useState } from 'react';
import { ClipboardIcon } from '@heroicons/react/24/outline';
import { KeyIcon } from '@heroicons/react/24/solid';

const COPIED_MS = 1000;
const HIDE_DELAY_MS = 300;

async function copyText(text: string) {
  if (navigator.clipboard) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand('copy');
  document.body.removeChild(textarea);
}

export default function RoomCode({ code }: { code: string }) {
  const [showTooltip, setShowTooltip] = useState(false);
  const [copied, setCopied] = useState(false);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (timeout.current) clearTimeout(timeout.current);
  };

  const show = () => {
    if (copied) return;
    clearTimer();
    setShowTooltip(true);
  };

  const hide = () => {
    if (copied) return;
    timeout.current = setTimeout(() => setShowTooltip(false), HIDE_DELAY_MS);
  };

  const copy = async () => {
    clearTimer();
    try {
      await copyText(code);
      setCopied(true);
      setShowTooltip(true);
      timeout.current = setTimeout(() => {
        setShowTooltip(false);
        setCopied(false);
      }, COPIED_MS);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="group relative flex cursor-pointer select-none items-center gap-2 outline-none"
      tabIndex={0}
      aria-label="Room code"
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      onClick={copy}
    >
      <KeyIcon className="h-7 w-7 text-brand" />
      <span className="rounded-lg border border-ink-600 bg-ink-800 px-3 py-1 font-mono text-2xl font-extrabold tracking-wider text-paper shadow-lg transition-transform group-hover:scale-105 group-active:scale-95 md:text-3xl">
        {code}
      </span>
      <ClipboardIcon className="h-5 w-5 text-muted transition-transform group-hover:scale-110 group-hover:text-paper" />
      <span
        className={`pointer-events-none absolute left-1/2 top-[130%] z-40 -translate-x-1/2 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-semibold shadow-lg transition-all duration-200 ${
          showTooltip ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
        } ${copied ? 'border-accent bg-accent text-ink-950' : 'border-ink-600 bg-ink-800 text-paper'}`}
      >
        {copied ? 'Copied!' : 'Copy code'}
      </span>
    </div>
  );
}
