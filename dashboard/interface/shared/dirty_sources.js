import { useEffect, useRef, useState } from 'react';

// A configuration save must not clear edits belonging to a sibling editor.
export function useDirtySources(onDirty) {
  const [sources, setSources] = useState({});
  const handler = useRef(new Map());
  const callback = useRef(onDirty);
  callback.current = onDirty;
  const dirty = Object.values(sources).some(Boolean);

  useEffect(() => { callback.current(dirty); }, [dirty]);
  useEffect(() => () => callback.current(false), []);

  function forSource(key) {
    if (!handler.current.has(key)) {
      handler.current.set(key, value => {
        setSources(previous => Boolean(previous[key]) === Boolean(value)
          ? previous
          : { ...previous, [key]: Boolean(value) });
      });
    }
    return handler.current.get(key);
  }

  return { dirty, forSource, isDirty: key => Boolean(sources[key]) };
}
