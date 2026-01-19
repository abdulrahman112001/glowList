import leoProfanity from 'leo-profanity';
import { getAllProfanityWords } from './profanityWords';

// Define TypeScript types for leo-profanity
interface ProfanityFilter {
  add(words: string | string[]): void;
  check(text: string): boolean;
  clean(text: string, replaceChar?: string): string;
  remove(words: string | string[]): void;
  reset(): void;
}

class Filter implements ProfanityFilter {
  private filter: any;

  constructor() {
    this.filter = leoProfanity;
  }

  add(words: string | string[]): void {
    this.filter.add(words);
  }

  check(text: string): boolean {
    return this.filter.check(text);
  }

  clean(text: string, replaceChar: string = '*'): string {
    return this.filter.clean(text, replaceChar);
  }

  remove(words: string | string[]): void {
    this.filter.remove(words);
  }

  reset(): void {
    this.filter.reset();
  }
}

// Initialize the profanity filter with English and Arabic words
const profanityFilter = new Filter();
profanityFilter.add(getAllProfanityWords());

// Export reusable methods
export const checkProfanity = (text: string): boolean => {
  return profanityFilter.check(text);
};

export const cleanProfanity = (text: string, replaceChar: string = '*'): string => {
  return profanityFilter.clean(text, replaceChar);
};