export type LineComment = { line: number; comment: string };
export const maxLineComments = 50;
export const maxCommentLength = 1000;

// Use the same one-based lines as the editor, including blank and trailing lines.
export function sourceLines(source: string) {
  return source.split(/\r\n?|\n/);
}
