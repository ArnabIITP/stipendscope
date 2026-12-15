import { useState, useCallback, useEffect, useRef } from 'react';

const MAX_HISTORY = 5;
const COALESCE_MS = 700;

function statesEqual(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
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

  // Track last mutation timestamp & key so slider drags / typing coalesce into ONE undo step
  const lastEditRef = useRef({ time: 0, key: null });

  const setState = useCallback((updater, options = {}) => {
    const { record = true, coalesceKey = null, group = null, clearHistory = false } = options;
    const activeCoalesceKey = coalesceKey || group || null;
    const now = Date.now();

    setHistory(prev => {
      const nextPresent = typeof updater === 'function' ? updater(prev.present) : updater;

      // Deep-equality dedupe: NEVER push an identical state into Undo!
      if (statesEqual(prev.present, nextPresent)) {
        return prev;
      }

      if (clearHistory) {
        lastEditRef.current = { time: 0, key: null };
        return {
          past: [],
          present: nextPresent,
          future: []
        };
      }

      if (!record) {
        return {
          ...prev,
          present: nextPresent
        };
      }

      // Coalesce rapid consecutive edits on the same field (e.g., slider drag or typing stipend)
      const isRapidSameField =
        activeCoalesceKey &&
        lastEditRef.current.key === activeCoalesceKey &&
        now - lastEditRef.current.time < COALESCE_MS &&
        prev.past.length > 0;

      lastEditRef.current = { time: now, key: activeCoalesceKey };

      if (isRapidSameField) {
        // Keep the original pre-drag snapshot in past, just update present (zero extra Undo spam!)
        return {
          past: prev.past,
          present: nextPresent,
          future: []
        };
      }

      // Strict bounded ring buffer: automatically forget oldest snapshots beyond MAX_HISTORY (5)
      const nextPast = [...prev.past, prev.present];
      if (nextPast.length > MAX_HISTORY) {
        nextPast.splice(0, nextPast.length - MAX_HISTORY);
      }

      return {
        past: nextPast,
        present: nextPresent,
        future: []
      };
    });
  }, []);

  const undo = useCallback(() => {
    lastEditRef.current = { time: 0, key: null };
    setHistory(prev => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      const newPast = prev.past.slice(0, -1);
      const nextFuture = [prev.present, ...prev.future].slice(0, MAX_HISTORY);
      return {
        past: newPast,
        present: previous,
        future: nextFuture
      };
    });
  }, []);

  const redo = useCallback(() => {
    lastEditRef.current = { time: 0, key: null };
    setHistory(prev => {
      if (prev.future.length === 0) return prev;
      const next = prev.future[0];
      const newFuture = prev.future.slice(1);
      const nextPast = [...prev.past, prev.present];
      if (nextPast.length > MAX_HISTORY) {
        nextPast.splice(0, nextPast.length - MAX_HISTORY);
      }
      return {
        past: nextPast,
        present: next,
        future: newFuture
      };
    });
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
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undoCount: history.past.length,
    redoCount: history.future.length,
    maxHistory: MAX_HISTORY
  };
}
