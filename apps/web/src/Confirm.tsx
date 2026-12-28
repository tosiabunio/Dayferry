import { msg } from './i18n.ts';
import { useCallback, useState, type ReactNode } from 'react';
import { useModal } from './modal.ts';

interface Question {
  message: string;
  confirmLabel: string;
  resolve: (yes: boolean) => void;
}

/**
 * Asks before something that cannot be undone, in a modal dialog: the browser keeps the focus
 * inside it and Escape answers no. Returns the dialog to render and the function that asks.
 */
export function useConfirm(): [
  dialog: ReactNode,
  confirm: (message: string, confirmLabel: string) => Promise<boolean>,
] {
  const [question, setQuestion] = useState<Question | null>(null);
  const confirm = useCallback(
    (message: string, confirmLabel: string) =>
      new Promise<boolean>((resolve) => setQuestion({ message, confirmLabel, resolve })),
    [],
  );
  const answer = (yes: boolean) => {
    question?.resolve(yes);
    setQuestion(null);
  };
  return [question && <ConfirmDialog question={question} onAnswer={answer} />, confirm];
}

function ConfirmDialog({
  question,
  onAnswer,
}: {
  question: Question;
  onAnswer: (yes: boolean) => void;
}) {
  const dialog = useModal();
  return (
    <dialog
      ref={dialog}
      className="confirm"
      aria-labelledby="confirm-message"
      onCancel={(e) => {
        e.preventDefault();
        onAnswer(false);
      }}
    >
      <p id="confirm-message" className="confirm__message">
        {question.message}
      </p>
      <div className="confirm__actions">
        <button type="button" className="button" data-autofocus onClick={() => onAnswer(false)}>
          {msg('Cancel')}
        </button>
        <button type="button" className="button button--danger" onClick={() => onAnswer(true)}>
          {question.confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
