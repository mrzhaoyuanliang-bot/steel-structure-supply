"use client";
import { useEffect, useState } from "react";

interface TypingTaglineProps {
  phrases: string[];
  typingSpeed?: number;
  pause?: number;
  className?: string;
}

export default function TypingTagline({
  phrases,
  typingSpeed = 100,
  pause = 1500,
  className = "",
}: TypingTaglineProps) {
  const [text, setText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [loop, setLoop] = useState(0);

  useEffect(() => {
    const currentPhrase = phrases[loop % phrases.length];
    let typingDelay = typingSpeed;

    if (isDeleting) typingDelay /= 2;

    const handleTyping = () => {
      setText((prev) =>
        isDeleting
          ? currentPhrase.substring(0, prev.length - 1)
          : currentPhrase.substring(0, prev.length + 1)
      );

      if (!isDeleting && text === currentPhrase) {
        setTimeout(() => setIsDeleting(true), pause);
      } else if (isDeleting && text === "") {
        setIsDeleting(false);
        setLoop((prev) => prev + 1);
      }
    };

    const timer = setTimeout(handleTyping, typingDelay);
    return () => clearTimeout(timer);
  }, [text, isDeleting, loop, phrases, typingSpeed, pause]);

  return (
    <span className={`inline-block ${className}`}>
      {text}
      <span className="ml-1 border-r-2 border-yellow-300 animate-pulse" />
    </span>
  );
}
