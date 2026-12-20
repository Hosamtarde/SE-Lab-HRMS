import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Teaches tailwind-merge the custom tokens from index.css, so that for
// example "text-md" is read as a font size and not as a text color.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['xs', 'sm', 'base', 'md', 'lg', 'xl', '2xl', '3xl'],
      radius: ['control', 'surface', 'dialog'],
      shadow: ['sm', 'card', 'card-hover', 'md', 'lg'],
    },
  },
});

// Joins class names; a later class wins over an earlier conflicting one.
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
