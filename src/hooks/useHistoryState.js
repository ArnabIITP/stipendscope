import { useState, useCallback, useEffect } from 'react';

const MAX_HISTORY = 30;

export function useHistoryState(initialState) {
  const [history, setHistory] = useState({
    past: [],
    present: initialState,
    future: []
  });

  const setState = useCallback((updater, options = {}) => {
    const { record = true } = options;
    setHistory(prev => {
      const nextPresent = typeof updater === 'function' ? updater(prev.present) : updater;
      if (nextPresent === prev.present) return prev;
      if (!record) {
        return { ...prev, present: nextPresent };
      }
      const nextPast = [...prev.past, prev.present];
      if (nextPast.length > MAX_HISTORY) nextPast.shift();
      return {
        past: nextPast,
        present: nextPresent,
        future: []
      };
    });
  }, []);

  const undo = useCallback(() => {
    setHistory(prev => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      const newPast = prev.past.slice(0, -1);
      return {
        past: newPast,
        present: previous,
        future: [prev.present, ...prev.future]
      };
    });
  }, []);

  const redo = useCallback(() => {
    setHistory(prev => {
      if (prev.future.length === 0) return prev;
      const next = prev.future[0];
      const newFuture = prev.future.slice(1);
      return {
        past: [...prev.past, prev.present],
        present: next,
        future: newFuture
      };
    });
  }, []);

  // Keyboard shortcuts: Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z / Ctrl+Y (when not typing in a text input)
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
    redoCount: history.future.length
  };
}
