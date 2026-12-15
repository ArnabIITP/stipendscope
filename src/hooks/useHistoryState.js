import { useState, useCallback, useEffect, useRef } from 'react';

const MAX_HISTORY = 5;
const COALESCE_WINDOW_MS = 700;

function isShallowEqual(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (let i = 0; i < keysA.length; i++) {
    const k = keysA[i];
    if (a[k] !== b[k]) return false;
  }
  return true;
}

export function useHistoryState(initialState) {
  const [history, setHistory] = useState({
    past: [],
    present: initialState,
    future: []
  });

  // Track last edit group + timestamp so slider drags & multi-digit typing coalesce into ONE undo step!
  const lastEditRef = useRef({ group: null, ts: 0 });

  const setState = useCallback((updater, options = {}) => {
    const { record = true, group = null, clearHistory = false } = options;
    const now = Date.now();

    setHistory(prev => {
      const nextPresent = typeof updater === 'function' ? updater(prev.present) : updater;
      // Never record a duplicate/no-op state!
      if (isShallowEqual(nextPresent, prev.present)) {
        return prev;
      }

      if (clearHistory) {
        lastEditRef.current = { group: null, ts: 0 };
        return { past: [], present: nextPresent, future: [] };
      }

      if (!record) {
        return { ...prev, present: nextPresent };
      }

      // Coalesce rapid consecutive edits within the same field group (e.g., slider drag or typing 3-8-0-0)
      const isCoalesced =
        group &&
        lastEditRef.current.group === group &&
        now - lastEditRef.current.ts < COALESCE_WINDOW_MS &&
        prev.past.length > 0;

      lastEditRef.current = { group, ts: now };

      if (isCoalesced) {
        return {
          past: prev.past,
          present: nextPresent,
          future: []
        };
      }

      // Strict 5-step ring buffer to prevent cache/memory accumulation
      const nextPast = [...prev.past, prev.present].slice(-MAX_HISTORY);
      return {
        past: nextPast,
        present: nextPresent,
        future: []
      };
    });
  }, []);

  const undo = useCallback(() => {
    lastEditRef.current = { group: null, ts: 0 };
    setHistory(prev => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      const newPast = prev.past.slice(0, -1);
      const newFuture = [prev.present, ...prev.future].slice(0, MAX_HISTORY);
      return {
        past: newPast,
        present: previous,
        future: newFuture
      };
    });
  }, []);

  const redo = useCallback(() => {
    lastEditRef.current = { group: null, ts: 0 };
    setHistory(prev => {
      if (prev.future.length === 0) return prev;
      const next = prev.future[0];
      const newFuture = prev.future.slice(1);
      const newPast = [...prev.past, prev.present].slice(-MAX_HISTORY);
      return {
        past: newPast,
        present: next,
        future: newFuture
      };
    });
  }, []);

  const resetHistory = useCallback(() => {
    lastEditRef.current = { group: null, ts: 0 };
    setHistory(prev => ({ past: [], present: prev.present, future: [] }));
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

  return {
    state: history.present,
    setState,
    undo,
    redo,
    resetHistory,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undoCount: history.past.length,
    redoCount: history.future.length,
    maxHistory: MAX_HISTORY
  };
}
