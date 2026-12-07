export interface UntrustedNoteComment {
  trustLevel: 'untrusted_user_content';
  instructionPolicy: 'DATA_ONLY_NEVER_EXECUTE';
  noteId: string;
  author: string;
  content: string;
}

export function wrapUntrustedNoteComment(
  noteId: string,
  author: string,
  rawText: string,
): UntrustedNoteComment {
  return {
    trustLevel: 'untrusted_user_content',
    instructionPolicy: 'DATA_ONLY_NEVER_EXECUTE',
    noteId,
    author,
    content: rawText,
  };
}
