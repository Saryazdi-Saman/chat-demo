'use client';

import { useState, useEffect, memo } from 'react';
import ReactMarkdown from 'react-markdown';

interface AnimatedMessageProps {
  content: string;
  onWordAdded?: () => void;
  animate?: boolean;
}

const AnimatedMessage: React.FC<AnimatedMessageProps> = memo(({ content, onWordAdded, animate = true }) => {
  const [displayedWordCount, setDisplayedWordCount] = useState(animate ? 0 : content.split(' ').length);
  const words = content.split(' ');

  useEffect(() => {
    if (!animate) {
      setDisplayedWordCount(words.length);
      return;
    }
    
    setDisplayedWordCount(0);
    let wordIndex = 0;
    
    const interval = setInterval(() => {
      if (wordIndex < words.length) {
        setDisplayedWordCount(wordIndex + 1);
        wordIndex++;
        // Trigger scroll as each word is added
        if (onWordAdded) {
          onWordAdded();
        }
      } else {
        clearInterval(interval);
      }
    }, 50);

    return () => clearInterval(interval);
  }, [content, onWordAdded, words.length, animate]);

  const currentText = words.slice(0, displayedWordCount).join(' ');

  return (
    <div className="prose prose-sm max-w-none dark:prose-invert">
      <ReactMarkdown
        components={{
          p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
          strong: ({ children }) => <strong className="font-bold">{children}</strong>,
          em: ({ children }) => <em className="italic">{children}</em>,
          code: ({ children }) => (
            <code className="bg-gray-200 dark:bg-gray-700 px-1 py-0.5 rounded text-sm font-mono">
              {children}
            </code>
          ),
          br: () => <br />,
        }}
      >
        {currentText}
      </ReactMarkdown>
    </div>
  );
});

AnimatedMessage.displayName = 'AnimatedMessage';

export default AnimatedMessage;