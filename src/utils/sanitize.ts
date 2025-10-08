/**
 * Sanitizes XML tags from a buffer of text
 * @param buffer - The text buffer to sanitize
 * @returns Object with sanitized content and remaining buffer
 */
export function sanitizeBuffer(buffer: string): {
  sanitized: string;
  remainingBuffer: string;
} {
  let content = buffer;
  let sanitized = "";

  while (content.includes("<")) {
    const ltIndex = content.indexOf("<");

    // Add everything before the "<" to sanitized content
    sanitized += content.substring(0, ltIndex);
    content = content.substring(ltIndex);

    // Try to match self-closing tag: <tag/> or <tag />
    const selfClosingMatch = content.match(/^<[^>]+\/\s*>/);
    if (selfClosingMatch) {
      // Remove self-closing tag
      content = content.substring(selfClosingMatch[0].length);
      continue;
    }

    // Try to match orphaned closing tag: </tag>
    const closingTagMatch = content.match(/^<\/[^>]+>/);
    if (closingTagMatch) {
      // Remove orphaned closing tag
      content = content.substring(closingTagMatch[0].length);
      continue;
    }

    // Try to match opening and closing tag: <tag>...</tag>
    const openingTagMatch = content.match(/^<([^\s/>]+)[^>]*>/);
    if (openingTagMatch) {
      const tagName = openingTagMatch[1];
      const closingTagRegex = new RegExp(`<\\s*/\\s*${tagName}\\s*>`, 'i');
      const closingMatch = content.match(closingTagRegex);

      if (closingMatch) {
        const closingIndex = content.indexOf(closingMatch[0]);
        // Found complete tag pair, remove entire block
        content = content.substring(closingIndex + closingMatch[0].length);
        continue;
      }
    }

    // Incomplete tag - keep in buffer for next chunk
    break;
  }

  // If no "<" remains, all content is sanitized
  if (!content.includes("<")) {
    sanitized += content;
    content = "";
  }

  return {
    sanitized,
    remainingBuffer: content,
  };
}
