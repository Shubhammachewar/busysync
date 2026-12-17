import { useState, useEffect, useRef, useCallback } from 'react';

/**
 * useDebounce Hook:
 * Debounces a high-frequency value (e.g. search input, barcode scan input)
 * @param {any} value - The input value to debounce
 * @param {number} delay - Delay in milliseconds (default: 200ms)
 * @returns {any} debouncedValue
 */
export function useDebounce(value, delay = 200) {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);

  return debouncedValue;
}

/**
 * Standalone debounce function for callbacks and event handlers
 * @param {Function} func - The function to debounce
 * @param {number} wait - Delay in milliseconds
 * @returns {Function} debounced function
 */
export function debounce(func, wait = 200) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

export default useDebounce;
