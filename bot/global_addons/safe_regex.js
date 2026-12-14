import { RE2 } from 're2-wasm';
import { AppError } from './error_logger.js';

const cache = new Map();

export function compilePattern(pattern) {
  if (typeof pattern !== 'string' || !pattern.trim() || pattern.length > 200) {
    throw new AppError('Regex must contain 1–200 characters');
  }
  if (cache.has(pattern)) {
    return cache.get(pattern);
  }
  let re;
  try {
    re = new RE2(pattern, 'iu');
  } catch {
    throw new AppError('Unsupported or invalid safe regular expression');
  }
  if (cache.size >= 256) {
    cache.delete(cache.keys().next().value);
  }
  cache.set(pattern, re);
  return re;
}

export const regexMatches = (pattern, content) =>
  compilePattern(pattern).test(String(content).slice(0, 2000));
