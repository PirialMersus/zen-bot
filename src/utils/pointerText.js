// src/utils/pointerText.js
export const formatPointerText = (pointer) =>
  pointer?.source ? `${pointer.text}\n\n— ${pointer.source}` : pointer?.text || '';
